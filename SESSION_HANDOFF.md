# SESSION_HANDOFF.md

## Session 1 — 2026-12-05 (Phase 1: Foundation Instantiation)

### Completed Work
- Initialized Git repository and Next.js 15 (App Router, TypeScript strict mode, Tailwind CSS v4) project structure per `AGENTS.md` Section 21.
- Created `.env.example` with safe placeholders and `lib/env.ts` for runtime environment validation (keeping `SUPABASE_SERVICE_ROLE_KEY` strictly server-only).
- Designed and wrote PostgreSQL schema & RLS migrations:
  - `supabase/migrations/0001_foundation_schema.sql`: enums, sequences (`donor_code_seq`, `receipt_number_seq` starting at `1001`), core tables (`profiles`, `donors`, `campaigns`, `donation_requests`, `donations`, `receipts`, `receipt_cancellation_requests`, `audit_logs`, `notifications`, `email_logs`, `attachments`), `updated_at` triggers, `prevent_hard_delete()` triggers on all mutable/financial tables, and `prevent_audit_log_mutation()` on `audit_logs`.
  - `supabase/migrations/0002_rls_and_functions.sql`: role helper functions, atomic `issue_receipt_for_donation()` RPC, deny-by-default RLS policies for all 5 roles, and public-safe views (`public_campaign_progress`, `public_leaderboard`).
- Implemented centralized RBAC (`lib/permissions/rbac.ts`), integer-paise INR money & Indian-words utilities (`lib/utilities/money.ts`), IST datetime formatting (`lib/utilities/datetime.ts`), Supabase client/server/admin/middleware helpers (`lib/supabase/`), and core domain rule modules (`modules/donations/rules.ts`, `modules/receipts/rules.ts`, `modules/audit/logger.ts`, `modules/expenses/README.md`).
- Built initial App Router shells: public landing (`app/(public)/page.tsx`), login (`app/login/page.tsx`), auth callback (`app/auth/callback/route.ts`), admin portal (`app/admin/page.tsx`), donor portal (`app/donor/page.tsx`), and healthcheck (`app/api/health/route.ts`). Copied logo assets into `public/images/`.
- Added Vitest unit tests (`tests/rbac.test.ts`, `tests/money.test.ts`, `tests/donations-and-receipts.test.ts`).

### Next Steps
1. Apply `supabase/migrations/0004_public_summary_view.sql` in the Supabase SQL Editor.
2. Confirm product-owner open items from `AGENTS.md` Section 24 (institution legal details, anonymous leaderboard presentation, donor merge workflow).
3. Proceed to Phase 3 (Management portal: donor management, donation requests, donation entry, payment statuses, campaign management).

## Session 2 — 2026-12-05 (Phase 2: Public Website)

### Completed Work
- Added `supabase/migrations/0004_public_summary_view.sql` (`public_overall_summary` view for verified total collection including general/anonymous verified donations, without PII).
- Implemented `modules/public/formatting.ts` (integer-paise campaign progress percentage and INR formatting) and `modules/public/queries.ts` (SSR anon-client queries for `public_overall_summary`, `public_campaign_progress`, and `public_leaderboard`).
- Built responsive public components (`components/public/PublicHeader.tsx`, `components/public/CampaignCard.tsx`, `components/public/LeaderboardTable.tsx`) and updated `app/(public)/page.tsx` to render live verified totals, active/completed campaigns, public contributor leaderboard, and Donate Now entry points.
- Added unit tests in `tests/public-formatting.test.ts`.

## Session 3 — 2026-12-05 (Southern Alberta CAD/Mountain Time, Event Albums, & Phase 3 Management Portal)

### Completed Work
- Switched currency to CAD (`$`) with integer-cent arithmetic (`lib/utilities/money.ts`) and timezone to `America/Edmonton` (`lib/utilities/datetime.ts`, `.env.local`, `.env.example`, `lib/env.ts`).
- Incorporated official institution details (`1500 Sixmileway South, Lethbridge, Alberta T1K 8G2`, `sanatanlethbridge@gmail.com`, `516171758 RR0001`) via `lib/institution.ts` and `components/public/PublicFooter.tsx`.
- Added Ayodhya Ram Mandir hero image (`public/images/ayodhya-ram-mandir-hero.jpg`), emblem-inspired subtle palette, segmented milestone progress bars (`CampaignProgressBar.tsx`), campaign details modal (`CampaignModal.tsx`), Active/Past campaign tabs (`CampaignGrid.tsx`), and responsive mobile menu (`PublicHeader.tsx`).
- Added `community_events` (`0005_community_events.sql`) and `event_albums` (`0006_event_albums.sql`) with public gallery `/events`, `/events/[slug]` lightbox (`AlbumGalleryViewer.tsx`), and admin managers (`/admin/events`, `/admin/events/[id]`, `/admin/campaigns`).
- Implemented Phase 3 Management Portal:
  - Working Supabase Auth sign-in (`/login`) and shared `AdminTopBar` with sign-out.
  - Donor Management (`/admin/donors`, `/api/admin/donors`, `/api/admin/donors/[id]`): search by name/mobile/email/`donor_code`, duplicate detection (`409` warning), offline donor creation, audit logging, and Super Admin / Admin soft-delete & restore.
  - Donations & Requests (`/admin/donations`, `/api/admin/donations`, `/api/admin/donations/[id]`, `/api/admin/donation-requests/[id]`): record pending donations, convert requests, verify/fail/reverse payments with mandatory reasons and audit logs, and display distinct Verified vs. Pending vs. Failed vs. Reversed totals.

