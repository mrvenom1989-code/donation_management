-- 0008_donation_attachments_bucket.sql
-- Non-public storage bucket for donation/payment supporting documents
-- (cheque scans, e-transfer confirmations, bank receipts).

INSERT INTO storage.buckets (id, name, public)
VALUES ('donation-attachments', 'donation-attachments', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY donation_attachments_staff_read ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'donation-attachments'
    AND current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
  );

CREATE POLICY donation_attachments_staff_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'donation-attachments'
    AND is_operational_staff()
  );

CREATE POLICY donation_attachments_admin_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'donation-attachments'
    AND is_admin_or_super()
  );
