import Link from "next/link";
import { getPublicEnv } from "@/lib/env";

export default function PublicHomePage() {
  const env = getPublicEnv();
  const institutionName =
    env.NEXT_PUBLIC_INSTITUTION_NAME || "Institution Name (Pending Configuration)";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/images/sanatan_nobgsmall.png"
              alt="Institution logo"
              className="h-10 w-10 object-contain"
            />
            <div>
              <p className="font-semibold text-stone-900 leading-tight">
                {institutionName}
              </p>
              <p className="text-xs text-stone-500">
                Donation &amp; Financial Transparency Portal
              </p>
            </div>
          </div>
          <nav className="flex items-center gap-3 text-sm">
            <Link
              href="/donor"
              className="rounded-md px-3 py-2 text-stone-700 hover:bg-stone-100 font-medium"
            >
              Donor Portal
            </Link>
            <Link
              href="/admin"
              className="rounded-md px-3 py-2 text-stone-700 hover:bg-stone-100 font-medium"
            >
              Management
            </Link>
            <Link
              href="/login"
              className="rounded-md bg-amber-700 px-4 py-2 text-white font-medium hover:bg-amber-800"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-12 space-y-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <span className="inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 border border-amber-200">
            Phase 1 Foundation Active
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
            {institutionName}
          </h1>
          <p className="mt-3 max-w-2xl text-stone-600 leading-relaxed">
            Welcome to the centralized donation management and transparency
            platform. Only verified donations are counted toward fundraising
            progress and public contributor rankings.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/donor"
              className="rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
            >
              Donate Now / Donor Portal
            </Link>
            <Link
              href="/admin"
              className="rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Admin &amp; Audit Portal
            </Link>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
              Verified Collection
            </h2>
            <p className="mt-2 text-2xl font-bold text-stone-900">₹0.00</p>
            <p className="mt-1 text-xs text-stone-500">
              Connect Supabase to load live verified totals.
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
              Active Campaigns
            </h2>
            <p className="mt-2 text-2xl font-bold text-stone-900">0</p>
            <p className="mt-1 text-xs text-stone-500">
              Campaigns and progress will appear in Phase 2.
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
              Receipt Sequence
            </h2>
            <p className="mt-2 text-2xl font-bold text-stone-900">1001+</p>
            <p className="mt-1 text-xs text-stone-500">
              Atomic, institution-wide numbering starting at 1001.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white py-6 text-center text-xs text-stone-500">
        {institutionName} &middot; Single-Institution Donation Management
        Platform
      </footer>
    </div>
  );
}