### Next Steps
1. Run `supabase/migrations/0008_donation_attachments_bucket.sql` in the Supabase SQL Editor.
2. Proceed to **Phase 8 (Hardening & Vercel Deployment)** — commit & push to GitHub, deploy to Vercel (`sanatanlethbridge.com`), configure Supabase Auth redirect URLs, and connect your external backup script.

## Session 15 — 2026-12-30 (Latest QA Register Fixes, 2-Step Structured Donor Registration & Same-Email Family Profile Switcher)

### Completed Work
- **Latest QA Defect Register (`master_defect_register_latest build.csv` — 0 Critical, 0 High)**:
  - `DEF-NB-011` (Option B) and `DEF-NB-005` confirmed closed/by-design by product owner (new donor request alerts already deliver to `super_admin`).
  - `DEF-P4-07` & `DEF-P3-05` (`app/admin/campaigns/page.tsx`): Moved **Create Campaign** validation/409 errors into `modalError` inside the dialog (`role="alert"`), reset `slugEdited` when slug is cleared, and stabilized generated Unicode `campaign-` fallback slugs while typing.
  - `DEF-NB-022` & `DEF-NB-023` (`app/api/admin/reports/export/route.ts`, `app/admin/reports/page.tsx`, `app/admin/campaigns/page.tsx`, `app/admin/donations/page.tsx`, `components/donor/DonorPortalClient.tsx`): Standardized KPI totals, `totalsRow` (keeping `$` prefix and commas), `campaign_report` status total, campaign targets, donation advantage preview, donation history (`dn.amount`), and donor requests to 2-decimal `en-CA` formatting via `formatCadFromCents()`.
  - `DEF-P2-01` & `DEF-P2-04` (`app/api/admin/reports/export/route.ts`, `app/admin/reports/page.tsx`, `app/admin/donations/page.tsx`): Appended `slug` to archived campaign filter dropdown options (`(Archived · <slug>)`) and wrapped long report table text columns (`min-w-[140px] max-w-[260px] break-words`).
  - `DEF-NB-020` (`app/admin/reports/page.tsx`): Added `forbidden` state on `403` to show a clean **Access Restricted** card without rendering tabs or Export buttons.
  - `DEF-NB-024`, `DEF-NB-028`, `DEF-NB-029`, `DEF-NB-030`, `DEF-P3-07`: Shortened `/admin/donors` placeholder (`"Search name, email, or DNR-ID"`), clarified Reports Quick Search (`"Filter current page..."`), hid inline chart bar-top labels below `480px` with lazy `useState` `matchMedia` init (`ReportChartCard.tsx`), added `htmlFor`/`id` pairings on `/donor`, changed `/events` card titles to `<h2>`, bumped mobile drawer tap targets to `min-h-[44px]`, and added consistent `maxLength`/`type="tel"`/`pattern` attributes (allowing `\.` for dots).
- **2-Step Donor Registration & Structured Profile Modal (Option 1)**:
  - `app/api/donor/auth/request-otp/route.ts` & `app/register/page.tsx`: Step 1 collects `Email *`, `First Name`, `Last Name`, and `Mobile Number` (no `postal_address` required at Step 1; `email` `maxLength={200}` matching Zod) and never overwrites existing offline donor profiles pre-OTP. Step 2 verifies OTP + sets password, navigating via `window.location.assign("/donor")`.
  - `app/api/donor/me/route.ts`: `GET` returns structured name/address fields, `needs_profile_completion`, and `familyProfiles`; `PATCH` accepts structured fields (keeping `full_name` & `postal_address` synced) and strips auth secrets from its response.
  - `app/api/donor/requests/route.ts`: Blocks submitting donation requests (`400`) when required receipt address fields are missing.
  - `components/donor/DonorPortalClient.tsx`: Auto-opens structured **Complete Your Donor Profile** modal when address is missing, shows persistent banner, blocks **Donate Now** until completed, and uses structured fields in **My Profile**.
