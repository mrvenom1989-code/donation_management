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
