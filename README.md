# Donation Management Platform

Single-institution donation management, receipting, and financial transparency platform built with Next.js (App Router), TypeScript, Tailwind CSS, and Supabase (PostgreSQL + Auth + RLS).

Authoritative business rules and architecture requirements are documented in [AGENTS.md](./AGENTS.md).

## Getting Started

1. Copy `.env.example` to `.env.local` and fill in your Supabase credentials and institution details.
2. Apply migrations in `supabase/migrations/` to your Supabase PostgreSQL database in order:
   - `0001_foundation_schema.sql`
   - `0002_rls_and_functions.sql`
3. Install dependencies and run verification checks:
   ```bash
   npm install
   npm run typecheck
   npm run lint
   npm test
   npm run dev
   ```

## Scripts

- `npm run dev` — Start local Next.js development server
- `npm run build` — Build production bundle
- `npm run typecheck` — Run strict TypeScript type checking
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit & security regression tests
- `npm run verify` — Run typecheck, lint, and Vitest unit tests
- `npm run test:regression` — Start a temporary local server and run the full-stack Backend (API, RBAC, IDOR, Reports) + Headless Chrome Frontend E2E regression suite
- `npm run test:regression:api` — Run the full-stack Backend/API regression checks only (supports `REGRESSION_BASE_URL=https://www.sanatanlethbridge.com` to verify live deployments)
