import { NextResponse } from "next/server";
import { revalidatePublicSite } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import { assertPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { parseAmountToCents } from "@/lib/utilities/money";
import { assertPaymentStatusTransition } from "@/modules/donations/rules";
import type { PaymentStatus } from "@/types/domain";

const updateDonationSchema = z.object({
  // Status-only transition
  payment_status: z.enum(["pending", "verified", "failed", "reversed"]).optional(),
  reason: z.string().trim().max(500).optional(),
  // Field edits (from Edit Donation modal)
  donor_id: z.string().uuid().optional(),
  campaign_id: z.string().uuid().nullable().optional(),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid dollar amount."))
    .optional(),
  advantage_amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid advantage amount."))
    .optional(),
  donation_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  payment_method: z
    .enum([
      "cash",
      "upi",
      "bank_transfer",
      "cheque",
      "card",
      "other",
      "gateway",
    ])
    .optional(),
  transaction_reference: z.string().trim().max(150).nullable().optional(),
  is_anonymous: z.boolean().optional(),
  override_confirmed: z.boolean().optional(),
  edit_reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("donation:update");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateDonationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const { data: existing, error: fetchError } = await auth.supabase
    .from("donations")
    .select("*, receipts(id, receipt_number, status)")
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Donation not found." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };

  // 1. Handle payment status transition if changed
  const isStatusChanging =
    Boolean(input.payment_status) &&
    input.payment_status !== existing.payment_status;
  const isAdminOverrideStatus =
    isStatusChanging &&
    existing.payment_status === "verified" &&
    (input.payment_status === "pending" || input.payment_status === "failed") &&
    (auth.actor.role === "super_admin" ||
      auth.actor.role === "administrator") &&
    Boolean(input.override_confirmed) &&
    Boolean((input.edit_reason || input.reason)?.trim());

  if (isStatusChanging && input.payment_status) {
    const targetStatus = input.payment_status as PaymentStatus;
    try {
      if (targetStatus === "verified") {
        assertPermission(auth.actor.role, "donation:verify");
      } else if (targetStatus === "reversed") {
        assertPermission(auth.actor.role, "donation:reverse");
      }
      if (!isAdminOverrideStatus) {
        assertPaymentStatusTransition(
          existing.payment_status as PaymentStatus,
          targetStatus,
          input.reason || input.edit_reason
        );
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid transition." },
        { status: err instanceof Error && /Forbidden/.test(err.message) ? 403 : 400 }
      );
    }

    updates.payment_status = targetStatus;
    updates.status_reason = input.reason || input.edit_reason || null;
    if (targetStatus === "verified") {
      updates.verified_by = auth.actor.userId;
      updates.verified_at = new Date().toISOString();
    } else if (targetStatus === "pending") {
      updates.verified_by = null;
      updates.verified_at = null;
    }
  }

  // 2. Handle field edits with approval/justification check for verified/receipted records
  const hasIssuedReceipt = Array.isArray(existing.receipts)
    ? existing.receipts.some((r: { status: string }) => r.status === "issued")
    : false;
  const isProtectedFinancial =
    existing.payment_status === "verified" || hasIssuedReceipt;

  const effectiveAmountCents = parseAmountToCents(
    String(input.amount ?? existing.amount)
  );
  const effectiveAdvantageCents = parseAmountToCents(
    String(input.advantage_amount ?? existing.advantage_amount ?? "0.00")
  );
  if (effectiveAmountCents <= 0) {
    return NextResponse.json(
      { error: "Donation amount must be greater than zero." },
      { status: 400 }
    );
  }
  if (effectiveAdvantageCents > effectiveAmountCents) {
    return NextResponse.json(
      { error: "Advantage received cannot exceed the gift amount." },
      { status: 400 }
    );
  }

  const isFinancialEdit =
    (input.amount !== undefined && Number(input.amount) !== Number(existing.amount)) ||
    (input.advantage_amount !== undefined &&
      Number(input.advantage_amount) !== Number(existing.advantage_amount ?? 0)) ||
    (input.donor_id !== undefined && input.donor_id !== existing.donor_id) ||
    (input.donation_date !== undefined &&
      input.donation_date !== existing.donation_date) ||
    (input.payment_method !== undefined &&
      input.payment_method !== existing.payment_method);

  if (isProtectedFinancial && isFinancialEdit) {
    if (
      auth.actor.role !== "super_admin" &&
      auth.actor.role !== "administrator"
    ) {
      return NextResponse.json(
        {
          error:
            "Only Administrator or Super Admin can edit financial fields on a verified or receipted donation.",
        },
        { status: 403 }
      );
    }
    if (!input.override_confirmed || !input.edit_reason?.trim()) {
      return NextResponse.json(
        {
          error:
            "Check the edit justification confirmation box and provide a mandatory reason to modify a verified/receipted donation.",
        },
        { status: 400 }
      );
    }
  }

  if (input.donor_id !== undefined) updates.donor_id = input.donor_id;
  if (input.campaign_id !== undefined) updates.campaign_id = input.campaign_id;
  if (input.amount !== undefined) updates.amount = input.amount;
  if (input.advantage_amount !== undefined) {
    updates.advantage_amount = input.advantage_amount;
  }
  if (input.donation_date !== undefined) updates.donation_date = input.donation_date;
  if (input.payment_method !== undefined) updates.payment_method = input.payment_method;
  if (input.transaction_reference !== undefined) {
    updates.transaction_reference = input.transaction_reference;
  }
  if (input.is_anonymous !== undefined) updates.is_anonymous = input.is_anonymous;

  const { data: updated, error: updateError } = await auth.supabase
    .from("donations")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: input.payment_status && input.payment_status !== existing.payment_status
      ? `donation.status_${input.payment_status}`
      : isProtectedFinancial && isFinancialEdit
      ? "donation.financial_override_edited"
      : "donation.updated",
    entity_type: "donation",
    entity_id: id,
    previous_values: existing,
    new_values: updated,
    reason: input.edit_reason || input.reason || null,
  });

  // Auto-cancel any active issued receipt(s) when a donation is reversed,
  // preserving the original receipt number and writing a distinct audit entry.
  const cancelledReceiptNumbers: number[] = [];
  if (isStatusChanging && input.payment_status === "reversed" && Array.isArray(existing.receipts)) {
    const issuedReceipts = existing.receipts.filter(
      (r: { id: string; receipt_number: number; status: string }) => r.status === "issued"
    );
    const reversalReason = (input.reason || input.edit_reason || "").trim();
    const autoCancelReason = reversalReason
      ? `Auto-cancelled due to donation reversal: ${reversalReason}`.slice(0, 500)
      : "Auto-cancelled due to donation reversal.";
    const cancelledAt = new Date().toISOString();

    for (const r of issuedReceipts) {
      const { error: cancelErr } = await auth.supabase
        .from("receipts")
        .update({
          status: "cancelled",
          cancelled_by: auth.actor.userId,
          cancelled_at: cancelledAt,
          cancellation_reason: autoCancelReason,
          updated_by: auth.actor.userId,
        })
        .eq("id", r.id)
        .eq("status", "issued");

      if (cancelErr) {
        return NextResponse.json(
          {
            error: `Donation was reversed, but auto-cancelling Receipt ${r.receipt_number} failed: ${cancelErr.message}`,
            donation: updated,
          },
          { status: 500 }
        );
      }

      await auth.supabase.from("audit_logs").insert({
        actor_id: auth.actor.userId,
        actor_role: auth.actor.role,
        action: "receipt.cancelled_on_donation_reversal",
        entity_type: "receipt",
        entity_id: r.id,
        previous_values: { status: "issued", receipt_number: r.receipt_number },
        new_values: { status: "cancelled", receipt_number: r.receipt_number },
        reason: autoCancelReason,
      });

      cancelledReceiptNumbers.push(r.receipt_number);
    }
  }

  revalidatePublicSite();
  return NextResponse.json({
    donation: updated,
    cancelled_receipt_numbers: cancelledReceiptNumbers,
  });
}
