-- 0012_dual_receipt_signatories.sql
-- Adds Secretary & Treasurer authorized signatory columns to receipt_settings
-- and creates a public-safe view for recent verified donations (no PII).

ALTER TABLE public.receipt_settings
  ADD COLUMN IF NOT EXISTS secretary_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS secretary_title TEXT NOT NULL DEFAULT 'President',
  ADD COLUMN IF NOT EXISTS secretary_signature_path TEXT,
  ADD COLUMN IF NOT EXISTS treasurer_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS treasurer_title TEXT NOT NULL DEFAULT 'Treasurer',
  ADD COLUMN IF NOT EXISTS treasurer_signature_path TEXT;

CREATE OR REPLACE VIEW public.public_recent_donations AS
SELECT
  d.id,
  CASE
    WHEN d.is_anonymous THEN 'Anonymous Well-Wisher'
    ELSE dn.full_name
  END AS display_name,
  d.amount,
  d.donation_date,
  COALESCE(c.name, 'General Donation') AS campaign_name,
  d.created_at
FROM public.donations d
JOIN public.donors dn ON dn.id = d.donor_id
LEFT JOIN public.campaigns c ON c.id = d.campaign_id
WHERE d.is_deleted = FALSE
  AND dn.is_deleted = FALSE
  AND d.payment_status = 'verified'
ORDER BY d.donation_date DESC, d.created_at DESC
LIMIT 10;

DROP POLICY IF EXISTS receipt_settings_insert_admin ON public.receipt_settings;
CREATE POLICY receipt_settings_insert_admin ON public.receipt_settings
  FOR INSERT
  WITH CHECK (public.is_admin_or_super());

GRANT SELECT, INSERT, UPDATE ON public.receipt_settings TO authenticated;
GRANT SELECT ON public.public_recent_donations TO anon, authenticated;
