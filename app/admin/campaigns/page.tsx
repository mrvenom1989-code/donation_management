"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";
import type { AppRole, Campaign, CampaignStatus } from "@/types/domain";

const STATUS_OPTIONS: CampaignStatus[] = [
  "draft",
  "active",
  "paused",
  "completed",
  "closed",
];

function toSlug(value: string): string {
  const ascii = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii || (value.trim() ? `campaign-${Date.now().toString(36)}` : "");
}

export default function AdminCampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [role, setRole] = useState<AppRole | null>(null);
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Create form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [targetAmount, setTargetAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<CampaignStatus>("active");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [editName, setEditName] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editStatus, setEditStatus] = useState<CampaignStatus>("active");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = includeDeleted ? "?includeDeleted=true" : "";
    const res = await fetch(`/api/admin/campaigns${qs}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load campaigns.");
      setLoading(false);
      return;
    }
    setCampaigns(json.campaigns ?? []);
    setRole(json.role ?? null);
    setLoading(false);
  }, [includeDeleted]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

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

  function openEditModal(c: Campaign) {
    setEditing(c);
    setModalError(null);
    setEditName(c.name);
    setEditSlug(c.slug);
    setEditTarget(String(c.target_amount));
    setEditStartDate(c.start_date ?? "");
    setEditEndDate(c.end_date ?? "");
    setEditStatus(c.status);
    setEditDescription(c.description ?? "");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (startDate && endDate && endDate < startDate) {
      setModalError("End date cannot be earlier than start date.");
      return;
    }
    setSubmitting(true);
    setModalError(null);
    setError(null);
    setMessage(null);

    const resolvedSlug =
      slug || toSlug(name) || `campaign-${Date.now().toString(36)}`;

    const res = await fetch("/api/admin/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        slug: resolvedSlug,
        target_amount: targetAmount,
        start_date: startDate || null,
        end_date: endDate || null,
        status,
        description: description || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      setModalError(json.error || "Failed to create campaign.");
      return;
    }

    setMessage(`Campaign "${json.campaign.name}" created.`);
    setName("");
    setSlug("");
    setSlugEdited(false);
    setTargetAmount("");
    setStartDate("");
    setEndDate("");
    setDescription("");
    setCreateModalOpen(false);
    await loadCampaigns();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (editStartDate && editEndDate && editEndDate < editStartDate) {
      setModalError("End date cannot be earlier than start date.");
      return;
    }
    setSavingEdit(true);
    setModalError(null);
    setMessage(null);

    const res = await fetch(`/api/admin/campaigns/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editName,
        slug: editSlug,
        target_amount: String(editTarget).trim(),
        start_date: editStartDate || null,
        end_date: editEndDate || null,
        status: editStatus,
        description: editDescription || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSavingEdit(false);

    if (!res.ok) {
      setModalError(json.error || "Failed to update campaign.");
      return;
    }

    setMessage(`Campaign "${json.campaign.name}" updated.`);
    setEditing(null);
    await loadCampaigns();
  }

  async function handleRestore(campaign: Campaign) {
    setError(null);
    const res = await fetch(`/api/admin/campaigns/${campaign.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restore: true, deletion_reason: "Restored by admin" }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to restore campaign.");
      return;
    }
    setMessage(`Campaign "${campaign.name}" restored.`);
    await loadCampaigns();
  }

  async function handleStatusChange(id: string, nextStatus: CampaignStatus) {
    setError(null);
    const res = await fetch(`/api/admin/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to update status.");
      return;
    }
    await loadCampaigns();
  }

  async function handleSoftDelete(campaign: Campaign) {
    const reason = window.prompt(
      `Enter a reason to archive/soft-delete "${campaign.name}":`
    );
    if (!reason || !reason.trim()) return;

    const res = await fetch(`/api/admin/campaigns/${campaign.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ soft_delete: true, deletion_reason: reason }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to archive campaign.");
      return;
    }
    setMessage(`Campaign "${campaign.name}" archived (soft-deleted).`);
    await loadCampaigns();
  }

  const canManageCampaigns =
    role === "super_admin" ||
    role === "administrator" ||
    role === "campaign_manager";

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Campaign Management" />

      <main className="mx-auto max-w-5xl p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              Campaign Management
            </h1>
            <p className="text-sm text-stone-600">
              {canManageCampaigns
                ? "Create, edit, and manage fundraising campaigns."
                : "Read-only view of fundraising campaigns."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {canManageCampaigns && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setModalError(null);
                  setSlugEdited(false);
                  setCreateModalOpen(true);
                }}
                className="rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] shadow-sm"
              >
                + New Campaign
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

        {createModalOpen && canManageCampaigns && (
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
                  Create New Campaign
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setCreateModalOpen(false);
                  }}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-800"
                >
                  Close
                </button>
              </div>
              {modalError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  {modalError}
                </div>
              )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Campaign Name *
              </label>
              <input
                required
                maxLength={150}
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setName(next);
                  if (!slugEdited) {
                    const generated = toSlug(next);
                    if (
                      generated.startsWith("campaign-") &&
                      slug.startsWith("campaign-")
                    ) {
                      return;
                    }
                    setSlug(generated);
                  }
                }}
                placeholder="e.g., Temple Expansion Fund"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                URL Slug *
              </label>
              <input
                required
                maxLength={120}
                value={slug}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val.trim()) {
                    setSlugEdited(false);
                    setSlug("");
                  } else {
                    setSlugEdited(true);
                    setSlug(toSlug(val));
                  }
                }}
                placeholder="temple-expansion-fund"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Target Amount ($) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="100000.00"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CampaignStatus)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the purpose and community impact of this campaign..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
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
              {submitting ? "Creating..." : "Create Campaign"}
            </button>
          </div>
            </form>
          </div>
        )}

        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-stone-900">
              Existing Campaigns
            </h2>
            <label className="flex items-center gap-1.5 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={includeDeleted}
                onChange={(e) => setIncludeDeleted(e.target.checked)}
              />
              Show archived
            </label>
          </div>
          {loading ? (
            <p className="text-sm text-stone-500">Loading campaigns...</p>
          ) : campaigns.length === 0 ? (
            <p className="text-sm text-stone-500">No campaigns found.</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-stone-900">
                      {c.name}
                      {c.is_deleted && (
                        <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-800">
                          Archived
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-stone-500">
                      Target: {formatCadFromCents(parseAmountToCents(String(c.target_amount)))} &middot; Slug: {c.slug}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!canManageCampaigns ? (
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium capitalize text-stone-600">
                        {c.is_deleted ? "archived" : c.status}
                      </span>
                    ) : !c.is_deleted ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-[#8B0000] hover:bg-amber-100"
                        >
                          Edit
                        </button>
                        <select
                          value={c.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              c.id,
                              e.target.value as CampaignStatus
                            )
                          }
                          aria-label={`Status for ${c.name}`}
                          className="rounded-md border border-stone-300 px-2.5 py-1.5 text-xs"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(c)}
                          className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Archive
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRestore(c)}
                        className="rounded-md border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Edit Campaign Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-campaign-title"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="edit-campaign-title"
                className="text-lg font-bold text-stone-900"
              >
                Edit Campaign
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800"
              >
                Close
              </button>
            </div>

            {modalError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {modalError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Campaign Name *
                </label>
                <input
                  required
                  maxLength={150}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  URL Slug *
                </label>
                <input
                  required
                  maxLength={120}
                  value={editSlug}
                  onChange={(e) => setEditSlug(toSlug(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Target Amount ($) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={editTarget}
                  onChange={(e) => setEditTarget(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as CampaignStatus)
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="pt-2 flex flex-wrap justify-end gap-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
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
