# AGENTS.md --- Donation Management Platform

> **Purpose:** This file is the authoritative project instruction set
> for AI coding agents (including Antigravity, Codex, and other
> development agents) working in this repository.
>
> **Instruction priority:** Follow the confirmed business rules in this
> file. Do not silently reinterpret, weaken, or replace them. If
> implementation details conflict with these rules, stop and explain the
> conflict before proceeding.

------------------------------------------------------------------------

## 1. Project Overview

Build a secure, auditable, responsive donation management and financial
transparency platform for a **single institution**.

The platform has three main experiences:

1.  **Public website** --- information about the institution and its
    mission, fundraising progress, campaigns, public contributor
    leaderboard, and a donation entry point.
2.  **Admin/management portal** --- authenticated tools for managing
    donors, donations, campaigns, receipts, approvals, reporting, users,
    and audit history.
3.  **Donor portal** --- authenticated access for donors to manage their
    profile, submit donation requests, view donation history, and access
    receipts.

The initial product is for one institution with one centralized
financial structure, one central management team, one donor database,
and one institution-wide receipt sequence. Do not introduce multi-tenant
or multi-branch accounting complexity unless the product owner
explicitly approves a future change.

### Product principles

-   Financial accuracy and traceability take priority over convenience.
-   Preserve historical records; never erase financial history.
-   Apply role-based access control consistently in the UI, server, and
    database.
-   Treat public transparency and donor privacy as equally important.
-   Keep the architecture modular so planned features can be introduced
    without redesigning core donation records.
-   Prefer clear, maintainable implementation over unnecessary
    abstraction.

------------------------------------------------------------------------

## 2. Technology and Hosting Decisions

### Confirmed choices

-   **Hosting/deployment:** Vercel.
-   **Database and backend platform:** Supabase.
-   **Initial cost strategy:** Start with the Supabase free tier where
    practical, while designing with its quotas and limitations in mind.

### Recommended implementation stack

Unless the repository already contains an approved alternative, use:

-   Next.js with the App Router.
-   TypeScript with strict type checking.
-   Tailwind CSS.
-   shadcn/ui for accessible interface components.
-   Supabase PostgreSQL for relational data.
-   Supabase Auth for authentication.
-   Supabase Storage for supporting documents and generated files where
    appropriate.
-   Recharts for dashboard charts.
-   A reliable server-side PDF generation approach for receipts and
    reports.
-   Git and GitHub for version control.

Do not replace an established project dependency or framework without
first explaining the reason and impact.

### Environment and secrets

-   Keep secrets in environment variables.
-   Commit an `.env.example` containing variable names and safe
    placeholders only.
-   Never commit real credentials, API keys, tokens, service-role keys,
    or production secrets.
-   Never expose the Supabase service-role key to browser/client code.
-   Use the least-privileged Supabase key and access path appropriate to
    each operation.
-   Validate required environment variables at startup or at the
    relevant server boundary.
-   Do not log secrets or sensitive personal/financial information.

### Free-tier awareness

The free tier is an initial cost choice, not a promise of permanent free
hosting. Account for database, storage, bandwidth, email, function, and
inactivity limits. Do not design critical backup or recovery assumptions
around the free tier alone.

------------------------------------------------------------------------

## 3. Core Organizational and Financial Model

-   One institution.
-   One centralized ledger/financial structure.
-   One central management team.
-   One donor database.
-   One institution-wide receipt-number sequence.
-   Multiple campaigns are supported.
-   Donations may be linked to a campaign or recorded as
    general/unassigned donations.
-   No multi-branch accounting or multi-tenant support in the initial
    design.

Keep the distinction clear between: - A **donation request** (a donor's
intention/request to donate). - A **donation record** (the institution's
record of a donation/payment). - A **payment status** (whether the money
has been received and verified). - A **receipt** (a document issued for
a donation record).

A donation request must not be treated as collected money.

------------------------------------------------------------------------

## 4. Roles and Permissions

Implement the following roles:

### 4.1 Super Admin

-   Full system control.
-   Manage all users and permissions.
-   Manage donors, donations, campaigns, receipts, reports, and audit
    access.
-   Verify/mark donations successful.
-   Directly cancel receipts.
-   Approve or reject Donation Manager receipt-cancellation requests.
-   Delete/deactivate donor profiles using soft deletion.
-   Access deleted records and restore records where permitted.
-   Oversee backup verification and restoration readiness.

### 4.2 Administrator

-   Manage donors, donations, campaigns, receipts, and operational
    records.
-   Create/manage other Administrators and Donation Managers, but
    **cannot create a Super Admin**.
