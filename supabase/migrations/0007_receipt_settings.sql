-- 0007_receipt_settings.sql
-- Stores configurable institution receipt signatory (name, title, and optional signature image)
-- editable by Administrator and Super Admin from the admin portal.

CREATE TABLE receipt_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  signatory_name TEXT NOT NULL DEFAULT '',
  signatory_title TEXT NOT NULL DEFAULT '',
  signature_storage_path TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id)
);

INSERT INTO receipt_settings (id, signatory_name, signatory_title)
VALUES ('default', '', '')
ON CONFLICT (id) DO NOTHING;

CREATE TRIGGER trg_receipt_settings_updated_at
  BEFORE UPDATE ON receipt_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_no_delete_receipt_settings
  BEFORE DELETE ON receipt_settings
  FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();

ALTER TABLE receipt_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY receipt_settings_select_staff ON receipt_settings
  FOR SELECT
  USING (current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor'));

CREATE POLICY receipt_settings_update_admin ON receipt_settings
  FOR UPDATE
  USING (is_admin_or_super())
  WITH CHECK (is_admin_or_super());

GRANT SELECT ON public.receipt_settings TO authenticated;
GRANT UPDATE ON public.receipt_settings TO authenticated;
GRANT ALL PRIVILEGES ON public.receipt_settings TO service_role;

-- Private storage bucket for authorized signature image
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipt-signatures', 'receipt-signatures', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY receipt_signatures_staff_read ON storage.objects
  FOR SELECT
  USING (bucket_id = 'receipt-signatures' AND current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor'));

CREATE POLICY receipt_signatures_admin_write ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'receipt-signatures' AND is_admin_or_super());

CREATE POLICY receipt_signatures_admin_update ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'receipt-signatures' AND is_admin_or_super());
