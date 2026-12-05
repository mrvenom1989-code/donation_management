import { NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { assertPaymentStatusTransition } from "@/modules/donations/rules";
import {
  validateCancellationRequestSubmission,
  validateDirectReceiptCancellation,
} from "@/modules/receipts/rules";
import type { PaymentStatus } from "@/types/domain";

const cancelSchema = z.object({
  cancellation_reason: z.string().trim().min(2).max(500),
  also_reverse_donation: z.boolean(),
  reversal_reason: z.string().trim().max(500).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("receipt:issue");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const { data: receipt, error: fetchErr } = await auth.supabase
    .from("receipts")
    .select("*, donations(id, payment_status)")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !receipt) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }
  if (receipt.status === "cancelled") {
    return NextResponse.json(
      { error: "Receipt is already cancelled." },
      { status: 400 }
    );
  }

  // Direct cancellation for Administrator / Super Admin
  if (hasPermission(auth.actor.role, "receipt:direct_cancel")) {
    try {
      validateDirectReceiptCancellation(auth.actor.role, {
        alsoReverseDonation: input.also_reverse_donation,
        cancellationReason: input.cancellation_reason,
        reversalReason: input.reversal_reason,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid request." },
        { status: 400 }
      );
    }

    const { error: cancelErr } = await auth.supabase
      .from("receipts")
      .update({
        status: "cancelled",
        cancelled_by: auth.actor.userId,
        cancelled_at: new Date().toISOString(),
        cancellation_reason: input.cancellation_reason,
        updated_by: auth.actor.userId,
      })
      .eq("id", id);

    if (cancelErr) {
      return NextResponse.json({ error: cancelErr.message }, { status: 400 });
    }

    await auth.supabase.from("audit_logs").insert({
      actor_id: auth.actor.userId,
      actor_role: auth.actor.role,
      action: "receipt.cancelled_direct",
      entity_type: "receipt",
      entity_id: id,
      previous_values: { status: "issued" },
      new_values: { status: "cancelled" },
      reason: input.cancellation_reason,
    });

    if (input.also_reverse_donation && receipt.donations) {
      const dn = Array.isArray(receipt.donations)
        ? receipt.donations[0]
        : receipt.donations;
      if (dn) {
        const currentStatus = dn.payment_status as PaymentStatus;
        assertPaymentStatusTransition(
          currentStatus,
          "reversed",
          input.reversal_reason
        );
        await auth.supabase
          .from("donations")
          .update({
            payment_status: "reversed",
            status_reason: input.reversal_reason,
            updated_by: auth.actor.userId,
          })
          .eq("id", dn.id);

        await auth.supabase.from("audit_logs").insert({
          actor_id: auth.actor.userId,
          actor_role: auth.actor.role,
          action: "donation.status_reversed",
          entity_type: "donation",
          entity_id: dn.id,
          previous_values: { payment_status: currentStatus },
          new_values: { payment_status: "reversed" },
          reason: input.reversal_reason,
        });
      }
    }

    return NextResponse.json({
      mode: "direct_cancelled",
      receiptId: id,
      donationReversed: input.also_reverse_donation,
    });
  }

  // Donation Manager must submit a cancellation request
  try {
    validateCancellationRequestSubmission(
      auth.actor.role,
      input.cancellation_reason,
      input.also_reverse_donation,
      input.reversal_reason
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Forbidden." },
      { status: 403 }
    );
  }

  const { data: cancelReq, error: reqErr } = await auth.supabase
    .from("receipt_cancellation_requests")
    .insert({
      receipt_id: id,
      requested_by: auth.actor.userId,
      reason: input.cancellation_reason,
      request_donation_reversal: input.also_reverse_donation,
      reversal_reason: input.reversal_reason || null,
      status: "pending",
    })
    .select()
    .single();

  if (reqErr) {
    return NextResponse.json({ error: reqErr.message }, { status: 400 });
  }

  await auth.supabase.from("notifications").insert([
    {
      recipient_role: "administrator",
      event_type: "receipt_cancellation_requested",
      title: `Receipt #${receipt.receipt_number} Cancellation Request`,
      message: input.cancellation_reason,
      entity_type: "receipt_cancellation_request",
      entity_id: cancelReq.id,
    },
    {
      recipient_role: "super_admin",
      event_type: "receipt_cancellation_requested",
      title: `Receipt #${receipt.receipt_number} Cancellation Request`,
      message: input.cancellation_reason,
      entity_type: "receipt_cancellation_request",
      entity_id: cancelReq.id,
    },
  ]);

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "receipt.cancellation_requested",
    entity_type: "receipt_cancellation_request",
    entity_id: cancelReq.id,
    new_values: cancelReq,
    reason: input.cancellation_reason,
  });

  return NextResponse.json(
    { mode: "request_submitted", cancellationRequest: cancelReq },
    { status: 201 }
  );
}