- **Same-Email Family Profile Switcher (Approach A)**:
  - Added `app/api/donor/auth/switch-profile/route.ts`: `POST` verifies target `donorId` is active and shares the exact verified `session.email` (zero cross-email IDOR), then re-issues `shssa_donor_session`.
  - Added **Profile** dropdown in `/donor` Welcome header when multiple active donor profiles share the verified email.
- **Verification**:
  - `typecheck`: 0 errors | `lint`: 0 errors, 0 warnings | Vitest: **9/9 files (38/38 tests)** passed | `next build`: succeeded (38s) | Full Regression Suite (production build, `us-east-2` test DB): **106/106 passed, 0 failed** (0 JS/console errors; Campaign Collection Report reconciled 100% at `$153,833.61`).

## Session 14 — 2026-12-20 (QA Defect Register Fixes: `DEF-NB-002` through `DEF-NB-014` & Receipt Reissue)

### Completed Work
- **`DEF-NB-002` (High — Receipt Auto-Cancel & Guards)**:
  - `app/api/admin/donations/[id]/route.ts`: Reversing a donation (Admin / Super Admin only) now automatically cancels any active `status = "issued"` receipt(s), preserves receipt numbers, sets `cancelled_by` / `cancelled_at` / `cancellation_reason`, writes a distinct `receipt.cancelled_on_donation_reversal` audit entry alongside `donation.status_reversed`, and returns `cancelled_receipt_numbers`.
  - `app/api/admin/receipts/[id]/pdf/route.ts` & `app/api/donor/receipts/[id]/pdf/route.ts`: Block PDF/duplicate downloads with `409 Conflict` when receipt is `cancelled` or donation is `reversed`.
  - `app/api/admin/receipts/[id]/email/route.ts` & `app/api/admin/receipts/route.ts`: Block emailing reversed/cancelled receipts and block issuing/reissuing receipts on reversed/failed donations.
  - `app/api/admin/reports/export/route.ts`: Excluded reversed-pending-cancellation receipts from `Issued Receipts Total`, `issued` count, and the `Issued Receipts by Campaign ($)` chart.
  - `app/admin/donations/page.tsx` & `components/donor/DonorPortalClient.tsx`: Hid active PDF/duplicate/donor receipt links on reversed donations, fixed receipt reissue by removing `!cancelledRec` (now shows **`Reissue Receipt`** on valid donations with a cancelled prior receipt), and updated Donation Manager's receipt cancel button label to **`Request Cancel`**.
- **`DEF-NB-011` (High — Campaign Manager Option B Balanced Read-Only)**:
  - `lib/permissions/rbac.ts`: Added `"receipt:download_pdf"` (granted to `super_admin`, `administrator`, `donation_manager`, `auditor` — **not** `campaign_manager`); removed `"audit:read"` and `"report:export"` from `campaign_manager`.
  - `supabase/migrations/0018_campaign_manager_option_b_rls.sql` (**applied & verified on both `us-east-2` test DB and `ca-central-1` `shssa-donations-prod`**): Removed `'campaign_manager'` from `is_audit_reader()` and deleted-record SELECT branches while keeping `get_donation_summary()` working for read-only Donations KPIs.
  - Preserved `?includeDeleted=true` for `"campaign:manage"` in `app/api/admin/campaigns/route.ts`; hid Audit Trail fetches/panels, PDF links, and `Show archived` donor/expense toggles for `campaign_manager`.
- **Medium & Low Defects (`DEF-NB-004`, `005`, `006`, `007`, `008`, `010`, `012`, `013`, `014`)**:
  - `DEF-NB-004` & `014`: Replaced editable `/donor` forms with a clean access-required notice when signed in as Staff, and removed duplicate `Sign Out` button from Welcome card (`components/donor/DonorPortalClient.tsx`).
  - `DEF-NB-005`: Added `recipient_role: "super_admin"` notification insert in `app/api/donor/requests/route.ts`.
  - `DEF-NB-006`: Aligned `/privacy` Section 1 wording with required receipt postal address.
  - `DEF-NB-012`: Sanitized `assertPermission()` error messages so internal permission keys are never leaked; added `role` to `/api/donor/auth/session`; filtered unauthorized `AdminTopBar` links and `/admin` Server Component dashboard cards by role.
  - `DEF-NB-013` & Expense Register layout: Switched Donations/Expenses currency formatting to `formatCadFromCents()`, shortened Donations search placeholder, and redesigned Expense Register (`app/admin/expenses/page.tsx`) into the 5-column responsive layout matching Donations.
  - `DEF-NB-007`, `008`, `010`, `014`: Added `<main>` landmarks on `/admin/events/[id]`, `/login`, `/register`; added responsive `SHSSA` wordmarks and `xl` nav breakpoint in `AdminTopBar` / `PublicHeader`; created branded `app/not-found.tsx`; replaced stale `"Google Drive"` copy on `/admin/events` with `"Supabase Storage"`; added `tickFormatter` + bottom margin in `ReportChartCard.tsx`.
