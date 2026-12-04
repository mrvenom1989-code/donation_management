-- 0003_grants.sql
-- Explicit PostgreSQL schema, table, view, sequence, and function privileges
-- for Supabase roles (anon, authenticated, service_role).
-- Row-level access remains strictly enforced by RLS policies in 0002_rls_and_functions.sql.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Service role (server-only privileged operations)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Public-safe aggregate views (no PII, only verified non-deleted donations)
GRANT SELECT ON public.public_campaign_progress TO anon, authenticated;
GRANT SELECT ON public.public_leaderboard TO anon, authenticated;

-- Public read access to active/completed campaigns (enforced by RLS)
GRANT SELECT ON public.campaigns TO anon;

-- Authenticated users: SELECT, INSERT, UPDATE only (NO DELETE anywhere)
GRANT SELECT, INSERT, UPDATE ON
  public.profiles,
  public.donors,
  public.campaigns,
  public.donation_requests,
  public.donations,
  public.receipts,
  public.receipt_cancellation_requests,
  public.notifications,
  public.email_logs,
  public.attachments
TO authenticated;

-- Audit logs: append-only (SELECT + INSERT only; no UPDATE or DELETE)
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

-- Sequences needed for donor_code and receipt_number generation
GRANT USAGE, SELECT ON SEQUENCE public.donor_code_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.receipt_number_seq TO authenticated;

-- Helper and RPC functions
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_operational_staff() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin_or_super() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_audit_reader() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_receipt_for_donation(UUID, TEXT) TO authenticated, service_role;
