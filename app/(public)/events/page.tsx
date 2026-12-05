import Link from "next/link";
import { EventGalleryCard } from "@/components/public/EventGalleryCard";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getInstitutionDetails } from "@/lib/institution";
import { getAllPublicEvents } from "@/modules/public/queries";

export const dynamic = "force-dynamic";

export default async function PublicEventsPage() {
  const institution = getInstitutionDetails();
  const events = await getAllPublicEvents();

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF5]">
      <PublicHeader institutionName={institution.name} />

      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-12 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-amber-200/70 pb-4">
          <div>
            <h1 className="text-3xl font-bold text-stone-900">
              Community Events Gallery
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              Celebrating festivals, bhajans, and seva across Lethbridge &amp;
              Southern Alberta.
            </p>
          </div>
          <Link
            href="/"
            className="text-sm font-semibold text-[#8B0000] hover:underline"
          >
            &larr; Back to Home
          </Link>
        </div>

        {events.length === 0 ? (
          <div className="rounded-xl border border-amber-200/80 bg-white p-10 text-center text-sm text-stone-500 shadow-sm">
            No past community events published yet.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <EventGalleryCard key={ev.id} event={ev} />
            ))}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
