import { NextResponse } from "next/server";
import { z } from "zod";
import {
  isGmailConfigured,
  sendReceiptEmailViaGmail,
} from "@/lib/integrations/gmail";
import { getInstitutionDetails } from "@/lib/institution";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";
import {
  buildReceiptPdfBytes,
  loadReceiptContext,
} from "@/modules/receipts/load-receipt-pdf";

const sendEmailSchema = z.object({
  is_duplicate: z.boolean().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("receipt:send_email");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isGmailConfigured()) {
    return NextResponse.json(
      {
        error:
          "Gmail SMTP is not configured. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local.",
      },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const parsed = sendEmailSchema.safeParse(body);
  const isDuplicate = parsed.success ? parsed.data.is_duplicate : false;

  const ctx = await loadReceiptContext(auth.supabase, id);
  if (!ctx) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }
  if (ctx.receiptStatus === "cancelled" || ctx.paymentStatus === "reversed") {
    return NextResponse.json(
      { error: "Cancelled or reversed donation receipts cannot be emailed." },
      { status: 400 }
    );
  }

  const institution = getInstitutionDetails();
  const pdfBytes = await buildReceiptPdfBytes(ctx, isDuplicate);
  const amountFormatted = formatCadFromCents(parseAmountToCents(ctx.amount));

  try {
    const result = await sendReceiptEmailViaGmail({
      to: ctx.donorEmail,
      donorName: ctx.donorName,
      receiptNumber: ctx.receiptNumber,
      amountFormatted,
      paymentStatus: ctx.paymentStatus,
      institutionName: institution.name,
      pdfBytes,
      isDuplicate,
    });

    const isAccepted = result.accepted.length > 0 && result.rejected.length === 0;
    const deliveryStatus = isAccepted ? "sent" : "failed";

    await auth.supabase.from("email_logs").insert({
      receipt_id: id,
      recipient_email: ctx.donorEmail,
      sent_by: auth.actor.userId,
      provider: "gmail_smtp",
      provider_message_id: result.messageId,
      delivery_status: deliveryStatus,
      donation_status_at_send: ctx.paymentStatus,
      error_message:
        result.rejected.length > 0
          ? `Rejected: ${result.rejected.join(", ")}`
          : null,
    });

    await auth.supabase.from("audit_logs").insert({
      actor_id: auth.actor.userId,
      actor_role: auth.actor.role,
      action: "receipt.email_sent",
      entity_type: "receipt",
      entity_id: id,
      new_values: {
        recipient_email: ctx.donorEmail,
        delivery_status: deliveryStatus,
        donation_status_at_send: ctx.paymentStatus,
        provider: "gmail_smtp",
      },
    });

    return NextResponse.json({
      deliveryStatus,
      messageId: result.messageId,
      donationStatusAtSend: ctx.paymentStatus,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Email send failed.";
    await auth.supabase.from("email_logs").insert({
      receipt_id: id,
      recipient_email: ctx.donorEmail,
      sent_by: auth.actor.userId,
      provider: "gmail_smtp",
      delivery_status: "failed",
      donation_status_at_send: ctx.paymentStatus,
      error_message: msg,
    });

    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
