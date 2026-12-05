import Link from "next/link";
import { Calendar, Images, MapPin } from "lucide-react";
import type { PublicEventItem } from "@/modules/public/formatting";

interface EventGalleryCardProps {
  event: PublicEventItem;
}

export function EventGalleryCard({ event }: EventGalleryCardProps) {
  const coverPhoto = event.photoUrls[0];
  const photoTotal = event.totalPhotoCount ?? event.photoUrls.length;
  const albumTotal = event.albumCount ?? 0;

  return (
    <Link
      href={`/events/${encodeURIComponent(event.slug)}`}
      className="group overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-sm hover:shadow-md transition-shadow flex flex-col"
    >
      {coverPhoto ? (
        <div className="aspect-video w-full overflow-hidden bg-stone-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverPhoto}
            alt={event.title}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        </div>
      ) : (
        <div className="aspect-video w-full bg-gradient-to-br from-amber-50 to-orange-100 flex items-center justify-center text-xs font-medium text-amber-800">
          Community Event Album
        </div>
      )}

      <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <h3 className="text-lg font-bold text-stone-900 group-hover:text-[#8B0000] transition-colors">
            {event.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-stone-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-[#EA580C]" />
              {event.eventDate}
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#8B0000]" />
                {event.location}
              </span>
            )}
          </div>
          <p className="mt-2.5 text-sm text-stone-600 line-clamp-3">
            {event.summary || event.description}
          </p>
        </div>

        <div className="pt-3 border-t border-amber-100 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1 text-stone-500">
            <Images className="h-3.5 w-3.5 text-[#EA580C]" />
            {albumTotal > 0
              ? `${albumTotal} ${albumTotal === 1 ? "album" : "albums"} · `
              : ""}
            {photoTotal} {photoTotal === 1 ? "photo" : "photos"}
          </span>
          <span className="font-semibold text-[#8B0000] group-hover:underline">
            Open Albums &rarr;
          </span>
        </div>
      </div>
    </Link>
  );
}
