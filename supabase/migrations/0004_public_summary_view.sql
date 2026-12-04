-- 0004_public_summary_view.sql
-- Public-safe overall verified fundraising summary (includes verified general/unassigned
-- and verified anonymous donations in total, without exposing any PII).

CREATE OR REPLACE VIEW public_overall_summary AS
SELECT
  COALESCE(SUM(d.amount) FILTER (WHERE d.payment_status = 'verified' AND d.is_deleted = FALSE), 0)::NUMERIC(14,2) AS total_verified_amount,
  COUNT(d.id) FILTER (WHERE d.payment_status = 'verified' AND d.is_deleted = FALSE) AS total_verified_donations,
  (
    SELECT COUNT(*)
    FROM campaigns c
    WHERE c.is_deleted = FALSE AND c.status = 'active'
  ) AS active_campaign_count
FROM donations d;

GRANT SELECT ON public.public_overall_summary TO anon, authenticated;