- **Verification**:
  - `typecheck`: 0 errors | `lint`: 0 errors, 0 warnings | Vitest: **9/9 files (38/38 tests)** passed | `next build`: succeeded (33s) | Full Regression Suite (production build, `us-east-2` test DB): **106/106 passed, 0 failed**.
  - Migration `0018` verified live on both `us-east-2` (`CM audit_logs: 0 rows`, `donations: 3 rows`, `get_donation_summary` OK) and `ca-central-1` (`is_audit_reader` excludes `campaign_manager`, `summary_allows_cm: true`).

## Session 13 — 2026-12-19 (Production Supabase Project Provisioned in `ca-central-1`)

### Completed Work
- Provisioned clean production Supabase project **`shssa-donations-prod`** via Supabase CLI in **`ca-central-1` (Canada Central / Montreal)** to co-locate with Vercel **`yul1` (Montreal)**:
  - **Project Ref:** `ojheqzuzcxdpdrkmsvey` | **API URL:** `https://ojheqzuzcxdpdrkmsvey.supabase.co` | **Status:** `ACTIVE_HEALTHY`
  - **Organization:** `sanatanhindulethbridge` (`dpadufashqguwrmwkhso`) — 2 of 2 Free Tier active slots currently in use alongside test project `mavjckvolxbcxebrlnzv` (`us-east-2`).
- Pushed all 17 migrations (`0001_foundation_schema.sql` → `0017_performance_indexes_and_rpc.sql`) cleanly via `npx.cmd supabase db push --remote=ojheqzuzcxdpdrkmsvey --yes` (17/17 succeeded on first run).
- Verified clean database state read-only (`supabase db query --read-only`):
  - Storage buckets present: `donation-attachments` (`public: false`), `event-photos` (`public: true`), `receipt-signatures` (`public: false`).
  - Fresh sequences: `receipt_number_seq = 1001`, `donor_code_seq = 1`, `expense_code_seq = 1`.
  - All data tables empty (`donors`, `donations`, `receipts`, `campaigns`, `events`, `expenses` = `0` rows).
  - RPC security verified: `anon` denied (`false`), `authenticated` allowed (`true`) on `public.get_donation_summary()`.
- Removed temporary generated Postgres password immediately after verification (app uses API keys, not DB password; user can set a known DB password anytime in **Dashboard → Project Settings → Database**).
- Left existing `us-east-2` test project, Vercel env vars, local `.env.local`, staff profiles, and `receipt_settings` completely untouched.

### Pending Prod Cutover Checklist (Do When Ready to Go Live)
1. **Set a memorable DB password** (optional, for `pg_dump`/backups): Dashboard (`ojheqzuzcxdpdrkmsvey`) → **Project Settings → Database → Reset Database Password**.
2. **Configure Auth URLs** on `ojheqzuzcxdpdrkmsvey` → **Authentication → URL Configuration**:
   - Site URL: `https://www.sanatanlethbridge.com`
   - Redirect URLs: `https://www.sanatanlethbridge.com/auth/callback`, `https://sanatanlethbridge.com/auth/callback`, `http://localhost:3000/auth/callback`
3. **Bootstrap First Super Admin**: Add user in **Authentication → Users** (auto-confirm email), then insert/update `public.profiles` with `role = 'super_admin'` and `is_active = true`.
4. **Signatures & Staff**: Either download President/Treasurer PNGs from old `us-east-2` project (**Storage → `receipt-signatures`**) and re-upload in `/admin/donations` → **Signatory Settings**, or auto-copy them + `receipt_settings` row. Then create real staff accounts in `/admin/users`.
5. **Switch Vercel Env Vars & Redeploy**: Replace only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in Vercel (Production) with `ojheqzuzcxdpdrkmsvey` keys and trigger a **Redeploy**. (Keep all `GMAIL_*`, `GOOGLE_*`, and `NEXT_PUBLIC_INSTITUTION_*` vars unchanged.)
6. **Verify Live (Read-Only)**: Do **not** run `scripts/regression-suite.mjs` against production (it creates QA records). Verify `/api/health`, `/`, `/events`, `/login`, and `/admin` clean `$0.00` KPIs, then pause old `us-east-2` test project (`mavjckvolxbcxebrlnzv`) once satisfied.

## Session 12 — 2026-12-19 (Enhancements, Reporting Revamp, Campaign Manager Role, QA Fixes & Performance Optimization)

