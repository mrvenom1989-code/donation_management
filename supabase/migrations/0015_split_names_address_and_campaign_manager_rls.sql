-- 0015_split_names_address_and_campaign_manager_rls.sql
-- 1. Split full_name into first_name / last_name on profiles and donors.
-- 2. Split postal_address into address_line1, address_line2, city, province, postal_code on donors.
-- 3. Grant campaign_manager read-only audit/donation access (like auditor) plus
--    full create/update management over campaigns, community_events, and event_albums.
-- 4. Enforce minimum $51.00 (> $50.00) amount inside issue_receipt_for_donation().

-- Profiles: split name columns (keep full_name synced for existing views/queries)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT;

UPDATE public.profiles
SET
  first_name = COALESCE(NULLIF(first_name, ''), NULLIF(split_part(trim(full_name), ' ', 1), ''), full_name),
  last_name = COALESCE(
    NULLIF(last_name, ''),
    NULLIF(trim(substring(trim(full_name) FROM length(split_part(trim(full_name), ' ', 1)) + 1)), ''),
    ''
  )
WHERE first_name IS NULL OR last_name IS NULL;

-- Donors: split name & address columns (keep full_name and postal_address synced)
ALTER TABLE public.donors
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT,
  ADD COLUMN IF NOT EXISTS address_line1 TEXT,
  ADD COLUMN IF NOT EXISTS address_line2 TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS province TEXT,
  ADD COLUMN IF NOT EXISTS postal_code TEXT;

UPDATE public.donors
SET
  first_name = COALESCE(NULLIF(first_name, ''), NULLIF(split_part(trim(full_name), ' ', 1), ''), full_name),
  last_name = COALESCE(
    NULLIF(last_name, ''),
    NULLIF(trim(substring(trim(full_name) FROM length(split_part(trim(full_name), ' ', 1)) + 1)), ''),
    ''
  ),
  address_line1 = COALESCE(NULLIF(address_line1, ''), postal_address)
WHERE first_name IS NULL OR last_name IS NULL OR (address_line1 IS NULL AND postal_address IS NOT NULL);

-- Role helper functions
CREATE OR REPLACE FUNCTION public.is_audit_reader()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_user_role() IN ('super_admin', 'administrator', 'auditor', 'campaign_manager'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_campaign_manager_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(current_user_role() IN ('super_admin', 'administrator', 'campaign_manager'), FALSE);
$$;

-- Allow campaign_manager to manage campaigns
DROP POLICY IF EXISTS campaigns_manage_admin ON public.campaigns;
CREATE POLICY campaigns_manage_admin ON public.campaigns
  FOR ALL
  USING (is_campaign_manager_or_admin())
  WITH CHECK (is_campaign_manager_or_admin());

-- Allow campaign_manager to read & manage community_events
DROP POLICY IF EXISTS community_events_select_public_or_staff ON public.community_events;
CREATE POLICY community_events_select_public_or_staff ON public.community_events
  FOR SELECT
  USING (
    (is_deleted = FALSE AND is_published = TRUE)
    OR current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
  );

DROP POLICY IF EXISTS community_events_insert_admin ON public.community_events;
CREATE POLICY community_events_insert_admin ON public.community_events
  FOR INSERT
  WITH CHECK (is_campaign_manager_or_admin());

DROP POLICY IF EXISTS community_events_update_admin ON public.community_events;
CREATE POLICY community_events_update_admin ON public.community_events
  FOR UPDATE
  USING (is_campaign_manager_or_admin())
  WITH CHECK (is_campaign_manager_or_admin());

-- Allow campaign_manager to read & manage event_albums
DROP POLICY IF EXISTS event_albums_select_public_or_staff ON public.event_albums;
CREATE POLICY event_albums_select_public_or_staff ON public.event_albums
  FOR SELECT
  USING (
    (is_deleted = FALSE AND is_published = TRUE AND EXISTS (
      SELECT 1 FROM community_events ce
      WHERE ce.id = event_albums.event_id
        AND ce.is_deleted = FALSE
        AND ce.is_published = TRUE
    ))
    OR current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor', 'campaign_manager')
  );

DROP POLICY IF EXISTS event_albums_insert_admin ON public.event_albums;
CREATE POLICY event_albums_insert_admin ON public.event_albums
  FOR INSERT
  WITH CHECK (is_campaign_manager_or_admin());

DROP POLICY IF EXISTS event_albums_update_admin ON public.event_albums;
CREATE POLICY event_albums_update_admin ON public.event_albums
  FOR UPDATE
  USING (is_campaign_manager_or_admin())
  WITH CHECK (is_campaign_manager_or_admin());

-- Enforce minimum $51.00 (> $50.00) receipt issuance rule in atomic DB RPC
CREATE OR REPLACE FUNCTION public.issue_receipt_for_donation(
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

  IF v_donation.amount < 51.00 THEN
    RAISE EXCEPTION 'Official receipts can only be issued for donations greater than $50.00 ($51.00 and above).';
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
