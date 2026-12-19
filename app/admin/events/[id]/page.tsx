"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import type { AppRole } from "@/types/domain";

interface AdminAlbum {
  id: string;
  title: string;
  description: string | null;
  photo_urls: string[];
  display_order: number;
  is_published: boolean;
}

interface AdminEventSummary {
  id: string;
  title: string;
  slug: string;
  event_date: string;
}

export default function AdminEventAlbumsPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;

  const [event, setEvent] = useState<AdminEventSummary | null>(null);
  const [albums, setAlbums] = useState<AdminAlbum[]>([]);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAlbums = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/admin/events/${eventId}/albums`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load event albums.");
      setLoading(false);
      return;
    }
    setEvent(json.event ?? null);
    setAlbums(json.albums ?? []);
    setRole(json.role ?? null);
    setLoading(false);
  }, [eventId]);

  useEffect(() => {
    void loadAlbums();
  }, [loadAlbums]);

  async function handleCreateAlbum(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const formData = new FormData();
    formData.set("title", title);
    formData.set("description", description);
    formData.set("display_order", displayOrder || "0");
    formData.set("is_published", "true");
    if (files) {
      for (const f of Array.from(files)) {
        formData.append("photos", f);
      }
    }

    const res = await fetch(`/api/admin/events/${eventId}/albums`, {
      method: "POST",
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      setError(json.error || "Failed to create album.");
      return;
    }

    setMessage(`Album "${json.album.title}" created.`);
    setTitle("");
    setDescription("");
    setDisplayOrder("0");
    setFiles(null);
    await loadAlbums();
  }

  async function handleTogglePublish(album: AdminAlbum) {
    const res = await fetch(
      `/api/admin/events/${eventId}/albums/${album.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_published: !album.is_published }),
      }
    );
    if (res.ok) await loadAlbums();
  }

  async function handleRemoveAlbumPhoto(album: AdminAlbum, url: string) {
    if (!window.confirm("Remove this photo from the album and Google Drive?")) {
      return;
    }
    const res = await fetch(
      `/api/admin/events/${eventId}/albums/${album.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remove_photo_url: url }),
      }
    );
    if (res.ok) await loadAlbums();
  }

  async function handleSoftDelete(album: AdminAlbum) {
    if (!window.confirm(`Delete album "${album.title}"?`)) {
      return;
    }

    const res = await fetch(
      `/api/admin/events/${eventId}/albums/${album.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          soft_delete: true,
          deletion_reason: "Deleted by administrator",
        }),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to delete album.");
      return;
    }
    setMessage(`Album "${album.title}" deleted.`);
    await loadAlbums();
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5]">
      <AdminTopBar title="Event Albums" />
      <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              {event ? `Albums — ${event.title}` : "Event Albums"}
            </h1>
            <p className="text-sm text-stone-600">
              Create named photo albums (e.g., Puja, Cultural Program, Seva) for
              this event.
            </p>
          </div>
          <Link
            href="/admin/events"
            className="text-sm font-semibold text-[#8B0000] hover:underline"
          >
            &larr; Back to Events
          </Link>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        )}

        {role &&
          (role === "super_admin" ||
            role === "administrator" ||
            role === "campaign_manager") && (
        <form
          onSubmit={handleCreateAlbum}
          className="rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-lg font-bold text-stone-900">Create New Album</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Album Title *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Evening Aarti & Bhajan"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Album Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional note about this album..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Album Photos (JPEG, PNG, WebP — max 5 MB each)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                <span>
                  {files && files.length > 0 ? "Change Photos" : "Upload Photos"}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setFiles(e.target.files)}
                  className="sr-only"
                />
              </label>
              <span className="text-xs text-stone-600">
                {files && files.length > 0
                  ? `${files.length} photo(s) selected`
                  : "No photos selected"}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
          >
            {submitting ? "Uploading..." : "Create Album"}
          </button>
        </form>
        )}

        <section className="rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-stone-900">Existing Albums</h2>
          {loading ? (
            <p className="text-sm text-stone-500">Loading albums...</p>
          ) : albums.length === 0 ? (
            <p className="text-sm text-stone-500">No albums created yet.</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {albums.map((a) => (
                <div key={a.id} className="py-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-stone-900">{a.title}</p>
                      <p className="text-xs text-stone-500">
                        {a.photo_urls.length} photo(s) &middot; Order{" "}
                        {a.display_order} &middot;{" "}
                        {a.is_published ? "Published" : "Hidden"}
                      </p>
                    </div>
                    {role === "super_admin" ||
                    role === "administrator" ||
                    role === "campaign_manager" ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleTogglePublish(a)}
                          className="rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                        >
                          {a.is_published ? "Unpublish" : "Publish"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(a)}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                        Read-only
                      </span>
                    )}
                  </div>
                  {a.photo_urls.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {a.photo_urls.map((url, idx) => (
                        <div
                          key={`${a.id}-p-${idx}`}
                          className="relative rounded-md overflow-hidden border border-stone-200 aspect-square"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={`${a.title} photo ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {(role === "super_admin" ||
                            role === "administrator" ||
                            role === "campaign_manager") && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveAlbumPhoto(a, url)}
                              className="absolute top-1 right-1 rounded bg-red-700 px-1 py-0.5 text-[10px] font-semibold text-white"
                            >
                              X
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
