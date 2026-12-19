-- 0017_performance_indexes_and_rpc.sql
-- Adds genuinely missing performance indexes (avoiding duplicates of 0001_foundation_schema.sql)
-- and a locked-down SECURITY INVOKER aggregate RPC for Donations KPI summary cards.

-- GIN indexes for /api/public/drive-image/[fileId] photo_urls containment checks
CREATE INDEX IF NOT EXISTS idx_community_events_photo_urls_gin
  ON public.community_events USING GIN (photo_urls)
  WHERE is_deleted = FALSE AND is_published = TRUE;

CREATE INDEX IF NOT EXISTS idx_event_albums_photo_urls_gin
  ON public.event_albums USING GIN (photo_urls)
  WHERE is_deleted = FALSE AND is_published = TRUE;

-- Composite index for status + date filtered donations ledger & reports
CREATE INDEX IF NOT EXISTS idx_donations_status_date
  ON public.donations (payment_status, donation_date DESC)
  WHERE is_deleted = FALSE;

-- Locked-down SECURITY INVOKER aggregate RPC (exact BIGINT/NUMERIC arithmetic; no floats)
CREATE OR REPLACE FUNCTION public.get_donation_summary()
RETURNS TABLE (
  verified_count BIGINT,
  verified_total NUMERIC(14, 2),
  pending_count BIGINT,
  pending_total NUMERIC(14, 2),
  failed_count BIGINT,
  reversed_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_operational_staff() OR public.is_audit_reader()) THEN
    RAISE EXCEPTION 'Forbidden: unauthorized role for donation summary.';
  END IF;

  RETURN QUERY
  SELECT
    COUNT(*) FILTER (WHERE d.payment_status = 'verified')::BIGINT AS verified_count,
    COALESCE(SUM(d.amount) FILTER (WHERE d.payment_status = 'verified'), 0.00)::NUMERIC(14, 2) AS verified_total,
    COUNT(*) FILTER (WHERE d.payment_status = 'pending')::BIGINT AS pending_count,
    COALESCE(SUM(d.amount) FILTER (WHERE d.payment_status = 'pending'), 0.00)::NUMERIC(14, 2) AS pending_total,
    COUNT(*) FILTER (WHERE d.payment_status = 'failed')::BIGINT AS failed_count,
    COUNT(*) FILTER (WHERE d.payment_status = 'reversed')::BIGINT AS reversed_count
  FROM public.donations d
  WHERE d.is_deleted = FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.get_donation_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_donation_summary() TO authenticated;
