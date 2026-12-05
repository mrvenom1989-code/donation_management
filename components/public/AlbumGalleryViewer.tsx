"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { PublicEventAlbumItem } from "@/modules/public/formatting";

interface AlbumGalleryViewerProps {
  eventTitle: string;
  eventPhotos: string[];
  albums: PublicEventAlbumItem[];
}

export function AlbumGalleryViewer({
  eventTitle,
  eventPhotos,
  albums,
}: AlbumGalleryViewerProps) {
  const sections: Array<{
    id: string;
    title: string;
    description: string | null;
    photos: string[];
  }> = [
    ...(eventPhotos.length > 0
      ? [
          {
            id: "highlights",
            title: "Event Highlights",
            description: null,
            photos: eventPhotos,
          },
        ]
      : []),
    ...albums.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      photos: a.photoUrls,
    })),
  ];

  const [activeTab, setActiveTab] = useState<string>("all");
  const [lightboxPhotos, setLightboxPhotos] = useState<string[] | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);

  useEffect(() => {
    if (!lightboxPhotos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxPhotos(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((i) => (i + 1) % lightboxPhotos.length);
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex(
          (i) => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxPhotos]);

  if (sections.length === 0) {
    return (
      <div className="rounded-xl border border-amber-200/80 bg-white p-8 text-center text-sm text-stone-500">
        No photo albums have been uploaded for this event yet.
      </div>
    );
  }

  const visibleSections =
    activeTab === "all"
      ? sections
      : sections.filter((s) => s.id === activeTab);

  return (
    <div className="space-y-8">
      {sections.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Event albums">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "all"
                ? "bg-[#EA580C] text-white"
                : "bg-white border border-amber-200 text-stone-700 hover:bg-amber-50"
            }`}
          >
            All Albums ({sections.length})
          </button>
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveTab(s.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === s.id
                  ? "bg-[#EA580C] text-white"
                  : "bg-white border border-amber-200 text-stone-700 hover:bg-amber-50"
              }`}
            >
              {s.title} ({s.photos.length})
            </button>
          ))}
        </div>
      )}

      {visibleSections.map((section) => (
        <section key={section.id} className="space-y-3">
          <div>
            <h2 className="text-xl font-bold text-stone-900">
              {section.title}
            </h2>
            {section.description && (
              <p className="text-sm text-stone-600">{section.description}</p>
            )}
          </div>

          {section.photos.length === 0 ? (
            <p className="text-sm text-stone-500">No photos in this album.</p>
          ) : (
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {section.photos.map((url, idx) => (
                <button
                  key={`${section.id}-${idx}`}
                  type="button"
                  onClick={() => {
                    setLightboxPhotos(section.photos);
                    setLightboxIndex(idx);
                  }}
                  className="group aspect-square overflow-hidden rounded-xl border border-amber-200/80 bg-stone-100 focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`${eventTitle} - ${section.title} photo ${idx + 1}`}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </button>
              ))}
            </div>
          )}
        </section>
      ))}

      {lightboxPhotos && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox"
          onClick={() => setLightboxPhotos(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxPhotos(null)}
            aria-label="Close lightbox"
            className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="h-6 w-6" />
          </button>

          {lightboxPhotos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex(
                  (i) => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length
                );
              }}
              aria-label="Previous photo"
              className="absolute left-2 sm:left-4 rounded-full bg-white/15 p-1.5 sm:p-2 text-white hover:bg-white/25"
            >
              <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxPhotos[lightboxIndex]}
            alt={`${eventTitle} enlarged view`}
            className="max-h-[80vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

          {lightboxPhotos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((i) => (i + 1) % lightboxPhotos.length);
              }}
              aria-label="Next photo"
              className="absolute right-2 sm:right-4 rounded-full bg-white/15 p-1.5 sm:p-2 text-white hover:bg-white/25"
            >
              <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
