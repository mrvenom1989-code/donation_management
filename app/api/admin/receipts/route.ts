import { NextResponse } from "next/server";
import { z } from "zod";
import {
  isGoogleDriveConfigured,
  uploadReceiptPdfToDrive,
} from "@/lib/integrations/google-drive";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import {
  buildReceiptPdfBytes,
  loadReceiptContext,
} from "@/modules/receipts/load-receipt-pdf";
import { isAmountEligibleForReceipt } from "@/modules/receipts/rules";

const issueReceiptSchema = z.object({
  donation_id: z.string().uuid(),
  place_of_issue: z.string().trim().max(150).optional().nullable(),
});

export async function GET() {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [receiptsRes, requestsRes] = await Promise.all([
    auth.supabase
      .from("receipts")
      .select(
        "*, donations(id, amount, donation_date, payment_method, payment_status, donors(full_name, email, donor_code), campaigns(name))"
      )
      .order("receipt_number", { ascending: false })
      .limit(100),
    auth.supabase
      .from("receipt_cancellation_requests")
      .select("*, receipts(receipt_number, status, donation_id)")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (receiptsRes.error) {
    return NextResponse.json(
      { error: receiptsRes.error.message },
      { status: 400 }
    );
  }

  return NextResponse.json({
    receipts: receiptsRes.data ?? [],
    cancellationRequests: requestsRes.data ?? [],
    role: auth.actor.role,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("receipt:issue");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = issueReceiptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: donationRow, error: donationLookupErr } = await auth.supabase
    .from("donations")
    .select("id, amount, payment_status, is_deleted")
    .eq("id", parsed.data.donation_id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (donationLookupErr || !donationRow) {
    return NextResponse.json(
      { error: "Donation not found." },
      { status: 404 }
    );
  }
  if (
    donationRow.payment_status === "reversed" ||
    donationRow.payment_status === "failed"
  ) {
    return NextResponse.json(
      { error: "Cannot issue a receipt for a reversed or failed donation." },
      { status: 400 }
    );
  }

  if (!isAmountEligibleForReceipt(donationRow.amount)) {
    return NextResponse.json(
      {
        error:
          "Official receipts can only be issued for donations greater than $50.00 ($51.00 and above).",
      },
      { status: 400 }
    );
  }

  const place =
    parsed.data.place_of_issue ||
    process.env.INSTITUTION_PLACE_OF_ISSUE ||
    "Lethbridge, Alberta";

  const { data: receipt, error } = await auth.supabase.rpc(
    "issue_receipt_for_donation",
    {
      p_donation_id: parsed.data.donation_id,
      p_place_of_issue: place,
    }
  );

  if (error || !receipt) {
    return NextResponse.json(
      { error: error?.message || "Failed to issue receipt." },
      { status: 400 }
    );
  }

  let driveBackup: { fileId: string; webViewLink: string | null } | null = null;
  if (isGoogleDriveConfigured() && !receipt.pdf_storage_path) {
    try {
      const ctx = await loadReceiptContext(auth.supabase, receipt.id);
      if (ctx) {
        const pdfBytes = await buildReceiptPdfBytes(ctx, false);
        driveBackup = await uploadReceiptPdfToDrive({
          fileName: `Receipt-${receipt.receipt_number}.pdf`,
          pdfBytes,
        });
        await auth.supabase
          .from("receipts")
          .update({
            pdf_storage_path: `gdrive:${driveBackup.fileId}`,
            updated_by: auth.actor.userId,
          })
          .eq("id", receipt.id);
      }
    } catch {
      // Do not fail atomic receipt issuance if optional Drive upload errors;
      // PDF can always be regenerated and backed up on retry.
    }
  }

  return NextResponse.json({ receipt, driveBackup }, { status: 201 });
}
