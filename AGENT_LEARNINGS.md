# AGENT_LEARNINGS.md

## Environment & Tooling (Windows)
- `npm.ps1` is blocked by PowerShell execution policy in this environment; invoke `npm.cmd` (and `npx.cmd`) instead of `npm`.
- `rg` is not installed in PowerShell; use `Select-String` for text search.
- Network-bound `npm.cmd install` and `.git` write operations (`git add`, `git commit`, `git push` due to `.git/index.lock`) must run outside the sandbox (`BypassSandbox: true`), whereas local `typecheck`, `lint`, and `test` run cleanly inside the sandbox.
- **Git & Vercel Hobby**: Local `origin` pushes to both `mrvenom1989-code/donation_management.git` and `sanatanhindulethbridge-beep/donation_management.git`; local `git config user.email` is `sanatanhindulethbridge@gmail.com` so Vercel Hobby allows private-repo auto-deployments.

## Architecture & Business Rules
- **Money & Timezone**: Institution is **SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA** (`CAD $`, `America/Edmonton` Mountain Time). All money calculations in TypeScript use integer cents (`parseAmountToCents`, `formatCadFromCents`, `amountToWordsCad`) and `NUMERIC(14,2)` in PostgreSQL.
- **Donor Auth**: Donors authenticate via email OTP (Gmail SMTP) + password stored on `donors` (`0009_donor_otp_and_donation_edits.sql`) using signed `shssa_donor_session` cookies, separate from staff Supabase Auth `profiles`.
- **Global Soft-Delete**: Enforced both by convention (`is_deleted`, `deleted_at`, `deleted_by`, `deletion_reason`) and by database `BEFORE DELETE` triggers (`prevent_hard_delete()`) on all financial and historical tables. `audit_logs` is strictly append-only (`BEFORE UPDATE OR DELETE`).
- **Receipt Numbering**: `receipt_number_seq` starts at `1001` and is consumed atomically via `issue_receipt_for_donation()` in PostgreSQL.
- **Supabase Migrations & RLS**:
  - Role helper functions in `0002_rls_and_functions.sql` are `current_user_role()`, `is_operational_staff()`, `is_admin_or_super()`, and `is_audit_reader()` (there is no `is_staff()` function).
  - Always include explicit `GRANT SELECT, INSERT, UPDATE ON public.<table> TO authenticated;` (and `GRANT USAGE, SELECT ON SEQUENCE ... TO authenticated;` + `GRANT ALL PRIVILEGES ... TO service_role;`) on new tables/sequences to prevent `permission denied for table` errors.
  - Any table queried with Supabase `.upsert()` requires **both** `INSERT` and `UPDATE` table `GRANT`s and RLS policies (`FOR INSERT` + `FOR UPDATE`), even when updating an existing row.
- **UI & Performance**:
  - Never nest `<form>` elements inside a modal `<form>` (use `type="button"` handlers for sub-actions like proof upload).
  - Keep `middleware.ts` from calling `supabase.auth.getUser()` on `/api/*` routes or anonymous public requests without `sb-` cookies, as API routes already validate auth/RBAC.
  - After client-side `supabase.auth.signInWithPassword()` or cookie-based login, use `window.location.assign(...)` rather than `router.push()` + `router.refresh()` to prevent RSC cookie races that can leave the login button stuck on `"Signing In..."`.
  - For uploaded signature photos, browser `<canvas>` background removal + tight cropping (`cleanSignatureImageToPng`) produces crisp transparent PNGs for `pdf-lib` without extra server dependencies.