-   Verify/mark donations successful.
-   Directly cancel receipts without an additional approval.
-   Approve or reject Donation Manager receipt-cancellation requests.
-   Delete/deactivate donor profiles using soft deletion.
-   Access reports and permitted audit information.

### 4.3 Donation Manager

-   Perform day-to-day donation operations.
-   Create and update donor and donation records within assigned
    permissions.
-   Record payments and supporting information.
-   Verify/mark donations successful.
-   Generate receipts and manually send receipt emails.
-   Submit receipt-cancellation requests with a reason.
-   Cannot directly cancel a receipt.
-   Cannot delete or deactivate donor profiles.
-   Cannot create Super Admin or Administrator accounts unless a later
    permission change is explicitly approved.

### 4.4 Auditor

-   Read-only access to records and reports explicitly authorized for
    audit.
-   View donation, donor, receipt, campaign, and audit information as
    permitted.
-   Export authorized reports.
-   Cannot create or edit financial records, verify payments, cancel
    receipts, approve requests, or change permissions.

### 4.5 Donor

-   Access only their own donor profile, donation history, donation
    requests, and receipts.
-   Submit donation requests.
-   View request/payment status.
-   Update permitted personal details.
-   Download their own receipts, including receipts for donations marked
    anonymous publicly.
-   Cannot access another donor's private information or internal
    management records.

### Permission implementation requirements

-   Enforce permissions on the server and in Supabase Row Level Security
    (RLS), not only by hiding UI controls.
-   Deny access by default.
-   Centralize permission checks and avoid duplicating role logic
    throughout the application.
-   Test both allowed and denied access for every sensitive action.
-   A UI restriction is not a security boundary.

------------------------------------------------------------------------

## 5. Global Soft-Delete Policy --- Non-Negotiable

**There must be no hard-delete functionality anywhere in the
application.**

### Required behavior

-   Use a database deletion flag on applicable tables, such as
    `is_deleted BOOLEAN NOT NULL DEFAULT FALSE`.
-   When a record is deleted, set the flag rather than physically
    deleting the row.
-   Store deletion metadata where applicable:
    -   `deleted_at`
    -   `deleted_by`
    -   `deletion_reason`
-   Exclude soft-deleted records from normal views and standard searches
    by default.
-   Provide authorized ways to view deleted records and restore records
    where restoration is safe and appropriate.
-   Record deletion and restoration actions in the audit log.
-   Preserve foreign-key relationships and historical references.

### Financial and audit records

-   Donations, receipts, payment records, reversals, approval history,
    and audit logs must never be physically deleted.
-   Do not use cascading hard deletes for financial or historical
    records.
-   Corrections must use auditable workflows such as edits with history,
    receipt cancellation, payment reversal, or record deactivation.
-   Do not implement a generic "delete permanently" button, endpoint,
    SQL action, or background cleanup job.
-   Database migrations and maintenance scripts must respect this
    policy.

### Schema consistency

Use a consistent deletion-flag convention across applicable tables. If a
table is intentionally append-only and should never be deleted, document
that explicitly and do not expose a deletion action for it. Do not rely
on the deletion flag alone for authorization; access must also be
controlled by RLS and server-side permissions.

------------------------------------------------------------------------

## 6. Donor Management

### Required donor fields

-   Full name --- mandatory.
-   Mobile number --- mandatory.
-   Email address --- mandatory.
-   Postal address --- optional.
-   System-generated donor ID.
-   `created_at`, `updated_at`, `created_by`, and `updated_by`.

Use appropriate uniqueness/normalization rules, but do not assume mobile
number or email is globally unique without designing a safe
duplicate-resolution workflow.

### Required functionality

-   Create donor profiles.
-   Search by donor name, mobile number, email, and donor ID.
-   Detect likely duplicate donors and warn authorized users before
    creating another profile.
-   View a donor's complete donation and receipt history.
-   Update donor details while preserving audit history.
-   Allow an Administrator or Donation Manager to create a donor profile
    for an offline donor without creating a donor login.
-   Allow a donor to register later and securely associate their login
    with the existing donor profile.
-   Validate email addresses.
-   Verify email ownership during donor account registration using a
    suitable verification link or OTP.
-   Track email delivery outcomes where email is sent.

### Donor profile deletion

-   Only Super Admin and Administrator may delete/deactivate donor
    profiles.
-   Donor profile deletion is always a soft delete.
-   Preserve all donations, receipts, and audit references associated
    with the donor.
-   Do not allow donor deletion to cascade into financial records.
-   The precise donor restoration and duplicate-profile merge workflow
    should be designed explicitly before implementation.

------------------------------------------------------------------------

## 7. Donation Requests and Donation Records

### Phase 1 donation-request workflow

