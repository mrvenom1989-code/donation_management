-- 0001_foundation_schema.sql
-- Phase 1 Foundation Schema for Single-Institution Donation Management Platform
-- Enforces:
--   - Fixed-precision NUMERIC(14,2) for INR amounts (never floating point)
--   - Global soft-delete policy (no hard deletes anywhere)
--   - Atomic institution-wide receipt sequence starting at 1001
--   - Append-only audit_logs table
--   - UTC timestamps (displayed in Asia/Kolkata IST in the application)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------

CREATE TYPE app_role AS ENUM (
  'super_admin',
  'administrator',
  'donation_manager',
  'auditor',
  'donor'
);

CREATE TYPE campaign_status AS ENUM (
  'draft',
  'active',
  'paused',
  'completed',
  'closed'
);

CREATE TYPE donation_request_status AS ENUM (
  'pending',
  'contacted',
  'converted',
  'cancelled'
);

CREATE TYPE payment_method AS ENUM (
  'cash',
  'upi',
  'bank_transfer',
  'cheque',
  'card',
  'other',
  'gateway'
);

CREATE TYPE payment_status AS ENUM (
  'pending',
  'verified',
  'failed',
  'reversed'
);

CREATE TYPE receipt_status AS ENUM (
  'issued',
  'cancelled'
);

CREATE TYPE approval_status AS ENUM (
  'pending',
  'approved',
  'rejected'
);

CREATE TYPE email_delivery_status AS ENUM (
  'queued',
  'sent',
  'delivered',
  'bounced',
  'failed'
);

-- ---------------------------------------------------------------------------
-- 2. Sequences
-- ---------------------------------------------------------------------------

CREATE SEQUENCE donor_code_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE receipt_number_seq START WITH 1001 INCREMENT BY 1;

-- ---------------------------------------------------------------------------
-- 3. Trigger Helper Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Hard deletion is prohibited on table %. Use soft deletion or auditable cancellation/reversal.', TG_TABLE_NAME;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted.';
END;
$$;

CREATE OR REPLACE FUNCTION generate_donor_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.donor_code IS NULL OR btrim(NEW.donor_code) = '' THEN
    NEW.donor_code := 'DNR-' || lpad(nextval('donor_code_seq')::TEXT, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Core Tables
-- ---------------------------------------------------------------------------

-- User profiles & roles (1:1 with auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  role app_role NOT NULL DEFAULT 'donor',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT
);

CREATE INDEX idx_profiles_role ON profiles(role) WHERE is_deleted = FALSE;
CREATE INDEX idx_profiles_email ON profiles(lower(email)) WHERE is_deleted = FALSE;

-- Donors (supports offline donors without auth.users login, and later linking)
CREATE TABLE donors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_code TEXT UNIQUE NOT NULL,
  user_id UUID UNIQUE REFERENCES auth.users(id),
  full_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  email TEXT NOT NULL,
  postal_address TEXT,
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT
);

CREATE INDEX idx_donors_name ON donors(lower(full_name)) WHERE is_deleted = FALSE;
CREATE INDEX idx_donors_mobile ON donors(mobile_number) WHERE is_deleted = FALSE;
CREATE INDEX idx_donors_email ON donors(lower(email)) WHERE is_deleted = FALSE;
CREATE INDEX idx_donors_code ON donors(donor_code) WHERE is_deleted = FALSE;

-- Campaigns
CREATE TABLE campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  target_amount NUMERIC(14,2) NOT NULL CHECK (target_amount >= 0),
  start_date DATE,
  end_date DATE,
  status campaign_status NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT,
  CONSTRAINT chk_campaign_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_campaigns_status ON campaigns(status) WHERE is_deleted = FALSE;

-- Donation Requests (donor intention; NOT collected funds)
CREATE TABLE donation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES donors(id),
  campaign_id UUID REFERENCES campaigns(id),
  requested_amount NUMERIC(14,2) NOT NULL CHECK (requested_amount > 0),
  is_anonymous_requested BOOLEAN NOT NULL DEFAULT FALSE,
  status donation_request_status NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT
);

CREATE INDEX idx_donation_requests_donor ON donation_requests(donor_id) WHERE is_deleted = FALSE;
CREATE INDEX idx_donation_requests_status ON donation_requests(status) WHERE is_deleted = FALSE;

-- Donations (institution's financial record)
CREATE TABLE donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES donors(id),
  campaign_id UUID REFERENCES campaigns(id),
  donation_request_id UUID REFERENCES donation_requests(id),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  donation_date DATE NOT NULL,
  payment_method payment_method NOT NULL,
  transaction_reference TEXT,
  payment_status payment_status NOT NULL DEFAULT 'pending',
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_by UUID NOT NULL REFERENCES auth.users(id),
  verified_by UUID REFERENCES auth.users(id),
  verified_at TIMESTAMPTZ,
  status_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT
);

