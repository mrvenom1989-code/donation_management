# AGENT_LEARNINGS.md

## Environment & Tooling (Windows)
- `npm.ps1` is blocked by PowerShell execution policy in this environment; invoke `npm.cmd` (and `npx.cmd`) instead of `npm`.
- `rg` is not installed in PowerShell; use `Select-String` for text search.
- Network-bound `npm.cmd install` must run outside the sandbox (`BypassSandbox: true`), whereas local `typecheck`, `lint`, `test`, and `build` run cleanly inside the sandbox.

## Architecture & Business Rules
- **Money & Timezone**: Institution is **SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA** (`CAD $`, `America/Edmonton` Mountain Time). All money calculations in TypeScript use integer cents (`parseAmountToCents`, `formatCadFromCents`, `amountToWordsCad`) and `NUMERIC(14,2)` in PostgreSQL.
- **Donor Auth**: Donors authenticate via email OTP (Gmail SMTP) + password stored on `donors` (`0009_donor_otp_and_donation_edits.sql`) using signed `shssa_donor_session` cookies, separate from staff Supabase Auth `profiles`.
- **Global Soft-Delete**: Enforced both by convention (`is_deleted`, `deleted_at`, `deleted_by`, `deletion_reason`) and by database `BEFORE DELETE` triggers (`prevent_hard_delete()`) on all financial and historical tables. `audit_logs` is strictly append-only (`BEFORE UPDATE OR DELETE`).
- **Receipt Numbering**: `receipt_number_seq` starts at `1001` and is consumed atomically via `issue_receipt_for_donation()` in PostgreSQL.
- **UI & Performance**:
  - Never nest `<form>` elements inside a modal `<form>` (use `type="button"` handlers for sub-actions like proof upload).
  - Keep `middleware.ts` from calling `supabase.auth.getUser()` on `/api/*` routes or anonymous public requests without `sb-` cookies, as API routes already validate auth/RBAC.