1.  Donor signs in.
2.  Donor selects **Donate Now**.
3.  Donor enters an amount.
4.  Donor selects a campaign or purpose, where applicable.
5.  Donor submits the request.
6.  The system notifies the relevant committee/management users.
7.  The committee contacts the donor and arranges payment outside the
    application.
8.  An authorized operational user records the actual payment/donation.
9.  An authorized user verifies the payment.
10. A receipt is generated and can be manually emailed.

A donation request is not a completed donation and must not increase
collected totals, campaign progress, or contributor rankings.

### Donation record fields

Design for at least:

-   Unique donation ID.
-   Donor ID.
-   Amount in INR.
-   Donation date.
-   Payment method.
-   Transaction/reference number, when applicable.
-   Campaign/purpose, where applicable.
-   Payment status.
-   Receipt relationship/reference.
-   Anonymous-public-display setting.
-   Recorded-by user.
-   Created/updated timestamps and user IDs.
-   Soft-delete metadata where applicable.

Use appropriate database constraints, indexes, and numeric precision for
monetary values. Never use floating-point arithmetic for money. Use a
suitable fixed-precision numeric/decimal database type and integer-safe
calculations in application code.

### Payment methods

Support selection of:

-   Cash.
-   UPI.
-   Bank transfer.
-   Cheque.
-   Card.
-   Other.
-   Future online payment gateway.

Keep the model extensible for a future payment gateway without requiring
a redesign of core donation records.

### Payment statuses and rules

Support at least:

-   Pending.
-   Successful/Verified.
-   Failed.
-   Reversed.

Rules:

-   Cash donations may be manually recorded by an Administrator or
    Donation Manager.
-   Cash proof attachment is not mandatory in the initial release.
-   Cheques remain Pending until cleared.
-   Bounced cheques must be marked Reversed with a reason and audit
    entry.
-   Bank transfers and online payments remain Pending until confirmed.
-   A donation becomes Successful/Verified only after the payment has
    been confirmed by an authorized process.
-   Super Admin, Administrator, and Donation Manager can verify/mark a
    donation successful.
-   Pending donation requests and pending payments must not count as
    collected funds.
-   Only verified/successful donations count toward public fundraising
    progress and confirmed collection totals.
-   Failed and reversed donations must not count toward verified totals
    or leaderboard totals.
-   Record status changes with actor, timestamp, reason where relevant,
    and previous/new values.

Do not silently treat entry of a transaction reference as proof that
funds have cleared.

------------------------------------------------------------------------

## 8. Anonymous Donations and Public Visibility

Anonymity is **per donation**, not per donor profile.

### Required behavior

-   A donor may have both anonymous and publicly attributable donations.
-   An authorized Administrator or Donation Manager can mark an
    individual donation anonymous when recording it, based on the
    donor's request.
-   Support the donor's ability to request anonymity through the
    donor-facing flow where appropriate.
-   The donor's real identity remains available to authorized internal
    users for accounting, receipt, and audit purposes.
-   Anonymous donations may count toward total verified fundraising
    progress.
-   Anonymous donations must not reveal the donor's identity on public
    pages or public leaderboards.
-   Donors must still be able to see their own anonymous donations and
    access their own receipts after login.

### Public leaderboard

-   Rank contributors by **total lifetime verified donations**.
-   Only verified/successful donations are eligible.
-   Anonymous donations must not be attributed publicly to an
    identifiable donor.
-   For a donor with both public and anonymous donations, only that
    donor's non-anonymous verified donations may contribute to their
    identifiable public ranking.
-   Do not expose donor email, phone, address, donor ID, or other
    private data on public pages.

The exact presentation of anonymous leaderboard entries (for example,
individual anonymous entries versus an aggregated anonymous total)
remains a product/UI detail to confirm before implementing that display.
Do not reveal identity while resolving it.

------------------------------------------------------------------------

## 9. Campaign Management

Support multiple campaigns.

A campaign should be able to store:

-   Campaign ID.
-   Name.
-   Description.
-   Fundraising target.
-   Start date and end date.
-   Status.
-   Created/updated metadata.
-   Soft-delete metadata.

Display and report:

-   Verified collection total.
-   Number of eligible contributors.
-   Progress percentage against target.
-   Campaign status and dates.

Only verified/successful donations linked to the campaign count toward
its collected amount. General donations not assigned to a campaign must
also be supported.

Do not calculate campaign progress using pending requests or unverified
payments.

------------------------------------------------------------------------

## 10. Receipt Management

### Receipt language and currency

-   Initial release: English only.
-   Currency: Indian Rupees (₹).
-   Architecture should allow Gujarati and Hindi receipt localization in
    a future release.
