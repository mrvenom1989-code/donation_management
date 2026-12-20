-- 0018_campaign_manager_option_b_rls.sql
-- DEF-NB-011 Option B (Balanced read-only for campaign_manager):
-- Keep read-only access to Donors, Donations, Expenses, Requests, Receipts metadata,
-- and full management of Campaigns, Community Events, and Event Albums.
-- Remove audit_logs read access (is_audit_reader) and soft-deleted donor/donation
-- visibility so campaign_manager cannot exceed donation_manager.

-- 1. Remove campaign_manager from is_audit_reader()
CREATE OR REPLACE FUNCTION public.is_audit_reader()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_user_role() IN ('super_admin', 'administrator', 'auditor'), FALSE);
$$;

-- 2. Keep get_donation_summary() working for campaign_manager read-only Donations KPIs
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
  IF NOT (
    public.is_operational_staff()
    OR public.is_audit_reader()
    OR public.current_user_role() = 'campaign_manager'
  ) THEN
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

-- 3. Remove campaign_manager from soft-deleted donor/donation SELECT branches
DROP POLICY IF EXISTS donors_select_policy ON public.donors;
CREATE POLICY donors_select_policy ON public.donors
  FOR SELECT
  USING (
    (is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
      OR user_id = auth.uid()
    ))
    OR (is_deleted = TRUE AND current_user_role() IN ('super_admin', 'administrator', 'auditor'))
  );

DROP POLICY IF EXISTS donations_select ON public.donations;
CREATE POLICY donations_select ON public.donations
  FOR SELECT
  USING (
    (is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
      OR EXISTS (
        SELECT 1 FROM public.donors d
        WHERE d.id = donations.donor_id
          AND d.user_id = auth.uid()
          AND d.is_deleted = FALSE
      )
    ))
    OR (is_deleted = TRUE AND current_user_role() IN ('super_admin', 'administrator', 'auditor'))
  );
