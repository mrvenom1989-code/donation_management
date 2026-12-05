-- 0006_event_albums.sql
-- Event Albums for Past Community Events
-- Allows organizing photos into multiple named albums per community event.
-- Enforces global soft-delete policy (no hard deletes) and admin-only management.

CREATE TABLE event_albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES community_events(id),
  title TEXT NOT NULL,
  description TEXT,
  photo_urls TEXT[] NOT NULL DEFAULT '{}',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  updated_by UUID REFERENCES auth.users(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id),
  deletion_reason TEXT
);

CREATE INDEX idx_event_albums_event
  ON event_albums(event_id, display_order)
  WHERE is_deleted = FALSE AND is_published = TRUE;

CREATE TRIGGER trg_event_albums_updated_at
  BEFORE UPDATE ON event_albums
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_no_delete_event_albums
  BEFORE DELETE ON event_albums
  FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();

ALTER TABLE event_albums ENABLE ROW LEVEL SECURITY;

CREATE POLICY event_albums_select_public_or_staff ON event_albums
  FOR SELECT
  USING (
    (is_deleted = FALSE AND is_published = TRUE AND EXISTS (
      SELECT 1 FROM community_events ce
      WHERE ce.id = event_albums.event_id
        AND ce.is_deleted = FALSE
        AND ce.is_published = TRUE
    ))
    OR current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
  );

CREATE POLICY event_albums_insert_admin ON event_albums
  FOR INSERT
  WITH CHECK (is_admin_or_super());

CREATE POLICY event_albums_update_admin ON event_albums
  FOR UPDATE
  USING (is_admin_or_super())
  WITH CHECK (is_admin_or_super());

GRANT SELECT ON public.event_albums TO anon, authenticated;
GRANT INSERT, UPDATE ON public.event_albums TO authenticated;
GRANT ALL PRIVILEGES ON public.event_albums TO service_role;