-   Display donation amount in numbers and words.
-   Tax-benefit eligibility and tax calculations are out of scope. The
    application records donation details; it must not claim or calculate
    tax eligibility.

### Receipt design

Use the institution's supplied sample receipt as the design reference
when it is added to the project files. Use the institution's actual
logo, name, address, contact details, and registration details supplied
by the product owner. Do not invent institutional details.

Adapt the sample to the Indian institution's requirements. Remove
foreign tax-specific fields that do not apply, including Canadian
"advantage received" or "eligible amount" concepts. Do not add tax
calculations.

Potential receipt fields include:

-   Institution name and logo.
-   Institution address and contact details.
-   Institution registration details, if supplied and applicable.
-   Receipt number.
-   Place of issue.
-   Donation date.
-   Receipt issue/generation date.
-   Donor name.
-   Donor address, if available and appropriate.
-   Donation amount in numerals and words.
-   Payment method.
-   Transaction reference, if applicable.
-   Donation purpose/campaign.
-   Authorized signatory/name/designation, when supplied.
-   Appropriate footer.

Do not invent missing legal, registration, or tax statements.

### Receipt numbering

-   First receipt number: **1001**.
-   Sequence: 1001, 1002, 1003, and so on.
-   One institution-wide sequence.
-   Generate numbers atomically in the database (for example, with a
    PostgreSQL sequence or a transaction-safe equivalent).
-   Never generate receipt numbers in the browser.
-   Ensure concurrent receipt creation cannot produce duplicate numbers.
-   Never reuse a receipt number, including after cancellation.
-   A duplicate copy retains the original receipt number and is clearly
    marked **DUPLICATE COPY**.
-   A cancelled receipt remains in the database with its original number
    and cancellation history.
-   Every receipt must be linked to its original donation record.

### Receipt operations

Support:

-   Generate receipt PDF.
-   Download receipt PDF.
-   Manually email receipt PDF.
-   Resend an existing receipt without creating a new receipt number.
-   Request/issue duplicate copies.
-   Cancel receipts through the permission workflow below.
-   Track receipt generation and email-delivery history.

Do not overwrite an issued receipt PDF in a way that destroys the
historical issued version. If a correction is required, define an
auditable correction/reissue process that preserves the original record.

### Manual email workflow and pending donations

Receipt email sending is a manual action, not automatic.

-   An authorized manager or administrator clicks **Send Receipt**.
-   The system emails the selected receipt PDF to the donor's mandatory
    email address.
-   Authorized managers/administrators may manually send a receipt even
    if the associated donation is still Pending.
-   Before sending, clearly display the donation's current payment
    status so the sender understands that it is not yet verified.
-   Sending a receipt must never automatically change payment status to
    Successful/Verified.
-   Log the receipt, recipient, sender, timestamp, attempt/result, and
    delivery status.
-   Resending must reuse the existing receipt number.
-   Never represent an email as delivered merely because an email
    request was accepted by a provider; use the provider's actual
    available delivery/status signal.

### Receipt cancellation workflow

-   Administrator and Super Admin may directly cancel a receipt without
    additional approval.
-   Donation Manager cannot directly cancel a receipt.
-   Donation Manager must submit a cancellation request with a mandatory
    reason.
-   Notify both Administrator and Super Admin when the request is
    submitted.
-   Approval by **either the Administrator or Super Admin** is
    sufficient; both approvals are not required.
-   An authorized approver may approve or reject the request.
-   Record requester, reason, approver, decision, timestamps, and
    outcome.
-   Do not delete the receipt record or reuse its number.
-   Preserve the issued receipt and cancellation event in history.

### Donation reversal prompt during cancellation

When cancelling a receipt, ask the user to explicitly decide whether the
associated donation's financial status should also be reversed.

-   Do not automatically reverse the donation merely because its receipt
    is cancelled.
-   Do not automatically leave it unchanged without asking.
-   Capture the user's explicit choice.
-   If reversal is selected, require an appropriate reason and perform a
    separate auditable financial-status transition.
-   If no reversal is selected, retain the donation's existing financial
    status.
-   Record receipt cancellation and donation reversal as distinct events
    in the audit trail.

For a Donation Manager cancellation request, the approval process must
clearly capture the requested receipt action and whether donation
reversal is requested. The exact point at which the approver confirms
the financial reversal should be implemented consistently and must not
allow an unapproved manager action to bypass the approval workflow.

------------------------------------------------------------------------

## 11. Expenses and Fund Utilization --- Planned Feature

Expenses and fund utilization are a planned part of the platform's
direction. Do not treat them as permanently out of scope.

### Initial implementation requirement: architecture readiness