### Completed Work
- **Receipt, Donor & Role Enhancements**:
  - Updated official receipt PDF (`modules/receipts/pdf.ts`): centered institution header, Amount in words mapped to eligible amount, simplified 3-line bottom disclaimer, `public/images/namaste.png` icons, and `$51.00` minimum receipt issuance rule (UI + API + RPC).
  - Split Donor/User names into mandatory `first_name` + `last_name` and structured donor address (`address_line1`, `address_line2` optional, `city`, `province`, `postal_code`) via `lib/utilities/donor-fields.ts` and `0015_split_names_address_and_campaign_manager_rls.sql`.
  - Updated duplicate donor detection to compare First Name, Last Name, Email, and Phone.
  - Added `campaign_manager` role (`0014_add_campaign_manager_role.sql`, `0016_campaign_manager_readonly_rls.sql`): read-only access to donations/donors/expenses/reports like Auditor, plus full Campaign & Event management.
  - Redesigned Donations table (`/admin/donations`) into 5 responsive columns, added `Show Reversed` checkbox + clickable **Reversed** KPI card, removed `donation:reverse` from `donation_manager`, moved Donor/Campaign/Event creation into role-gated modals, and added styled upload buttons across all file inputs.
- **Reporting Hub Revamp (`/admin/reports`, `/api/admin/reports/export`)**:
  - Added `minAmount`/`maxAmount` range filters, `campaignId` filter, totals row (`<tfoot>` + CSV/XLSX/PDF), Scorecard-inspired tabbed responsive layout, `Apply Filters` button with `AbortController`, Campaign `Group By` breakdown views, and Mountain Time day bounds (`lib/utilities/datetime.ts`) for `donor_register` & `audit_trail`.
  - Extracted filter-driven charts to `components/reports/ReportChartCard.tsx` with top `<LabelList />` data headers and lazy-loaded via `next/dynamic` (`ssr: false`, `h-52` skeleton).
- **Live QA Defect Fixes**:
  - Resolved mobile overflow in `LeaderboardTable.tsx` / `RecentDonorsList.tsx` (`DEF-NB-001`), reversed-donation active receipt warning & hidden Email (`DEF-NB-002`), payment method badge (`DEF-NB-003`), `/donor` Amount input validation (`DEF-NB-006`), `<main>` landmarks + `Escape` modal close (`DEF-NB-007`), archived campaigns in Donations filter (`DEF-P2-01`), Unicode slug fallback in Campaigns (`DEF-P3-05`), and Expenses Reset Filters (`DEF-NB-009`).
- **Performance Optimization & Async Donor Lookup**:
  - Generated crisp `160×160` `public/images/sanatan_logo_ui.png` (`47 KB`, down from `1.52 MB` `sanatan_nobg.png`) and `public/images/ayodhya-ram-mandir-hero.webp` (`113 KB`, down from `850 KB`); kept `sanatan_nobg.png` for PDF receipts.
  - Added 250ms debounce on `/admin/donors` search and route-transition skeletons (`app/admin/loading.tsx`, `app/(public)/loading.tsx`).
  - Consolidated `/admin/donations` initial mount via `?includeRef=true` (isolated per-query error handling) and `/admin/reports` initial preview via `?includeCampaigns=true`.
  - Tightened `POST /api/admin/receipt-settings` from `"campaign:manage"` to `"receipt:approve_cancellation"` (Admin / Super Admin only; verified `campaign_manager` receives `403`).
  - Added `components/admin/DonorSearchPicker.tsx` (250ms debounced async combobox with `aria-controls` / `useId()`) inside the Donation modal, eliminating the 100-donor dropdown limit.
  - Enabled 60s ISR (`revalidate = 60`) on `/`, `/events`, and `/events/[slug]` using cookie-free `lib/supabase/public.ts` and `lib/cache/revalidate-public.ts` wired into all public-affecting mutation routes.
  - Added `supabase/migrations/0017_performance_indexes_and_rpc.sql` (GIN indexes on `photo_urls`, composite `idx_donations_status_date`, and `SECURITY INVOKER` `public.get_donation_summary()` restricted to `authenticated`).
- **Database & Verification**:
  - User applied migrations `0014`, `0015`, `0016`, and `0017` in Supabase SQL Editor. Verified live: `anon` blocked from `get_donation_summary()` (`42501`), authenticated staff returns exact summary (`verified_count: 23`, `verified_total: 152770`).
  - `typecheck`: 0 errors | `lint`: 0 errors, 0 warnings | `vitest`: 9/9 files (37/37 tests) passed | `next build`: succeeded (`/` and `/events` prerendered with `Revalidate: 1m`, `Expire: 1y`) | `regression-suite.mjs` (production build): **100/100 passed, 0 failed**.

## Session 11 — 2026-12-13 (QA Defect Remediation: Validation, Workflows, Responsive UI & Accessibility)

