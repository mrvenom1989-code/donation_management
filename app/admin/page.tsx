import Link from "next/link";

export default function AdminPortalPage() {
  return (
    <div className="min-h-screen bg-stone-50 p-6">
      <div className="mx-auto max-w-5xl rounded-2xl border border-stone-200 bg-white p-8 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-stone-900">
            Management &amp; Audit Portal
          </h1>
          <Link href="/" className="text-sm text-amber-700 hover:underline">
            Public Site
          </Link>
        </div>
        <p className="text-sm text-stone-600">
          Protected route for Super Admin, Administrator, Donation Manager, and
          Auditor roles. Database RLS and centralized RBAC helpers are
          initialized in Phase 1.
        </p>
      </div>
    </div>
  );
}