Design the data model and module boundaries so expense management can be
added without redesigning the donor, donation, receipt, and campaign
foundations.

-   Keep donation records distinct from expense records.
-   Keep receipt records distinct from expense records.
-   Do not calculate a bank balance or cash balance merely by
    subtracting donation totals from expense totals unless a properly
    defined accounting model supports that calculation.
-   Allow future expenses to be categorized and linked to campaigns or
    approved purposes where appropriate.
-   Apply the global soft-delete policy and audit requirements to future
    expense records.
-   Keep permissions and approval workflows extensible.

### Planned future capabilities

The future expense/fund-utilization module may include:

-   Expense date and amount.
-   Expense category.
-   Description and purpose.
-   Payment method/reference.
-   Campaign or fund/purpose association.
-   Supporting document attachments.
-   Created-by, reviewed-by, and approved-by metadata.
-   Expense approval workflow.
-   Expense register and financial summaries.
-   Campaign-wise and overall utilization reports.
-   Public display of approved utilization summaries, if approved by the
    product owner.

Do not invent the final expense approval matrix, accounting treatment,
or public disclosure policy. Confirm those requirements before
implementing the expense module.

------------------------------------------------------------------------

## 12. Audit Trail and Record History

Auditability is a core system requirement.

### Standard metadata

For mutable business records, use appropriate fields such as:

-   `created_at`
-   `created_by`
-   `updated_at`
-   `updated_by`
-   `is_deleted`
-   `deleted_at`
-   `deleted_by`
-   `deletion_reason`

Store timestamps in UTC. Display dates/times in the user's configured
timezone; the initial operational display timezone is **Asia/Kolkata
(IST)**.

Viewing a record must not change its `updated_at` timestamp.

### Audit events

Record important actions, including:

-   Donor creation and updates.
-   Donor soft deletion and restoration.
-   Donation creation and edits.
-   Donation amount changes.
-   Donor/donation association changes.
-   Payment status changes and verification.
-   Payment reversals and bounced cheque handling.
-   Receipt generation, duplicate issuance, email sending, cancellation,
    and cancellation decisions.
-   Campaign creation, edits, status changes, and deletion/restoration.
-   User creation, deactivation, and permission changes.
-   Approval requests, approvals, and rejections.
-   Data exports.
-   Relevant authentication/security events.

### Audit log design

An audit event should capture, as appropriate:

-   Actor user ID and role.
-   Action.
-   Entity/table or record type.
-   Record ID.
-   Timestamp.
-   Previous values and new values for relevant changes.
-   Reason/comment where required.
-   Related approval/request ID where applicable.

Requirements:

-   Preserve financial history; do not overwrite the only copy of
    important previous values.
-   Audit logs must not be editable/deletable through ordinary
    application functions.
-   Protect audit access with RLS and server-side authorization.
-   Avoid recording secrets, passwords, tokens, or unnecessary sensitive
    data in audit payloads.
-   Sensitive changes must capture a reason where the workflow requires
    one.

------------------------------------------------------------------------

## 13. Admin Dashboard

The initial management dashboard should be designed around reliable,
verified data.

Candidate metrics and views:

-   Total verified donations.
-   Total verified amount.
-   Unique donors.
-   Today's verified collection.
-   Monthly verified collection.
-   Average verified donation.
-   Pending donations/payments.
-   Failed transactions.
-   Reversed transactions.
-   Campaign-wise collection.
-   Recent donation activity.
-   Collection trends.
-   Payment-method distribution.
-   Top contributors.
-   Donation activity timeline.

Clearly distinguish pending, verified, failed, and reversed amounts. Do
not label pending amounts as collected funds.

Finalize layout and exact metric definitions during UI/UX planning.
Ensure each metric is derived from documented business rules and
consistent database queries.

------------------------------------------------------------------------

## 14. Reports and Data Export Centre

The application must support audit-friendly exports.

### Formats

-   XLSX.
-   CSV.
-   PDF.

### Initial report types

-   Donation register.
-   Donor register.
-   Receipt register.
-   Campaign report.
-   Financial summary.
-   Audit trail.
-   Pending donations.

### Filters

Where applicable:

-   Date range.
-   Donor.
-   Campaign.
-   Payment method.
-   Payment status.
-   Receipt status.
-   Recorded-by/Donation Manager.

### Export rules

-   Enforce role-based export permissions.
-   Log who exported, when, and which filters/report were used.
-   Include stable record IDs so auditors can trace rows back to the
    application.
-   Preserve cancelled receipts and reversed/failed donation history in
    appropriate reports.
-   Make report definitions explicit about whether totals include only
    verified records or include other statuses separately.
-   Prevent exports from leaking information the requesting role is not
    authorized to see.

