-- 0016_campaign_manager_readonly_rls.sql
-- Grants 'campaign_manager' the exact same read-only SELECT access as 'auditor'
-- across Donors, Donations, Donation Requests, Receipts, Cancellation Requests,
-- Expenses, Email Logs, Attachments, Storage (donation-attachments), and Campaigns.
-- Write permissions remain limited to campaigns, community_events, and event_albums.

-- DONORS
DROP POLICY IF EXISTS donors_select_policy ON public.donors;
CREATE POLICY donors_select_policy ON public.donors
  FOR SELECT
  USING (
    (is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
      OR user_id = auth.uid()
    ))
    OR (is_deleted = TRUE AND current_user_role() IN ('super_admin', 'administrator', 'auditor', 'campaign_manager'))
  );

-- CAMPAIGNS
DROP POLICY IF EXISTS campaigns_select_public_or_staff ON public.campaigns;
CREATE POLICY campaigns_select_public_or_staff ON public.campaigns
  FOR SELECT
  USING (
    (is_deleted = FALSE AND status IN ('active', 'completed'))
    OR current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
  );

-- DONATION REQUESTS
DROP POLICY IF EXISTS donation_requests_select ON public.donation_requests;
CREATE POLICY donation_requests_select ON public.donation_requests
  FOR SELECT
  USING (
    current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
    OR EXISTS (
      SELECT 1 FROM public.donors d
      WHERE d.id = donation_requests.donor_id
        AND d.user_id = auth.uid()
        AND d.is_deleted = FALSE
    )
  );

-- DONATIONS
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
    OR (is_deleted = TRUE AND current_user_role() IN ('super_admin', 'administrator', 'auditor', 'campaign_manager'))
  );

-- RECEIPTS
DROP POLICY IF EXISTS receipts_select ON public.receipts;
CREATE POLICY receipts_select ON public.receipts
  FOR SELECT
  USING (
    current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
    OR EXISTS (
      SELECT 1
      FROM public.donations dn
      JOIN public.donors d ON d.id = dn.donor_id
      WHERE dn.id = receipts.donation_id
        AND d.user_id = auth.uid()
        AND d.is_deleted = FALSE
    )
  );

-- RECEIPT CANCELLATION REQUESTS
DROP POLICY IF EXISTS rcr_select_staff_or_auditor ON public.receipt_cancellation_requests;
CREATE POLICY rcr_select_staff_or_auditor ON public.receipt_cancellation_requests
  FOR SELECT
  USING (
    current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
  );

-- EMAIL LOGS
DROP POLICY IF EXISTS email_logs_select_staff_or_auditor ON public.email_logs;
CREATE POLICY email_logs_select_staff_or_auditor ON public.email_logs
  FOR SELECT
  USING (
    current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
  );

-- ATTACHMENTS
DROP POLICY IF EXISTS attachments_select ON public.attachments;
CREATE POLICY attachments_select ON public.attachments
  FOR SELECT
  USING (
    is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
      OR uploaded_by = auth.uid()
    )
  );

-- EXPENSES
DROP POLICY IF EXISTS expenses_staff_select ON public.expenses;
CREATE POLICY expenses_staff_select ON public.expenses
  FOR SELECT
  USING (
    public.current_user_role() IN (
      'super_admin',
      'administrator',
      'donation_manager',
      'auditor',
      'campaign_manager'
    )
  );

-- STORAGE: DONATION ATTACHMENTS (READ-ONLY)
DROP POLICY IF EXISTS donation_attachments_staff_read ON storage.objects;
CREATE POLICY donation_attachments_staff_read ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'donation-attachments'
    AND current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
  );
