-- 0002_rls_and_functions.sql
-- Row Level Security (RLS), Role Helpers, Public-Safe Views, and Atomic RPCs
-- Deny-by-default across all tables.

-- ---------------------------------------------------------------------------
-- 1. Role & Identity Helper Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION current_user_role()
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM profiles
  WHERE id = auth.uid()
    AND is_deleted = FALSE
    AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION is_operational_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_user_role() IN ('super_admin', 'administrator', 'donation_manager'), FALSE);
$$;

CREATE OR REPLACE FUNCTION is_admin_or_super()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_user_role() IN ('super_admin', 'administrator'), FALSE);
$$;

CREATE OR REPLACE FUNCTION is_audit_reader()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_user_role() IN ('super_admin', 'administrator', 'auditor'), FALSE);
$$;

-- ---------------------------------------------------------------------------
-- 2. Atomic Receipt Issuance RPC
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION issue_receipt_for_donation(
  p_donation_id UUID,
  p_place_of_issue TEXT DEFAULT NULL
)
RETURNS receipts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role app_role;
  v_donation donations%ROWTYPE;
  v_existing receipts%ROWTYPE;
  v_receipt receipts%ROWTYPE;
BEGIN
  v_role := current_user_role();
  IF v_role NOT IN ('super_admin', 'administrator', 'donation_manager') THEN
    RAISE EXCEPTION 'Unauthorized: role % cannot issue receipts.', v_role;
  END IF;

  SELECT * INTO v_donation
  FROM donations
  WHERE id = p_donation_id AND is_deleted = FALSE
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation % not found.', p_donation_id;
  END IF;

  SELECT * INTO v_existing
  FROM receipts
  WHERE donation_id = p_donation_id AND status = 'issued';

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  INSERT INTO receipts (
    donation_id,
    status,
    issue_date,
    place_of_issue,
    created_by,
    updated_by
  ) VALUES (
    p_donation_id,
    'issued',
    CURRENT_DATE,
    p_place_of_issue,
    auth.uid(),
    auth.uid()
  )
  RETURNING * INTO v_receipt;

  INSERT INTO audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    new_values
  ) VALUES (
    auth.uid(),
    v_role,
    'receipt.issued',
    'receipt',
    v_receipt.id,
    jsonb_build_object(
      'receipt_number', v_receipt.receipt_number,
      'donation_id', v_receipt.donation_id,
      'issue_date', v_receipt.issue_date
    )
  );

  RETURN v_receipt;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Enable RLS on All Tables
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

-- ---------------------------------------------------------------------------
-- 4. RLS Policies
-- ---------------------------------------------------------------------------

-- PROFILES
CREATE POLICY profiles_select_self_or_staff ON profiles
  FOR SELECT
  USING (
    id = auth.uid()
    OR current_user_role() IN ('super_admin', 'administrator', 'auditor')
  );

CREATE POLICY profiles_insert_admin ON profiles
  FOR INSERT
  WITH CHECK (
    (current_user_role() = 'super_admin')
    OR (current_user_role() = 'administrator' AND role <> 'super_admin')
  );

CREATE POLICY profiles_update_admin ON profiles
  FOR UPDATE
  USING (
    (current_user_role() = 'super_admin')
    OR (current_user_role() = 'administrator' AND role <> 'super_admin')
  )
  WITH CHECK (
    (current_user_role() = 'super_admin')
    OR (current_user_role() = 'administrator' AND role <> 'super_admin')
  );

-- DONORS
CREATE POLICY donors_select_policy ON donors
  FOR SELECT
  USING (
    (is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
      OR user_id = auth.uid()
    ))
    OR (is_deleted = TRUE AND current_user_role() IN ('super_admin', 'administrator', 'auditor'))
  );

CREATE POLICY donors_insert_staff ON donors
  FOR INSERT
  WITH CHECK (is_operational_staff());

CREATE POLICY donors_update_staff_or_self ON donors
  FOR UPDATE
  USING (
    is_operational_staff()
    OR (user_id = auth.uid() AND is_deleted = FALSE)
  )
  WITH CHECK (
    -- Only super_admin or administrator may soft-delete/deactivate a donor
    (is_deleted = FALSE AND (is_operational_staff() OR user_id = auth.uid()))
    OR (is_deleted = TRUE AND is_admin_or_super())
  );

-- CAMPAIGNS
CREATE POLICY campaigns_select_public_or_staff ON campaigns
  FOR SELECT
  USING (
    (is_deleted = FALSE AND status IN ('active', 'completed'))
    OR current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
  );

CREATE POLICY campaigns_insert_admin ON campaigns
  FOR INSERT
  WITH CHECK (is_admin_or_super());

CREATE POLICY campaigns_update_admin ON campaigns
  FOR UPDATE
  USING (is_admin_or_super())
  WITH CHECK (is_admin_or_super());

-- DONATION REQUESTS
CREATE POLICY donation_requests_select ON donation_requests
  FOR SELECT
  USING (
    current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
    OR EXISTS (
      SELECT 1 FROM donors d
      WHERE d.id = donation_requests.donor_id
        AND d.user_id = auth.uid()
        AND d.is_deleted = FALSE
    )
  );

CREATE POLICY donation_requests_insert_donor_or_staff ON donation_requests
  FOR INSERT
  WITH CHECK (
    is_operational_staff()
    OR EXISTS (
      SELECT 1 FROM donors d
      WHERE d.id = donation_requests.donor_id
        AND d.user_id = auth.uid()
        AND d.is_deleted = FALSE
    )
  );

