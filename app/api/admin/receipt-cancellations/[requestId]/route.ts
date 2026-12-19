import { NextResponse } from "next/server";
import { revalidatePublicSite } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { assertPaymentStatusTransition } from "@/modules/donations/rules";
import type { PaymentStatus } from "@/types/domain";

const decisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  review_decision_note: z.string().trim().max(500).optional(),
  confirm_donation_reversal: z.boolean().optional(),
  reversal_reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  const auth = await requireAuthenticatedPermission(
    "receipt:approve_cancellation"
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { requestId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: reqRow, error: fetchErr } = await auth.supabase
    .from("receipt_cancellation_requests")
    .select("*, receipts(id, receipt_number, status, donation_id, donations(id, payment_status))")
    .eq("id", requestId)
    .maybeSingle();

  if (fetchErr || !reqRow) {
    return NextResponse.json(
      { error: "Cancellation request not found." },
      { status: 404 }
    );
  }
  if (reqRow.status !== "pending") {
    return NextResponse.json(
      { error: `Request is already ${reqRow.status}.` },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const { error: updErr } = await auth.supabase
    .from("receipt_cancellation_requests")
    .update({
      status: input.decision,
      reviewed_by: auth.actor.userId,
      reviewed_at: new Date().toISOString(),
      review_decision_note: input.review_decision_note || null,
    })
    .eq("id", requestId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: `receipt_cancellation_request.${input.decision}`,
    entity_type: "receipt_cancellation_request",
    entity_id: requestId,
    previous_values: { status: "pending" },
    new_values: { status: input.decision },
    reason: input.review_decision_note ?? null,
    approval_request_id: requestId,
  });

  if (input.decision === "approved" && reqRow.receipts) {
    const rec = Array.isArray(reqRow.receipts)
      ? reqRow.receipts[0]
      : reqRow.receipts;

    if (rec && rec.status !== "cancelled") {
      await auth.supabase
        .from("receipts")
        .update({
          status: "cancelled",
          cancelled_by: auth.actor.userId,
          cancelled_at: new Date().toISOString(),
          cancellation_reason: reqRow.reason,
          updated_by: auth.actor.userId,
        })
        .eq("id", rec.id);

      await auth.supabase.from("audit_logs").insert({
        actor_id: auth.actor.userId,
        actor_role: auth.actor.role,
        action: "receipt.cancelled_by_approval",
        entity_type: "receipt",
        entity_id: rec.id,
        previous_values: { status: "issued" },
        new_values: { status: "cancelled" },
        reason: reqRow.reason,
        approval_request_id: requestId,
      });

      const shouldReverse =
        input.confirm_donation_reversal ?? reqRow.request_donation_reversal;
      const revReason =
        input.reversal_reason || reqRow.reversal_reason || reqRow.reason;

      if (shouldReverse && rec.donations) {
        const dn = Array.isArray(rec.donations)
          ? rec.donations[0]
          : rec.donations;
        if (dn) {
          const currentStatus = dn.payment_status as PaymentStatus;
          assertPaymentStatusTransition(currentStatus, "reversed", revReason);
          await auth.supabase
            .from("donations")
            .update({
              payment_status: "reversed",
              status_reason: revReason,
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
            reason: revReason,
            approval_request_id: requestId,
          });
        }
      }
    }
  }

  revalidatePublicSite();
  return NextResponse.json({ status: input.decision });
}
