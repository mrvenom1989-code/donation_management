import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, MapPin } from "lucide-react";
import { AlbumGalleryViewer } from "@/components/public/AlbumGalleryViewer";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getInstitutionDetails } from "@/lib/institution";
import { getPublicEventBySlug } from "@/modules/public/queries";

export const dynamic = "force-dynamic";

export default async function PublicEventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const institution = getInstitutionDetails();
  const result = await getPublicEventBySlug(slug);

  if (!result) {
    notFound();
  }

  const { event, albums } = result;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF5]">
      <PublicHeader institutionName={institution.name} />

      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-12 space-y-10">
        <div className="space-y-3 border-b border-amber-200/70 pb-6">
          <Link
            href="/events"
            className="text-xs font-semibold text-[#8B0000] hover:underline"
          >
            &larr; All Community Events
          </Link>
          <h1 className="text-3xl font-bold text-stone-900">{event.title}</h1>
          <div className="flex flex-wrap gap-4 text-sm text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[#EA580C]" />
              {event.eventDate}
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#8B0000]" />
                {event.location}
              </span>
            )}
          </div>
          <p className="max-w-3xl text-stone-700 leading-relaxed whitespace-pre-line pt-2">
            {event.description}
          </p>
        </div>

        <AlbumGalleryViewer
          eventTitle={event.title}
          eventPhotos={event.photoUrls}
          albums={albums}
        />
      </main>

      <PublicFooter />
    </div>
  );
}