- **Security, Reporting & Testing**:
  - Public storage/Drive proxies (`/api/public/drive-image/[fileId]`) must verify the requested ID belongs to a published, non-deleted public record and enforce `image/*` MIME types so private receipt PDFs cannot be accessed via IDOR.
  - Financial override checks (`PATCH /api/admin/donations/[id]`) must cover **all** receipt-affecting fields (`amount`, `advantage_amount`, `donor_id`, `donation_date`, `payment_method`), and read-only Auditor endpoints must never share mutation routes (`PATCH /api/admin/notifications` requires `donation_request:manage`).
  - Neutralize CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) in `escapeCsvCell()`, and include archived campaigns with verified gifts + General/Unassigned donations in `campaign_report` so it reconciles 100% with `financial_summary`.
  - Escape PostgREST `ILIKE` wildcards (`%`, `_`, `\`) in search filters instead of stripping `_`, and coerce numeric/string payloads cleanly in Zod API schemas (e.g., `z.union([z.string(), z.number()])`) when database drivers return numeric columns as numbers.
  - On CSS Grid cards (`lg:grid-cols-2`, `lg:grid-cols-3`) containing `overflow-x-auto` tables, Recharts `ResponsiveContainer`, or modal `<select>` fields, always set `min-w-0` on grid children so content never forces horizontal viewport overflow.
  - HTML5 `<input pattern="...">` uses the `/v` (`unicodeSets`) regex flag in modern Chromium: escape `(` and `)` inside character classes (`\(` `\)`), and use `new Date().toLocaleDateString("en-CA")` rather than `toISOString().slice(0, 10)` for `<input type="date" max={...}>` so UTC offsets do not reject "Today".
  - Run `npm.cmd run test:regression` after major changes (`scripts/regression-suite.mjs` uses Node 24's built-in CDP WebSocket against headless Chrome without `shell: true` and delays briefly after `taskkill` before deleting temp Chrome profiles on Windows). Do not launch `regression-suite.mjs` in default temp-server mode while `npm.cmd run dev` already holds `.next`; pass `--base-url=...` or run against a pre-built `next start` server to avoid `.next` contention and dev-compile timeouts.
- **Caching, Serverless Auth & Postgres RPCs**:
  - Use a cookie-free anon Supabase client (`lib/supabase/public.ts`) for ISR public pages (`revalidate = 60`), and call `revalidatePath()` via `lib/cache/revalidate-public.ts` in every mutation route that affects public data (donations, donors, campaigns, events, albums, receipt cancellation reversals).
  - Do **not** add cross-request in-memory TTL auth caches in serverless route handlers (`lib/permissions/server-auth.ts`); Vercel runs multiple isolated instances, so caching role lookups would delay revocation for deactivated/demoted staff.
  - Lock down Postgres aggregate RPCs with `SECURITY INVOKER` + `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION ... TO authenticated;` and keep `NUMERIC(14,2)` / `BIGINT` return types (never floats).
  - Keep Supabase hosted in North America for Lethbridge, Alberta production users; reduce roundtrip count (`?includeRef=true`, `?includeCampaigns=true`, RPC aggregation) and edge-cache public pages rather than migrating regions.
  - On Windows/PowerShell, use `createRequire(path.join(process.cwd(), "package.json"))` when running one-off ESM verification scripts outside the repo root so workspace `node_modules` resolve cleanly.
- **Supabase CLI & Multi-Region Deployment**:
  - `npx.cmd supabase projects create "<name>" --org-id "<org>" --region ca-central-1 --db-password "<pw>" --yes` bypasses the dashboard's broad "Americas" picker and provisions directly in **Canada Central / Montreal (`ca-central-1`)**, matching Vercel **`yul1` (Montreal)**.
  - Hosted Supabase CLI mutations (`projects create`, `db push`, `db query`) require `--yes` in non-interactive agent mode; use `--read-only` for safe verification queries with `supabase db query`.
  - Pass `--remote=<project-ref>` with `$env:SUPABASE_DB_PASSWORD` instead of deprecated `--db-url` for `supabase db push` / `supabase db query`.
  - Never run `scripts/regression-suite.mjs` against the clean production database (`ojheqzuzcxdpdrkmsvey`) because it creates QA test records and advances sequences.
- **Receipts, Reversals & Permission Boundaries**:
  - Reversing a donation via `PATCH /api/admin/donations/[id]` (Admin / Super Admin only) must also auto-cancel any active `issued` receipt(s) with a separate `receipt.cancelled_on_donation_reversal` audit entry, and PDF/duplicate download endpoints must return `409` for `cancelled` or `reversed` receipts.
  - `idx_receipts_one_issued_per_donation` allows one *active* (`status = 'issued'`) receipt per donation — after cancelling a receipt on a valid donation, the UI must show **`Reissue Receipt`** (never hide it behind `!cancelledRec`) so a new sequence number can be issued while preserving the cancelled receipt forever.
  - Keep `assertPermission()` error messages generic (`"Forbidden: you do not have permission to perform this action."`) so internal permission keys are never exposed in 403 responses.
  - `campaign_manager` uses Option B balanced read-only access: read-only Donations, Donors, Expenses + Campaign/Event management, **no** `audit:read`, `report:export`, or `receipt:download_pdf`.
  - When updating a function like `is_audit_reader()` in RLS migrations, double-check dependent `SECURITY INVOKER` RPCs (e.g., `get_donation_summary()`) so roles with read-only KPI access continue to work.