A consolidated audit-ready export package may be added, containing the
donation register, donor register, receipt register, campaign
collection, financial summary, and audit history.

------------------------------------------------------------------------

## 15. Notifications and Supporting Documents

Plan for an in-app notification mechanism and an email
notification/logging mechanism.

Potential notification events:

-   New donation request.
-   New receipt-cancellation request.
-   Receipt-cancellation approval/rejection.
-   Receipt email result.
-   Other operational events approved by the product owner.

Support optional supporting-document uploads for donation/payment
records in the initial design. Apply file-type/size validation, access
control, secure storage policies, and non-public storage by default.

WhatsApp notifications may be considered as a future integration; do not
make them a dependency for the initial release.

------------------------------------------------------------------------

## 16. Authentication and Security

-   Use Supabase Auth or an explicitly approved authentication
    implementation.
-   Verify donor email ownership during donor account registration.
-   Securely associate a donor login with the correct existing donor
    profile; do not rely on an unverified email or client-supplied donor
    ID alone.
-   Use RLS policies for all tables exposed through Supabase client
    access.
-   Perform sensitive operations through trusted server-side code or
    secure database functions.
-   Validate all inputs on the server, even when client-side validation
    exists.
-   Protect against IDOR, privilege escalation, SQL injection, XSS, CSRF
    where applicable, unsafe file uploads, and insecure direct object
    references.
-   Use secure session handling and appropriate rate limiting for
    authentication and sensitive endpoints.
-   Never trust role names, user IDs, donation status, receipt numbers,
    or amounts supplied by the browser without server-side validation.
-   Do not expose private donor details or documents publicly.
-   Review every new table, view, RPC, storage bucket, and API route for
    its access policy before merging.

------------------------------------------------------------------------

## 17. Database and Architecture Standards

-   Use relational modeling with foreign keys and appropriate
    constraints.
-   Add indexes for common searches, joins, filters, and reporting
    queries.
-   Use database migrations for schema changes; do not make undocumented
    manual production changes.
-   Keep migrations version-controlled and reviewable.
-   Use transactions for multi-step financial operations.
-   Generate unique IDs and receipt numbers on the server/database side.
-   Prevent race conditions in receipt numbering, verification,
    cancellation, and approval flows.
-   Use fixed-precision numeric types for money.
-   Define allowed status transitions and validate them server-side and,
    where practical, at the database layer.
-   Keep audit event creation coupled to important mutations so a
    successful mutation cannot silently lose its audit record.
-   Avoid broad cascade deletion; the global policy prohibits hard
    deletion.
-   Design RLS policies alongside table schemas, not as a later cleanup
    task.
-   Separate domain/business logic from UI components.
-   Keep modules cohesive and interfaces explicit.

### Suggested initial domain modules

-   Authentication and permissions.
-   Donors.
-   Donations.
-   Donation requests.
-   Campaigns.
-   Receipts.
-   Receipt-cancellation approvals.
-   Audit.
-   Notifications and email logs.
-   Reports and exports.
-   Attachments.
-   Future expenses and fund utilization.

### Suggested database entities

The final schema must be designed after inspecting the repository and
validating relationships. Likely entities include:

-   `profiles` or `users`
-   `roles` / permission mapping
-   `donors`
-   `donations`
-   `donation_requests`
-   `campaigns`
-   `receipts`
-   `receipt_cancellation_requests` or a general approval-request model
-   `audit_logs`
-   `notifications`
-   `attachments`
-   `email_logs`

Future entities may include expenses, expense categories, expense
approvals, and fund-utilization records.

These are design candidates, not a command to create every table without
a reviewed schema. Avoid duplicating concepts or creating unnecessary
tables.

------------------------------------------------------------------------

## 18. User Interface and Accessibility

-   Build responsive layouts for mobile, tablet, and desktop.
-   Use a consistent design system and reusable components.
-   Prioritize clear financial status labels and understandable
    workflows.
-   Distinguish actions by risk; destructive-looking actions must
    clearly communicate that they are soft-delete, cancellation, or
    reversal operations.
-   Confirm sensitive actions and require reasons where specified.
-   Do not hide important payment status context when generating or
    emailing receipts.
-   Provide useful empty, loading, success, and error states.
-   Use accessible labels, keyboard navigation, focus states, and
    semantic HTML.
-   Avoid displaying internal-only donor details on public pages.

Visual branding and institution-specific content will be supplied
separately by the product owner. Do not invent the institution's
identity, logo, registration number, address, or legal wording.

------------------------------------------------------------------------

## 19. Testing and Quality Gates

Before considering a feature complete:

