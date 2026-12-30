"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import type { AppRole } from "@/types/domain";

interface AdminEvent {
  id: string;
  title: string;
  slug: string;
  event_date: string;
  location: string | null;
  summary: string | null;
  description: string;
  photo_urls: string[];
  is_published: boolean;
}

function toSlug(value: string): string {
  const base = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || (value.trim() ? `event-${Date.now().toString(36)}` : "");
}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [role, setRole] = useState<AppRole | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [eventDate, setEventDate] = useState("");
  const [location, setLocation] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<AdminEvent | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editMoreFiles, setEditMoreFiles] = useState<FileList | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/admin/events");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load events.");
      setLoading(false);
      return;
    }
    setEvents(json.events ?? []);
    setRole(json.role ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!createModalOpen && !editing) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCreateModalOpen(false);
        setEditing(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createModalOpen, editing]);

  function openEditModal(ev: AdminEvent) {
    setEditing(ev);
    setEditTitle(ev.title);
    setEditDate(ev.event_date);
    setEditLocation(ev.location ?? "");
    setEditSummary(ev.summary ?? "");
    setEditDescription(ev.description);
    setEditMoreFiles(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const formData = new FormData();
    formData.set("title", title);
    formData.set("slug", slug || toSlug(title));
    formData.set("event_date", eventDate);
    formData.set("location", location);
    formData.set("summary", summary);
    formData.set("description", description);
    formData.set("is_published", "true");
    if (files) {
      for (const f of Array.from(files)) {
        formData.append("photos", f);
      }
    }

    const res = await fetch("/api/admin/events", {
      method: "POST",
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      setError(json.error || "Failed to publish event.");
      return;
    }

    setMessage(`Event "${json.event.title}" published (photos stored securely).`);
    setTitle("");
    setSlug("");
    setSlugEdited(false);
    setEventDate("");
    setLocation("");
    setSummary("");
    setDescription("");
    setFiles(null);
    setCreateModalOpen(false);
    await loadEvents();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setError(null);
    setMessage(null);

    const res = await fetch(`/api/admin/events/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: editTitle,
        event_date: editDate,
        location: editLocation || null,
        summary: editSummary || null,
        description: editDescription,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSavingEdit(false);
      setError(json.error || "Failed to update event.");
      return;
    }

    if (editMoreFiles && editMoreFiles.length > 0) {
      const fd = new FormData();
      for (const f of Array.from(editMoreFiles)) {
        fd.append("photos", f);
      }
      await fetch(`/api/admin/events/${editing.id}`, {
        method: "PATCH",
        body: fd,
      });
    }

    setSavingEdit(false);
    setMessage(`Event "${editTitle}" updated.`);
    setEditing(null);
    await loadEvents();
  }

  async function handleRemovePhoto(ev: AdminEvent, url: string) {
    if (!window.confirm("Remove this photo from the event?")) {
      return;
    }
    const res = await fetch(`/api/admin/events/${ev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ remove_photo_url: url }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.event) {
      setEditing(json.event);
      await loadEvents();
    }
  }

  async function handleTogglePublish(ev: AdminEvent) {
    const res = await fetch(`/api/admin/events/${ev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_published: !ev.is_published }),
    });
    if (res.ok) await loadEvents();
  }

  async function handleDeleteEvent(ev: AdminEvent) {
    if (!window.confirm(`Delete event "${ev.title}" from the gallery?`)) {
      return;
    }

    const res = await fetch(`/api/admin/events/${ev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        soft_delete: true,
        deletion_reason: "Deleted by administrator",
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to delete event.");
      return;
    }
    setMessage(`Event "${ev.title}" deleted.`);
    await loadEvents();
  }

  const canManageEvents =
    role === "super_admin" ||
    role === "administrator" ||
    role === "campaign_manager";

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Past Community Events" />
      <main className="mx-auto max-w-5xl p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              Past Community Events
            </h1>
            <p className="text-sm text-stone-600">
              {canManageEvents
                ? "Upload photos (stored in Supabase Storage), edit details, organize albums, or remove events/photos."
                : "Read-only view of past community events."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {canManageEvents && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setCreateModalOpen(true);
                }}
                className="rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] shadow-sm"
              >
                + Publish Event
              </button>
            )}
            <Link
              href="/admin"
              className="text-sm font-semibold text-[#8B0000] hover:underline"
            >
              &larr; Back to Management
            </Link>
          </div>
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

        {createModalOpen && canManageEvents && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setCreateModalOpen(false)}
          >
            <form
              onSubmit={handleCreate}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[calc(100vw-2rem)] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-stone-900">
                  Publish Community Event
                </h2>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-800"
                >
                  Close
                </button>
              </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Event Title *
              </label>
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => {
                  const next = e.target.value;
                  setTitle(next);
                  if (!slugEdited) setSlug(toSlug(next));
                }}
                placeholder="e.g., Diwali Community Celebration 2026"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                URL Slug *
              </label>
              <input
                required
                maxLength={140}
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(toSlug(e.target.value));
                }}
                placeholder="diwali-celebration-2026"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Event Date *
              </label>
              <input
                required
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Location
              </label>
              <input
                maxLength={200}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="1500 Sixmileway South, Lethbridge"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Short Summary
            </label>
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="One-line highlight shown on the event card..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Full Description *
            </label>
            <textarea
              required
              maxLength={4000}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share the story, highlights, and gratitude for volunteers..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Event Photos (JPEG, PNG, WebP — Supabase Storage)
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

          <div className="pt-2 flex justify-end gap-3 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
            >
              {submitting ? "Uploading..." : "Publish Event"}
            </button>
          </div>
            </form>
          </div>
        )}

        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-stone-900">Published Events</h2>
          {loading ? (
            <p className="text-sm text-stone-500">Loading events...</p>
          ) : events.length === 0 ? (
            <p className="text-sm text-stone-500">No events uploaded yet.</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-stone-900">{ev.title}</p>
                    <p className="text-xs text-stone-500">
                      {ev.event_date} &middot; {ev.photo_urls.length} photo(s)
                      &middot; {ev.is_published ? "Published" : "Hidden"}
                    </p>
                  </div>
                  {canManageEvents ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-semibold text-[#8B0000] hover:bg-amber-50"
                      >
                        Edit
                      </button>
                      <Link
                        href={`/admin/events/${ev.id}`}
                        className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-[#8B0000] hover:bg-amber-100"
                      >
                        Albums &rarr;
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish(ev)}
                        className="rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        {ev.is_published ? "Unpublish" : "Publish"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(ev)}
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
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Edit Event & Photos Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Edit Event</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800"
              >
                Close
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Event Title *
                </label>
                <input
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Event Date *
                </label>
                <input
                  required
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Location
                </label>
                <input
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Short Summary
                </label>
                <input
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Full Description *
              </label>
              <textarea
                required
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {editing.photo_urls.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-700">
                  Existing Photos ({editing.photo_urls.length})
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {editing.photo_urls.map((url, idx) => (
                    <div
                      key={`${editing.id}-p-${idx}`}
                      className="relative group rounded-lg overflow-hidden border border-stone-200 aspect-square"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Event photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRemovePhoto(editing, url)}
                        className="absolute top-1 right-1 rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Add More Photos
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                  <span>
                    {editMoreFiles && editMoreFiles.length > 0
                      ? "Change Photos"
                      : "Upload More Photos"}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setEditMoreFiles(e.target.files)}
                    className="sr-only"
                  />
                </label>
                <span className="text-xs text-stone-600">
                  {editMoreFiles && editMoreFiles.length > 0
                    ? `${editMoreFiles.length} photo(s) selected`
                    : "No new photos selected"}
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
