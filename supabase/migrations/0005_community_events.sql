-- 0005_community_events.sql
-- Past Community Events showcase table + public event-photos storage bucket
-- Enforces global soft-delete policy (no hard deletes) and admin-only management.

CREATE TABLE community_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  event_date DATE NOT NULL,
  location TEXT,
  summary TEXT,
  description TEXT NOT NULL,
  photo_urls TEXT[] NOT NULL DEFAULT '{}',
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

CREATE INDEX idx_community_events_published
  ON community_events(event_date DESC)
  WHERE is_deleted = FALSE AND is_published = TRUE;

CREATE TRIGGER trg_community_events_updated_at
  BEFORE UPDATE ON community_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_no_delete_community_events
  BEFORE DELETE ON community_events
  FOR EACH ROW EXECUTE FUNCTION prevent_hard_delete();

ALTER TABLE community_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY community_events_select_public_or_staff ON community_events
  FOR SELECT
  USING (
    (is_deleted = FALSE AND is_published = TRUE)
    OR current_user_role() IN ('super_admin', 'administrator', 'donation_manager', 'auditor')
  );

CREATE POLICY community_events_insert_admin ON community_events
  FOR INSERT
  WITH CHECK (is_admin_or_super());

CREATE POLICY community_events_update_admin ON community_events
  FOR UPDATE
  USING (is_admin_or_super())
  WITH CHECK (is_admin_or_super());

GRANT SELECT ON public.community_events TO anon, authenticated;
GRANT INSERT, UPDATE ON public.community_events TO authenticated;
GRANT ALL PRIVILEGES ON public.community_events TO service_role;

-- Public showcase bucket for community event photos (distinct from private donation attachments)
INSERT INTO storage.buckets (id, name, public)
VALUES ('event-photos', 'event-photos', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY event_photos_public_read ON storage.objects
  FOR SELECT
  USING (bucket_id = 'event-photos');

CREATE POLICY event_photos_admin_insert ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'event-photos' AND is_admin_or_super());

CREATE POLICY event_photos_admin_update ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'event-photos' AND is_admin_or_super());