### Completed Work
- **Security & Validation**:
  - Added `supabase/migrations/0013_fix_recent_donations_draft_filter.sql` (applied in Supabase SQL Editor; `public_recent_donations` masks `campaign_name` for draft/deleted campaigns to `'General Donation'`).
  - Rejected whitespace-only / leading-trailing-space passwords in `POST /api/admin/users`, `POST /api/donor/auth/verify-otp`, and `/admin/users` UI.
  - Escaped `%`, `_`, and `\` in `GET /api/admin/donors` search so `_` matches literally rather than acting as a single-char wildcard.
  - Enforced `target_amount > 0`, `end_date >= start_date`, and friendly `409` duplicate-slug errors in `/api/admin/campaigns` and `/api/admin/campaigns/[id]`.
- **Admin Portal & Workflows**:
  - Added **Edit Donor** modal in `/admin/donors` (`PATCH /api/admin/donors/[id]`) and modal-local `modalError` alert banners inside Donation, Expense, Donor, and Campaign modals.
  - Added `Show archived` toggle + `Restore` workflow for Campaigns (`?includeDeleted=true`, `restore: true`).
  - Excluded `draft` campaigns from Donation/Expense creation selectors while preserving `(Archived)` campaign labels on historical edits; disambiguated duplicate/archived campaign names in Fund Utilization (`modules/expenses/rules.ts`).
  - Added `page`/`pageSize` pagination and raised `audit_trail` query limit to `1000` in `/api/admin/reports/export` and `/admin/reports`.
  - Added `NFKD` normalization + fallback slugs in `/admin/campaigns` and `/admin/events`, numeric currency inputs (`type="number" step="0.01"`), local calendar date bounds (`max={toLocaleDateString("en-CA")}`), HTML5 `/v`-safe phone/email/length constraints, and modal-local attachment upload errors.
- **Responsive UI & Accessibility**:
  - Updated `PublicHeader.tsx` desktop nav breakpoint from `md:` to `lg:` (`1024px`) to avoid tablet header crowding.
  - Added `Escape`-to-close and `min-h-[40px]` tap targets in `AdminTopBar.tsx` mobile drawer.
  - Added `min-w-0` on grid/chart/table wrappers (`AdminAnalyticsSection.tsx`, `/admin/expenses`, `/admin/reports`, `/admin/donations` modals) and fixed `RECEIPT #` left-edge padding.
- **Verification**:
  - Updated `tests/regression-security.test.ts` (`33/33` Vitest tests) and `scripts/regression-suite.mjs` (`87/87` checks); `typecheck`, `lint`, and unit tests passed after final retrospective fixes.

## Session 10 — 2026-12-12 (Full-Stack QA Security Audit & Reusable Regression Test Bed)

### Completed Work
- **Security & RBAC Fixes**:
  - `app/api/public/drive-image/[fileId]/route.ts`: Blocked public IDOR access to private receipt PDFs by verifying `fileId` belongs to a published, non-deleted event/album and enforcing `image/*` content type.
  - `app/api/admin/donations/[id]/route.ts`: Included `advantage_amount` in `isFinancialEdit` protection and enforced `advantageCents <= amountCents` on `PATCH`.
  - `app/api/admin/notifications/route.ts`: Restricted `PATCH` (mark read) to `donation_request:manage` so read-only Auditors cannot mutate alerts.
  - `app/api/admin/receipts/[id]/email/route.ts` & `app/api/admin/events/[id]/route.ts`: Blocked emailing cancelled receipts and added Supabase `event-photos` Storage fallback on `PATCH`.
  - `app/admin/users/page.tsx` & `app/admin/donations/page.tsx`: Hid `/admin/users` form/table for unauthorized roles (`403`), hid financial override checkbox from non-Admins, and removed `#` in modal receipt badge.
  - `0012_dual_receipt_signatories.sql`: Added `AND dn.is_deleted = FALSE` to `public_recent_donations`.
- **Reporting Accuracy & CSV Security**:
  - `app/api/admin/reports/export/route.ts`: Fixed `campaign_report` to aggregate across all campaigns (including archived campaigns with verified gifts + General/Unassigned) so it reconciles 100% with `financial_summary`; added `issue_date` filters to `receipt_register`; added human-readable action labels & `expense_code` summaries in `audit_trail`.
  - `modules/reports/export-formats.ts`: Neutralized CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Reusable Regression Test Bed**:
  - Added `tests/regression-security.test.ts` (`32/32` Vitest tests) and `scripts/regression-suite.mjs` (`79/79` live Backend + Headless Chrome UI E2E checks via `npm.cmd run test:regression`).

## Session 9 — 2026-12-07 (White Theme, President & Treasurer Signatories, Leaderboard/Recent Donors & Auth Fixes)

