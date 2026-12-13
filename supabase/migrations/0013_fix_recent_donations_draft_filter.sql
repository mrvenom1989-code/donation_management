-- 0013_fix_recent_donations_draft_filter.sql
-- Prevents unpublished draft or deleted campaign names from appearing on the
-- public Recent Donors feed (DEF-P4-03).

CREATE OR REPLACE VIEW public.public_recent_donations AS
SELECT
  d.id,
  CASE
    WHEN d.is_anonymous THEN 'Anonymous Well-Wisher'
    ELSE dn.full_name
  END AS display_name,
  d.amount,
  d.donation_date,
  CASE
    WHEN c.id IS NOT NULL AND c.is_deleted = FALSE AND c.status IN ('active', 'completed')
      THEN c.name
    ELSE 'General Donation'
  END AS campaign_name,
  d.created_at
FROM public.donations d
JOIN public.donors dn ON dn.id = d.donor_id
LEFT JOIN public.campaigns c ON c.id = d.campaign_id
WHERE d.is_deleted = FALSE
  AND dn.is_deleted = FALSE
  AND d.payment_status = 'verified'
ORDER BY d.donation_date DESC, d.created_at DESC
LIMIT 10;

GRANT SELECT ON public.public_recent_donations TO anon, authenticated;
