export type AppRole =
  | "super_admin"
  | "administrator"
  | "donation_manager"
  | "campaign_manager"
  | "auditor"
  | "donor";

export type CampaignStatus =
  | "draft"
  | "active"
  | "paused"
  | "completed"
  | "closed";

export type DonationRequestStatus =
  | "pending"
  | "contacted"
  | "converted"
  | "cancelled";

export type PaymentMethod =
  | "cash"
  | "upi"
  | "bank_transfer"
  | "cheque"
  | "card"
  | "other"
  | "gateway";

export type PaymentStatus = "pending" | "verified" | "failed" | "reversed";

export type ReceiptStatus = "issued" | "cancelled";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type EmailDeliveryStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "bounced"
  | "failed";

export interface SoftDeleteMetadata {
  is_deleted: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  deletion_reason: string | null;
}

export interface AuditTimestamps {
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface Profile extends AuditTimestamps, SoftDeleteMetadata {
  id: string;
  role: AppRole;
  first_name?: string | null;
  last_name?: string | null;
  full_name: string;
  email: string;
  is_active: boolean;
}

export interface Donor extends AuditTimestamps, SoftDeleteMetadata {
  id: string;
  donor_code: string;
  user_id: string | null;
  first_name?: string | null;
  last_name?: string | null;
  full_name: string;
  mobile_number: string;
  email: string;
  address_line1?: string | null;
  address_line2?: string | null;
  city?: string | null;
  province?: string | null;
  postal_code?: string | null;
  postal_address: string | null;
  is_email_verified: boolean;
}

export interface Campaign extends AuditTimestamps, SoftDeleteMetadata {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  target_amount: string; // Fixed-precision decimal string from Postgres NUMERIC(14,2)
  start_date: string | null;
  end_date: string | null;
  status: CampaignStatus;
}

export interface DonationRecord extends AuditTimestamps, SoftDeleteMetadata {
  id: string;
  donor_id: string;
  campaign_id: string | null;
  donation_request_id: string | null;
  amount: string; // Fixed-precision decimal string from Postgres NUMERIC(14,2)
  donation_date: string;
  payment_method: PaymentMethod;
  transaction_reference: string | null;
  payment_status: PaymentStatus;
  is_anonymous: boolean;
  recorded_by: string;
  verified_by: string | null;
  verified_at: string | null;
  status_reason: string | null;
}

export interface ReceiptRecord {
  id: string;
  receipt_number: number;
  donation_id: string;
  status: ReceiptStatus;
  issue_date: string;
  place_of_issue: string | null;
  pdf_storage_path: string | null;
  duplicate_copy_count: number;
  last_duplicate_issued_at: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string | null;
}