### Completed Work
- **White Theme**: Updated all public, donor, auth, and admin pages from `#FFFBF5` to crisp `bg-white` with subtle `bg-stone-50/70` inner cards.
- **Dual Receipt Signatories (`0012_dual_receipt_signatories.sql`)**:
  - Added `President` and `Treasurer` authorized signature columns (`secretary_*` / `treasurer_*` with `'President'` default) and `INSERT` RLS + `GRANT SELECT, INSERT, UPDATE` on `receipt_settings`.
  - Updated `/api/admin/receipt-settings`, `/admin/donations` Signatory Settings, `load-receipt-pdf.ts`, and `modules/receipts/pdf.ts` (`sigH = 92`, `scaleToFit(145, 38)`) to print both signatures side-by-side.
  - Added `cleanSignatureImageToPng()` in `/admin/donations` to strip grey paper backgrounds to transparent PNG and tightly crop signatures on upload.
- **Public Leaderboard & Recent Donors**:
  - Added `public_recent_donations` view (`0012_dual_receipt_signatories.sql`) and `RecentDonorsList.tsx` (`lg:col-span-1`) beside `LeaderboardTable.tsx` (`lg:col-span-2`, top 10 contributors with `#1`–`#3` rank badges).
- **Security & Auth Fixes**:
  - Restricted per-donation and per-expense `/audit` routes and modal Audit Trail panels to `audit:read` (`super_admin`, `administrator`, `auditor`), hiding them from `donation_manager`.
  - Disabled browser autofill (`autoComplete="off"` / `"new-password"`) on `/admin/users` Create Staff Login.
  - Updated `/login` to use `window.location.assign(...)` after sign-in so Supabase SSR cookies are sent cleanly on redirect.

## Session 8 — 2026-12-06 (Expenses & Fund Utilization, User Management Cleanup & Vercel/Cloudflare Setup)

### Completed Work
- **Expenses & Fund Utilization (`0011_expenses.sql`)**: Added `expenses` table (`EXP-00001` sequence), RBAC permissions (`expense:read_all`, `expense:create`, `expense:update`, `expense:soft_delete`, `expense:restore`), `modules/expenses/rules.ts` (integer-cents summaries & distinct campaign/general utilization), API routes (`/api/admin/expenses`, `/api/admin/expenses/[id]`, `/api/admin/expenses/[id]/audit`), extended `/api/admin/attachments` for optional expense proof uploads, `/admin/expenses` UI (including optional proof upload during Record New Expense), and `expense_register` in Reporting Hub.
- **User Management Cleanup (`/admin/users`, `/api/admin/users`)**: Excluded `donor` accounts from User Management and hid `super_admin` accounts from non-Super Admin users.
- **GitHub & Vercel Hobby Sync**: Configured dual push targets on `origin` (`mrvenom1989-code` + `sanatanhindulethbridge-beep`) and aligned local git author to `sanatanhindulethbridge@gmail.com` for Vercel Hobby deployments.

### Pre-Go-Live Testing Note
- All current entries are test data. Before production launch, run a **one-time manual SQL reset** directly in the **Supabase SQL Editor** (temporarily disabling `prevent_hard_delete()` / `prevent_audit_log_mutation()` triggers, clearing test rows while preserving `profiles` staff accounts and `receipt_settings`, resetting `receipt_number_seq` to `1001`, `donor_code_seq` to `1`, and `expense_code_seq` to `1`, and immediately re-enabling all triggers). Do **not** add hard-delete endpoints or UI buttons to the application (`AGENTS.md` Section 5).

## Session 7 — 2026-12-06 (UX Refinements, Donor OTP Auth, Reporting Hub & Performance)

### Completed Work
- **Dashboard & Analytics**: Removed redundant KPI/chart clutter from `/admin/page.tsx` and refined `AdminAnalyticsSection.tsx` charts (`h-44`, `maxBarSize={40}`, rounded bars, subtle hover cursor).
- **Donor OTP Portal Auth (`0009_donor_otp_and_donation_edits.sql`)**: Added standalone donor OTP email verification via Gmail SMTP (`shssa_donor_session` cookie) + password login without requiring Supabase Auth user creation for donors (`/api/donor/auth/*`, `/register`, `/login`).
- **Donations, Requests & Official Receipts (`/admin/donations`)**:
  - Modal-based Create / View / Edit workflow with inline `+ New Donor` creation, mandatory Campaign / Purpose selection (`default ""`), CRA `Advantage Received` & `Eligible Amount` preview (`0010_donation_advantage_amount.sql`), and Cash auto-defaulting to `verified`.
  - Read-only **View** mode with per-donation **Audit Trail** (`/api/admin/donations/[id]/audit`), **Proof & Supporting Documents**, **Download PDF / Download Duplicate Copy**, **Created / Last Updated (MT)** timestamps, and an **Edit** switch.
  - Forward status progression (`pending` → `verified`) unlocked without justification; financial overrides (`verified` → `pending`/`failed`, or editing `donor_id`/`amount`/`advantage_amount` on verified/receipted donations) locked behind confirmation + mandatory reason for Admin/Super Admin.
  - Table list view cleaned up: **Receipt #** (without `#` prefix) as the first column, search bar by receipt # or donor name, `PDF`/`Email`/`Cancel`/`Issue Receipt` moved into `Actions`, and `Dup`/`Proof` moved into the View/Edit modal.