-   Add or update automated tests for its business rules.
-   Test role permissions, including denied actions.
-   Test RLS policies and direct API/database access paths.
-   Test soft deletion and restoration behavior.
-   Test that financial records and audit history are not hard-deleted.
-   Test receipt numbering under concurrent requests.
-   Test payment-status transitions and verified-total calculations.
-   Test that pending requests/payments do not inflate collected totals.
-   Test anonymous donations do not leak identity and are counted
    correctly in public totals.
-   Test that only public verified donations contribute to an
    identifiable donor leaderboard entry.
-   Test receipt cancellation approvals by either Administrator or Super
    Admin.
-   Test that Donation Managers cannot directly cancel receipts or
    delete/deactivate donor profiles.
-   Test the cancellation prompt and separate donation-reversal
    behavior.
-   Test that manually emailing a pending receipt does not verify the
    donation.
-   Test exports for permissions, filters, record traceability, and
    correct status totals.
-   Test file upload access controls.
-   Run formatting, linting, type checking, and the relevant test suite
    before reporting completion.

Do not claim tests passed unless they were actually run and their
results inspected. Report any skipped tests and known failures.

------------------------------------------------------------------------

## 20. Development Workflow for AI Agents

At the beginning of **every** new agent session:

1.  Read this `AGENTS.md` completely.
2.  Read `SESSION_HANDOFF.md` if it exists.
3.  Read `AGENT_LEARNINGS.md` if it exists.
4.  Inspect the current repository structure, package scripts,
    environment example, migrations, and relevant code before editing.
5.  Check Git status and avoid overwriting the user's uncommitted work.
6.  Identify the current phase and the smallest coherent task to
    complete.
7.  Confirm that the proposed implementation agrees with the business
    rules in this file.

During work:

-   Make focused, incremental changes.
-   Prefer existing patterns and components when they are sound.
-   Do not rewrite unrelated modules.
-   Do not silently change business rules or database semantics.
-   Do not fabricate data, institutional details, credentials, test
    results, or external integration status.
-   Do not run destructive commands or migrations against production
    without explicit authorization.
-   Explain material architectural choices and trade-offs.
-   If a requirement is ambiguous, record the ambiguity and ask the
    product owner before implementing an irreversible or financially
    significant behavior.
-   Update tests and migrations with the feature.
-   Keep documentation aligned with actual implementation.

At the end of a substantial task/session:

1.  Run relevant checks and tests.
2.  Summarize what changed and what was verified.
3.  Update `SESSION_HANDOFF.md` with completed work, files changed,
    migrations, test results, outstanding issues, and next steps.
4.  Add reusable technical discoveries or recurring pitfalls to
    `AGENT_LEARNINGS.md`.
5.  Do not claim a task is complete if important acceptance criteria
    remain unmet.

### Required companion files

-   `SESSION_HANDOFF.md` --- concise chronological development handoffs:
    completed work, current state, files/database changes, issues,
    decisions, and next steps. Prefer useful session summaries over an
    unstructured raw transcript.
-   `AGENT_LEARNINGS.md` --- durable technical learnings, implementation
    discoveries, recurring pitfalls, and validated project-specific
    patterns.

Do not overwrite useful historical handoff or learning entries. Append
or update them carefully.

------------------------------------------------------------------------

## 21. Suggested Project Structure

Adapt to the existing repository rather than forcing a folder layout. A
possible structure is:

``` text
donation-platform/
├── app/
│   ├── (public)/
│   ├── admin/
│   ├── donor/
│   └── api/
├── components/
│   ├── ui/
│   ├── dashboard/
│   ├── donations/
│   ├── donors/
│   └── receipts/
├── modules/
│   ├── donors/
│   ├── donations/
│   ├── donation-requests/
│   ├── campaigns/
│   ├── receipts/
│   ├── approvals/
│   ├── audit/
│   ├── notifications/
│   ├── reports/
│   └── expenses/           # planned module; may be introduced in a later phase
├── lib/
│   ├── supabase/
│   ├── permissions/
│   └── utilities/
├── types/
├── supabase/
│   ├── migrations/
│   └── seed/
├── public/
├── tests/
├── AGENTS.md
├── SESSION_HANDOFF.md
├── AGENT_LEARNINGS.md
└── README.md
```

------------------------------------------------------------------------

## 22. Suggested Delivery Phases

Treat these as a planning baseline. Confirm the current priority with
the product owner before starting a new phase.

1.  **Foundation:** repository setup, Supabase connection, schema
    design, migrations, authentication, roles, RLS, audit foundation,
    soft-delete foundation.
2.  **Public website:** institution information, mission/vision,
    campaigns, fundraising target/progress, public leaderboard, donation
    entry point.
