import type { SupabaseClient } from "@supabase/supabase-js";
import { generateReceiptPdf } from "@/modules/receipts/pdf";

export interface LoadedReceiptContext {
  receiptId: string;
  receiptNumber: number;
  receiptStatus: "issued" | "cancelled";
  issueDate: string;
  placeOfIssue: string | null;
  donationId: string;
  donationDate: string;
  amount: string;
  advantageAmount: string;
  paymentMethod: string;
  transactionReference: string | null;
  paymentStatus: string;
  donorName: string;
  donorEmail: string;
  donorAddress: string | null;
  campaignName: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  signatureImageBytes: Uint8Array | null;
  signatureMimeType: "image/png" | "image/jpeg" | null;
}

export async function loadReceiptContext(
  supabase: SupabaseClient,
  receiptId: string
): Promise<LoadedReceiptContext | null> {
  const [{ data: receipt }, { data: settings }] = await Promise.all([
    supabase
      .from("receipts")
      .select(
        "id, receipt_number, status, issue_date, place_of_issue, donation_id, donations(id, amount, advantage_amount, donation_date, payment_method, transaction_reference, payment_status, donors(full_name, email, postal_address), campaigns(name))"
      )
      .eq("id", receiptId)
      .maybeSingle(),
    supabase
      .from("receipt_settings")
      .select("signatory_name, signatory_title, signature_storage_path")
      .eq("id", "default")
      .maybeSingle(),
  ]);

  if (!receipt || !receipt.donations) return null;

  const dn = Array.isArray(receipt.donations)
    ? receipt.donations[0]
    : receipt.donations;
  if (!dn) return null;

  const donor = Array.isArray(dn.donors) ? dn.donors[0] : dn.donors;
  const campaign = Array.isArray(dn.campaigns)
    ? dn.campaigns[0]
    : dn.campaigns;

  if (!donor) return null;

  let signatureImageBytes: Uint8Array | null = null;
  let signatureMimeType: "image/png" | "image/jpeg" | null = null;

  if (settings?.signature_storage_path) {
    const { data: blob } = await supabase.storage
      .from("receipt-signatures")
      .download(String(settings.signature_storage_path));

    if (blob) {
      signatureImageBytes = new Uint8Array(await blob.arrayBuffer());
      signatureMimeType = String(settings.signature_storage_path)
        .toLowerCase()
        .endsWith(".jpg")
        ? "image/jpeg"
        : "image/png";
    }
  }

  return {
    receiptId: String(receipt.id),
    receiptNumber: Number(receipt.receipt_number),
    receiptStatus: receipt.status as "issued" | "cancelled",
    issueDate: String(receipt.issue_date),
    placeOfIssue: receipt.place_of_issue
      ? String(receipt.place_of_issue)
      : null,
    donationId: String(dn.id),
    donationDate: String(dn.donation_date),
    amount: String(dn.amount),
    advantageAmount: String(dn.advantage_amount ?? "0.00"),
    paymentMethod: String(dn.payment_method),
    transactionReference: dn.transaction_reference
      ? String(dn.transaction_reference)
      : null,
    paymentStatus: String(dn.payment_status),
    donorName: String(donor.full_name),
    donorEmail: String(donor.email),
    donorAddress: donor.postal_address ? String(donor.postal_address) : null,
    campaignName: campaign?.name ? String(campaign.name) : null,
    signatoryName: settings?.signatory_name
      ? String(settings.signatory_name)
      : null,
    signatoryTitle: settings?.signatory_title
      ? String(settings.signatory_title)
      : null,
    signatureImageBytes,
    signatureMimeType,
  };
}

export async function buildReceiptPdfBytes(
  ctx: LoadedReceiptContext,
  isDuplicateCopy: boolean
): Promise<Uint8Array> {
  return generateReceiptPdf({
    receiptNumber: ctx.receiptNumber,
    issueDate: ctx.issueDate,
    placeOfIssue: ctx.placeOfIssue,
    donationDate: ctx.donationDate,
    donorName: ctx.donorName,
    donorAddress: ctx.donorAddress,
    amount: ctx.amount,
    advantageAmount: ctx.advantageAmount,
    paymentMethod: ctx.paymentMethod,
    transactionReference: ctx.transactionReference,
    campaignName: ctx.campaignName,
    paymentStatus: ctx.paymentStatus,
    receiptStatus: ctx.receiptStatus,
    isDuplicateCopy,
    signatoryName: ctx.signatoryName,
    signatoryTitle: ctx.signatoryTitle,
    signatureImageBytes: ctx.signatureImageBytes,
    signatureMimeType: ctx.signatureMimeType,
  });
}