CREATE POLICY donation_requests_update_staff ON donation_requests
  FOR UPDATE
  USING (is_operational_staff())
  WITH CHECK (is_operational_staff());

-- DONATIONS
CREATE POLICY donations_select ON donations
  FOR SELECT
  USING (
    (is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
      OR EXISTS (
        SELECT 1 FROM donors d
        WHERE d.id = donations.donor_id
          AND d.user_id = auth.uid()
          AND d.is_deleted = FALSE
      )
    ))
    OR (is_deleted = TRUE AND current_user_role() IN ('super_admin', 'administrator', 'auditor'))
  );

CREATE POLICY donations_insert_staff ON donations
  FOR INSERT
  WITH CHECK (is_operational_staff());

CREATE POLICY donations_update_staff ON donations
  FOR UPDATE
  USING (is_operational_staff())
  WITH CHECK (
    is_operational_staff()
    AND (is_deleted = FALSE OR is_admin_or_super())
  );

-- RECEIPTS
CREATE POLICY receipts_select ON receipts
  FOR SELECT
  USING (
    current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
    OR EXISTS (
      SELECT 1
      FROM donations dn
      JOIN donors d ON d.id = dn.donor_id
      WHERE dn.id = receipts.donation_id
        AND d.user_id = auth.uid()
        AND d.is_deleted = FALSE
    )
  );

CREATE POLICY receipts_insert_staff ON receipts
  FOR INSERT
  WITH CHECK (is_operational_staff());

CREATE POLICY receipts_update_policy ON receipts
  FOR UPDATE
  USING (is_operational_staff())
  WITH CHECK (
    -- Only super_admin or administrator can directly cancel a receipt
    (status = 'issued' AND is_operational_staff())
    OR (status = 'cancelled' AND is_admin_or_super())
  );

-- RECEIPT CANCELLATION REQUESTS
CREATE POLICY rcr_select_staff_or_auditor ON receipt_cancellation_requests
  FOR SELECT
  USING (current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor'));

CREATE POLICY rcr_insert_staff ON receipt_cancellation_requests
  FOR INSERT
  WITH CHECK (is_operational_staff() AND requested_by = auth.uid());

CREATE POLICY rcr_update_admin_only ON receipt_cancellation_requests
  FOR UPDATE
  USING (is_admin_or_super())
  WITH CHECK (is_admin_or_super());

-- AUDIT LOGS (append-only; readable only by super_admin, administrator, auditor)
CREATE POLICY audit_logs_select_authorized ON audit_logs
  FOR SELECT
  USING (is_audit_reader());

CREATE POLICY audit_logs_insert_authenticated ON audit_logs
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- NOTIFICATIONS
CREATE POLICY notifications_select_own_or_role ON notifications
  FOR SELECT
  USING (
    recipient_user_id = auth.uid()
    OR recipient_role = current_user_role()
  );

CREATE POLICY notifications_update_own ON notifications
  FOR UPDATE
  USING (
    recipient_user_id = auth.uid()
    OR recipient_role = current_user_role()
  )
  WITH CHECK (
    recipient_user_id = auth.uid()
    OR recipient_role = current_user_role()
  );

-- EMAIL LOGS
CREATE POLICY email_logs_select_staff_or_auditor ON email_logs
  FOR SELECT
  USING (current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor'));

CREATE POLICY email_logs_insert_staff ON email_logs
  FOR INSERT
  WITH CHECK (is_operational_staff());

-- ATTACHMENTS
CREATE POLICY attachments_select ON attachments
  FOR SELECT
  USING (
    is_deleted = FALSE AND (
      current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
      OR uploaded_by = auth.uid()
    )
  );

CREATE POLICY attachments_insert_staff ON attachments
  FOR INSERT
  WITH CHECK (is_operational_staff());

CREATE POLICY attachments_update_admin ON attachments
  FOR UPDATE
  USING (is_admin_or_super())
  WITH CHECK (is_admin_or_super());

-- ---------------------------------------------------------------------------
-- 5. Public-Safe Aggregate Views (no PII, only verified non-deleted donations)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public_campaign_progress AS
SELECT
  c.id,
  c.name,
  c.slug,
  c.description,
  c.target_amount,
  c.start_date,
  c.end_date,
  c.status,
  COALESCE(SUM(d.amount) FILTER (WHERE d.payment_status = 'verified' AND d.is_deleted = FALSE), 0)::NUMERIC(14,2) AS verified_amount,
  COUNT(DISTINCT d.donor_id) FILTER (WHERE d.payment_status = 'verified' AND d.is_deleted = FALSE) AS contributor_count
FROM campaigns c
LEFT JOIN donations d ON d.campaign_id = c.id
WHERE c.is_deleted = FALSE
  AND c.status IN ('active', 'completed')
GROUP BY c.id;

-- Public identifiable leaderboard: ONLY non-anonymous, verified, non-deleted donations
CREATE OR REPLACE VIEW public_leaderboard AS
SELECT
  dn.id AS donor_ref,
  dn.full_name AS display_name,
  SUM(d.amount)::NUMERIC(14,2) AS lifetime_verified_public_amount,
  COUNT(d.id) AS public_donation_count
FROM donations d
JOIN donors dn ON dn.id = d.donor_id
WHERE d.payment_status = 'verified'
  AND d.is_deleted = FALSE
  AND d.is_anonymous = FALSE
  AND dn.is_deleted = FALSE
GROUP BY dn.id, dn.full_name
ORDER BY lifetime_verified_public_amount DESC;