3.  **Management portal:** donor management, donation requests, donation
    entry, payment statuses, campaign management.
4.  **Receipts and approvals:** PDF receipts, sequence generation,
    manual email sending, duplicate copies, cancellation and approval
    workflows.
5.  **Donor portal:** registration/linking to donor profile, own
    donation history, requests, receipts, profile management.
6.  **Reports and exports:** dashboards, registers, filters,
    XLSX/CSV/PDF exports, audit-friendly reporting.
7.  **Expense/fund-utilization module:** detailed workflow and
    accounting requirements to be confirmed before implementation;
    architecture should be ready.
8.  **Hardening and deployment:** security review, RLS review, test
    coverage, accessibility, performance, deployment, backup/restore
    validation.
9.  **Future enhancements:** payment gateway, WhatsApp integration,
    localization, and other approved features.

------------------------------------------------------------------------

## 23. Backup and Recovery

The product owner already has a separate scheduled backup script used
for multiple project databases and intends to add this Supabase database
to that existing process.

-   Do not build a separate in-app backup scheduler initially.
-   Document the database and storage backup/restore considerations.
-   Super Admin is responsible for periodically checking that backups
    are being created and testing restoration.
-   Do not claim that backups are working until the actual external
    backup process has been configured and tested.
-   Confirm whether database backups also cover uploaded files in
    Supabase Storage; do not assume they do.
-   Document any free-tier limitations affecting backup, point-in-time
    recovery, or retention.
-   Never run a restore or destructive recovery operation against
    production without explicit authorization.

------------------------------------------------------------------------

## 24. Confirmed Decisions vs. Items Requiring Product-Owner Confirmation

The following are confirmed and must be implemented as written:

-   Single institution and centralized financial structure.
-   Vercel hosting and Supabase backend/database.
-   Five roles: Super Admin, Administrator, Donation Manager, Auditor,
    Donor.
-   Mandatory donor name, mobile, and email; address optional.
-   Cash can be entered without mandatory proof initially.
-   Cheques and bank transfers remain pending until confirmed.
-   Super Admin, Administrator, and Donation Manager can verify
    donations.
-   Only verified donations count toward collected totals and
    fundraising progress.
-   Anonymity is per donation.
-   Public contributor ranking is by lifetime verified public donations.
-   Receipt numbering begins at 1001 and is institution-wide,
    sequential, concurrency-safe, and never reused.
-   Duplicate copies retain the original receipt number and are marked
    accordingly.
-   Receipt emails are manually sent; sending is permitted even while
    payment is Pending, with status clearly shown and logged.
-   Administrator and Super Admin can directly cancel receipts.
-   Donation Manager must request receipt cancellation; either
    Administrator or Super Admin can approve.
-   During receipt cancellation, ask whether the donation's financial
    status should also be reversed.
-   Donor profiles can be deleted/deactivated only by Super Admin and
    Administrator.
-   All deletion is soft deletion; no hard deletes anywhere.
-   Expenses/fund utilization are planned; design the architecture for
    them, with detailed workflow to be finalized before implementation.
-   Backups are handled by the product owner's existing external
    scheduled script; no in-app scheduler initially.
-   Initial receipt language is English and currency is INR; tax-benefit
    calculations are out of scope.

Before implementing the following, seek clarification if the choice
affects financial correctness, privacy, permissions, or irreversible
workflow:

-   Exact institution legal/registration details and receipt branding
    content.
-   Exact anonymous leaderboard presentation (individual anonymous rows
    versus aggregate).
-   Donor profile restoration and duplicate-profile merge behavior.
-   Whether approval workflows beyond receipt cancellation are required
    for other sensitive operations.
-   Exact accounting treatment and approval matrix for future expenses.
-   Exact payment evidence/reconciliation rules for UPI and bank
    transfers.
-   Exact rules for editing donation amounts or donor associations after
    verification.
-   Final notification channels and providers.
-   Final public disclosure rules for fund utilization.
-   Any change to the confirmed role permissions or global soft-delete
    policy.

When asking for clarification, ask one focused question at a time and
explain why the answer matters.

------------------------------------------------------------------------

## 25. Definition of Done

A task is not done merely because the UI appears to work. A feature is
complete only when:

-   Its business behavior matches this file.
-   Permissions are enforced server-side and at the database boundary.
-   Data validation and error handling are implemented.
-   Relevant audit events are recorded.
-   Soft-delete and financial-history rules are respected.
-   Tests cover the important success and failure paths.
-   Relevant checks have been run and reported accurately.
-   Documentation and handoff notes reflect the actual state.

**Final rule: preserve financial history, protect donor privacy, and
never silently change an approved business rule.**