CREATE INDEX idx_donations_donor ON donations(donor_id) WHERE is_deleted = FALSE;
CREATE INDEX idx_donations_campaign ON donations(campaign_id) WHERE is_deleted = FALSE;
CREATE INDEX idx_donations_status ON donations(payment_status) WHERE is_deleted = FALSE;
CREATE INDEX idx_donations_date ON donations(donation_date DESC) WHERE is_deleted = FALSE;

-- Receipts (never deleted; cancelled receipts retain their number and history)
CREATE TABLE receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number BIGINT UNIQUE NOT NULL DEFAULT nextval('receipt_number_seq'),
  donation_id UUID NOT NULL REFERENCES donations(id),
  status receipt_status NOT NULL DEFAULT 'issued',
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  place_of_issue TEXT,
  pdf_storage_path TEXT,
  duplicate_copy_count INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_copy_count >= 0),
  last_duplicate_issued_at TIMESTAMPTZ,
  cancelled_by UUID REFERENCES auth.users(id),
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id)
);

-- At most one active ('issued') receipt per donation at a time
CREATE UNIQUE INDEX idx_receipts_one_issued_per_donation
  ON receipts(donation_id)
  WHERE status = 'issued';
CREATE INDEX idx_receipts_donation ON receipts(donation_id);
CREATE INDEX idx_receipts_status ON receipts(status);

-- Receipt Cancellation Requests (submitted by Donation Manager; approved by Admin or Super Admin)
CREATE TABLE receipt_cancellation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipts(id),
  requested_by UUID NOT NULL REFERENCES auth.users(id),
  reason TEXT NOT NULL,
  request_donation_reversal BOOLEAN NOT NULL DEFAULT FALSE,
  reversal_reason TEXT,
  status approval_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  review_decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rcr_receipt ON receipt_cancellation_requests(receipt_id);
CREATE INDEX idx_rcr_status ON receipt_cancellation_requests(status);

-- Audit Logs (intentionally append-only; no is_deleted column, no UPDATE/DELETE)
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id),
  actor_role app_role,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  previous_values JSONB,
  new_values JSONB,
  reason TEXT,
  approval_request_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- In-app Notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID REFERENCES auth.users(id),
  recipient_role app_role,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_notification_target CHECK (recipient_user_id IS NOT NULL OR recipient_role IS NOT NULL)
);

CREATE INDEX idx_notifications_user ON notifications(recipient_user_id, is_read);
CREATE INDEX idx_notifications_role ON notifications(recipient_role, is_read);

-- Email Delivery Logs
CREATE TABLE email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID REFERENCES receipts(id),
  recipient_email TEXT NOT NULL,
  sent_by UUID NOT NULL REFERENCES auth.users(id),
  provider TEXT,
  provider_message_id TEXT,
  delivery_status email_delivery_status NOT NULL DEFAULT 'queued',
  error_message TEXT,
  donation_status_at_send payment_status,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_email_logs_receipt ON email_logs(receipt_id);

-- Supporting Document Attachments (private storage by default)
CREATE TABLE attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  storage_bucket TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  uploaded_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT
);

CREATE INDEX idx_attachments_entity ON attachments(entity_type, entity_id) WHERE is_deleted = FALSE;

-- ---------------------------------------------------------------------------
-- 5. Triggers
-- ---------------------------------------------------------------------------

CREATE TRIGGER trg_donors_code
  BEFORE INSERT ON donors
  FOR EACH ROW EXECUTE FUNCTION generate_donor_code();

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_donors_updated_at BEFORE UPDATE ON donors FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_campaigns_updated_at BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_donation_requests_updated_at BEFORE UPDATE ON donation_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_donations_updated_at BEFORE UPDATE ON donations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_receipts_updated_at BEFORE UPDATE ON receipts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_rcr_updated_at BEFORE UPDATE ON receipt_cancellation_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_email_logs_updated_at BEFORE UPDATE ON email_logs FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_attachments_updated_at BEFORE UPDATE ON attachments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Enforce global no-hard-delete policy at the database layer
CREATE TRIGGER trg_no_delete_profiles BEFORE DELETE ON profiles FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_donors BEFORE DELETE ON donors FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_campaigns BEFORE DELETE ON campaigns FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_donation_requests BEFORE DELETE ON donation_requests FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_donations BEFORE DELETE ON donations FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_receipts BEFORE DELETE ON receipts FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_rcr BEFORE DELETE ON receipt_cancellation_requests FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_email_logs BEFORE DELETE ON email_logs FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();
CREATE TRIGGER trg_no_delete_attachments BEFORE DELETE ON attachments FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();

-- Enforce append-only audit_logs
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- ---------------------------------------------------------------------------
-- 6. Enable Row Level Security (Deny-by-Default; Policies in 0002)
-- ---------------------------------------------------------------------------

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE donors ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE donation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipt_cancellation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
