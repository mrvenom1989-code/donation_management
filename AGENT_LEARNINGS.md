# AGENT_LEARNINGS.md

## Environment & Tooling (Windows)
- `npm.ps1` is blocked by PowerShell execution policy in this environment; invoke `npm.cmd` (and `npx.cmd`) instead of `npm`.
- Network-bound `npm.cmd install` must run outside the sandbox (`BypassSandbox: true`), whereas local `typecheck`, `lint`, `test`, and `build` run cleanly inside the sandbox.

## Architecture & Business Rules
- **Money**: All INR calculations in TypeScript use integer paise (`parseInrToPaise`, `paiseToInrDecimal`) and `NUMERIC(14,2)` in PostgreSQL to eliminate floating-point drift.
- **Global Soft-Delete**: Enforced both by convention (`is_deleted`, `deleted_at`, `deleted_by`, `deletion_reason`) and by database `BEFORE DELETE` triggers (`prevent_hard_delete()`) on all financial and historical tables. `audit_logs` is strictly append-only (`BEFORE UPDATE OR DELETE`).
- **Receipt Numbering**: `receipt_number_seq` starts at `1001` and is consumed atomically via `issue_receipt_for_donation()` in PostgreSQL.
