import Link from "next/link";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { hasPermission } from "@/lib/permissions/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/domain";

export default async function AdminPortalPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let role: AppRole | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    role = (profile?.role as AppRole) ?? null;
  }
  const canExportReports = hasPermission(role, "report:export");
  const canManageUsers = hasPermission(role, "user:manage_operational");
  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Management & Audit Portal" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
        <div className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-8 shadow-sm space-y-2">
          <h1 className="text-2xl font-bold text-stone-900">
            Management &amp; Audit Portal
          </h1>
          <p className="text-sm text-stone-600">
            Role-protected portal for Super Admin, Administrator, Donation
            Manager, Campaign Manager, and Auditor accounts. All mutations are
            validated server-side, protected by RLS, and logged in the audit
            trail.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-2">
          <Link
            href="/admin/donors"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#1E3A8A] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Donor Management
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Search donors by name, mobile, email, or Donor ID; create offline
              donor profiles with duplicate detection; edit, archive, or restore
              profiles.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#1E3A8A]">
              Manage Donors &rarr;
            </span>
          </Link>

          <Link
            href="/admin/donations"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#D97706] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Donations, Requests &amp; Receipts
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Review pending requests, record and verify payments, issue/email
              official PDF receipts (1001+), upload proof, and manage
              cancellations.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#D97706]">
              Open Workspace &rarr;
            </span>
          </Link>

          <Link
            href="/admin/expenses"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#8B0000] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Expenses &amp; Fund Utilization
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Record operational and campaign expenses, attach bills/proof, and
              review fund utilization separately from donation receipts.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#8B0000]">
              Manage Expenses &rarr;
            </span>
          </Link>

          <Link
            href="/admin/campaigns"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#EA580C] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Campaign Management
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Create fundraising campaigns, set targets and dates, update
              campaign status, or soft-archive campaigns.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#EA580C]">
              Manage Campaigns &rarr;
            </span>
          </Link>

          <Link
            href="/admin/events"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#8B0000] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Past Community Events &amp; Albums
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Upload event photos, organize albums, add descriptions and dates,
              and publish community memories to the public gallery.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#8B0000]">
              Manage Events &rarr;
            </span>
          </Link>

          {canExportReports && (
          <Link
            href="/admin/reports"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#1E3A8A] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Reports &amp; Export Centre
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Export audit-ready Donation, Donor, Receipt, Campaign, and Audit
              Trail reports in CSV, XLSX, and PDF formats.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#1E3A8A]">
              Open Export Centre &rarr;
            </span>
          </Link>
          )}

          <Link
            href="/admin/notifications"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#EA580C] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Operational Alerts
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              View new donor requests, receipt cancellation requests, and
              workflow alerts.
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#EA580C]">
              View Alerts &rarr;
            </span>
          </Link>

          {canManageUsers && (
          <Link
            href="/admin/users"
            className="rounded-xl border border-amber-200/80 border-t-2 border-t-[#7F1D1D] bg-white p-6 shadow-sm hover:shadow-md transition-shadow block"
          >
            <h2 className="text-lg font-bold text-stone-900">
              User &amp; Role Management
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Create and manage logins for Administrators, Donation Managers,
              Campaign Managers, Auditors, and Donors (Super Admin accounts
              managed by Super Admin).
            </p>
            <span className="mt-4 inline-block text-xs font-semibold text-[#7F1D1D]">
              Manage Users &rarr;
            </span>
          </Link>
          )}
        </div>
      </main>
    </div>
  );
}
