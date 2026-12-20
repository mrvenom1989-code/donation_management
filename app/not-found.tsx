import Link from "next/link";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getInstitutionDetails } from "@/lib/institution";

export default function NotFoundPage() {
  const institution = getInstitutionDetails();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <PublicHeader institutionName={institution.name} />
      <main className="flex-1 mx-auto max-w-3xl w-full px-4 py-16 flex items-center justify-center">
        <div className="w-full rounded-2xl border border-amber-200/80 bg-white p-8 sm:p-12 text-center shadow-sm space-y-4">
          <p className="text-xs font-bold uppercase tracking-widest text-[#EA580C]">
            404 — Page Not Found
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
            We couldn&apos;t find that page
          </h1>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            The page you are looking for may have been moved or does not exist.
            Please return to the home page or explore our active campaigns.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="rounded-lg bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C]"
            >
              Back to Home
            </Link>
            <Link
              href="/events"
              className="rounded-lg border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Community Events
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
