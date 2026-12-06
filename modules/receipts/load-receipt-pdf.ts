import type { SupabaseClient } from "@supabase/supabase-js";
import { generateReceiptPdf } from "@/modules/receipts/pdf";

export interface ReceiptSignatoryData {
  name: string | null;
  title: string | null;
  imageBytes: Uint8Array | null;
  mimeType: "image/png" | "image/jpeg" | null;
}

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
  secretarySignatory: ReceiptSignatoryData;
  treasurerSignatory: ReceiptSignatoryData;
}

async function downloadSignatureImage(
  supabase: SupabaseClient,
  storagePath: string | null | undefined
): Promise<{ bytes: Uint8Array | null; mimeType: "image/png" | "image/jpeg" | null }> {
  if (!storagePath) return { bytes: null, mimeType: null };
  const { data: blob } = await supabase.storage
    .from("receipt-signatures")
    .download(String(storagePath));
  if (!blob) return { bytes: null, mimeType: null };
  const lower = String(storagePath).toLowerCase();
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mimeType: lower.endsWith(".jpg") || lower.endsWith(".jpeg") ? "image/jpeg" : "image/png",
  };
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
      .select(
        "secretary_name, secretary_title, secretary_signature_path, treasurer_name, treasurer_title, treasurer_signature_path"
      )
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

  const [secImg, tresImg] = await Promise.all([
    downloadSignatureImage(supabase, settings?.secretary_signature_path),
    downloadSignatureImage(supabase, settings?.treasurer_signature_path),
  ]);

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
    secretarySignatory: {
      name: settings?.secretary_name ? String(settings.secretary_name) : null,
      title:
        settings?.secretary_title && settings.secretary_title !== "Secretary"
          ? String(settings.secretary_title)
          : "President",
      imageBytes: secImg.bytes,
      mimeType: secImg.mimeType,
    },
    treasurerSignatory: {
      name: settings?.treasurer_name ? String(settings.treasurer_name) : null,
      title: settings?.treasurer_title
        ? String(settings.treasurer_title)
        : "Treasurer",
      imageBytes: tresImg.bytes,
      mimeType: tresImg.mimeType,
    },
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
    secretarySignatory: ctx.secretarySignatory,
    treasurerSignatory: ctx.treasurerSignatory,
  });
}