- **Google Drive Events & CRUD**: Added edit and soft-delete for Past Community Events and photos with Google Drive storage support (`GOOGLE_DRIVE_EVENTS_FOLDER_ID`).
- **Interactive Reporting Hub (`/admin/reports`, `/api/admin/reports/export`)**: Added live in-page report preview & filtering alongside CSV/XLSX/PDF export; excluded soft-deleted `DNR-00001` Super Admin from Donor Register; replaced raw UUIDs with `DN-XXXXXXXX`, `donor_code`, `receipt_number`, and campaign `slug`; added Mountain Time `created_mt`/`updated_mt` and human-readable Audit Trail summaries.
- **Performance Optimizations**:
  - `lib/supabase/middleware.ts`: Skipped redundant `supabase.auth.getUser()` calls on `/api/*` routes and anonymous public page requests without `sb-` auth cookies.
  - `app/admin/donations/page.tsx`: Split `loadReferenceData()` (mount-only) from `loadData()` (donations list only) so filter changes trigger 1 API call instead of 4.

### Next Steps
1. Review untracked `Receipt donation.pdf` at repo root (keep untracked/gitignored or remove before committing).
2. Commit & push changes to GitHub when ready, then deploy to Vercel (`sanatanlethbridge.com`) with Supabase Auth redirect URLs and production env vars.

## Session 6 — 2026-12-05 (Phase 7: Notifications, Private Supporting Documents & Privacy Policy)

### Completed Work
- Added `/privacy` (`app/(public)/privacy/page.tsx`) and footer link in `PublicFooter.tsx` for `sanatanlethbridge.com/privacy`.
- Added `0008_donation_attachments_bucket.sql` (private `donation-attachments` storage bucket + staff RLS).
- Built In-App Notifications (`/admin/notifications`, `/api/admin/notifications`) and linked `Alerts` in `AdminTopBar.tsx` and `/admin/page.tsx`.
- Built Private Supporting-Document Attachments (`/api/admin/attachments`, `/api/admin/attachments/[id]/download`) and **Proof** modal in `/admin/donations`.

## Session 5 — 2026-12-05 (Phase 6: Admin Dashboard Analytics & Export Centre)

### Completed Work
- Added `recharts` and `exceljs` for dashboard charts and `.xlsx` export generation.
- Implemented `modules/reports/analytics.ts` (integer-cents KPIs for Verified Total, Today/Month in `America/Edmonton`, Unique Donors, Average, and distinct Pending/Failed/Reversed counts) + `/api/admin/dashboard` + `AdminAnalyticsSection.tsx` embedded on `/admin`.
- Implemented `modules/reports/export-formats.ts` (CSV, XLSX, PDF) + `/api/admin/reports/export` (RBAC-enforced `report:export`, stable IDs, filters, and `report.exported` audit logging) + `/admin/reports` UI.
- Added unit tests in `tests/reports-and-analytics.test.ts`.

## Session 4 — 2026-12-05 (Phase 4 Receipts/Gmail/Drive & Phase 5 Donor Portal)

### Completed Work
- **Phase 4 (Receipts, Gmail, Google Drive & Approvals)**:
  - Server-side CRA-compliant PDF generator (`modules/receipts/pdf.ts`) matching `Receipt donation.pdf` with SHSSA logo, `1001+` sequence, Advantage received, Eligible amount, Amount in words, and regulatory footer.
  - Gmail SMTP manual email sending (`lib/integrations/gmail.ts`) and Google Drive OAuth2 PDF backup (`lib/integrations/google-drive.ts`), both verified live.
  - Admin Signatory Settings (`0007_receipt_settings.sql`, `/api/admin/receipt-settings`, `/admin/receipts`) for editable Name, Title, and PNG/JPEG signature upload.
  - Cancellation & approval workflow (`/api/admin/receipts/[id]/cancel`, `/api/admin/receipt-cancellations/[requestId]`) with mandatory donation-reversal prompt.
- **Phase 5 (Donor Portal)**:
  - Donor self-registration with email verification (`/register`) and secure email-verified offline profile linking (`modules/donors/link-profile.ts`).
  - Donor Portal (`/donor`, `DonorPortalClient.tsx`) + APIs (`/api/donor/me`, `/api/donor/requests`, `/api/donor/receipts/[id]/pdf`) for Donate Now requests, own donation history (including anonymous donations), own receipt PDF downloads with IDOR check, and profile updates.
