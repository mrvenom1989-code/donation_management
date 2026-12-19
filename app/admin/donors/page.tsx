"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { splitFullNameFallback } from "@/lib/utilities/donor-fields";
import type { AppRole, Donor } from "@/types/domain";

interface DuplicateMatch {
  id: string;
  donor_code: string;
  full_name: string;
  email: string;
  mobile_number: string;
}

export default function AdminDonorsPage() {
  const [donors, setDonors] = useState<Donor[]>([]);
  const [role, setRole] = useState<AppRole | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("Alberta");
  const [postalCode, setPostalCode] = useState("");
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>(
    []
  );
  const [submitting, setSubmitting] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Edit donor modal state
  const [editingDonor, setEditingDonor] = useState<Donor | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editMobile, setEditMobile] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editLine1, setEditLine1] = useState("");
  const [editLine2, setEditLine2] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editProvince, setEditProvince] = useState("Alberta");
  const [editPostalCode, setEditPostalCode] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadDonors = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("q", debouncedSearch);
    if (includeDeleted) params.set("includeDeleted", "true");

    const res = await fetch(`/api/admin/donors?${params.toString()}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load donors.");
      setLoading(false);
      return;
    }
    setDonors(json.donors ?? []);
    setRole(json.role ?? null);
    setLoading(false);
  }, [debouncedSearch, includeDeleted]);

  useEffect(() => {
    void loadDonors();
  }, [loadDonors]);

  useEffect(() => {
    if (!createModalOpen && !editingDonor) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCreateModalOpen(false);
        setEditingDonor(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createModalOpen, editingDonor]);

  async function submitDonor(confirmDuplicate: boolean) {
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const res = await fetch("/api/admin/donors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        mobile_number: mobileNumber,
        email,
        address_line1: addressLine1,
        address_line2: addressLine2 || null,
        city,
        province,
        postal_code: postalCode,
        confirm_duplicate: confirmDuplicate,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (res.status === 409 && json.duplicateWarning) {
      setDuplicateMatches(json.matches ?? []);
      return;
    }

    if (!res.ok) {
      setError(json.error || "Failed to create donor.");
      return;
    }

    setDuplicateMatches([]);
    setMessage(
      `Donor "${json.donor.full_name}" created (${json.donor.donor_code}).`
    );
    setFirstName("");
    setLastName("");
    setMobileNumber("");
    setEmail("");
    setAddressLine1("");
    setAddressLine2("");
    setCity("");
    setProvince("Alberta");
    setPostalCode("");
    setCreateModalOpen(false);
    await loadDonors();
  }

  async function handleSoftDelete(donor: Donor) {
    const reason = window.prompt(
      `Enter a mandatory reason to deactivate/soft-delete "${donor.full_name}" (${donor.donor_code}):`
    );
    if (!reason || !reason.trim()) return;

    const res = await fetch(`/api/admin/donors/${donor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ soft_delete: true, reason }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to deactivate donor.");
      return;
    }
    setMessage(`Donor ${donor.donor_code} deactivated (soft-deleted).`);
    await loadDonors();
  }

  async function handleRestore(donor: Donor) {
    const res = await fetch(`/api/admin/donors/${donor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restore: true, reason: "Restored by admin" }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to restore donor.");
      return;
    }
    setMessage(`Donor ${donor.donor_code} restored.`);
    await loadDonors();
  }

  function openEditDonor(donor: Donor) {
    const fallback = splitFullNameFallback(donor.full_name);
    setEditingDonor(donor);
    setEditFirstName(donor.first_name || fallback.firstName);
    setEditLastName(donor.last_name || fallback.lastName);
    setEditMobile(donor.mobile_number);
    setEditEmail(donor.email);
    setEditLine1(donor.address_line1 || donor.postal_address || "");
    setEditLine2(donor.address_line2 || "");
    setEditCity(donor.city || "");
    setEditProvince(donor.province || "Alberta");
    setEditPostalCode(donor.postal_code || "");
    setModalError(null);
  }

  async function handleSaveDonorEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDonor) return;
    setSavingEdit(true);
    setModalError(null);
    setMessage(null);

    const res = await fetch(`/api/admin/donors/${editingDonor.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: editFirstName,
        last_name: editLastName,
        mobile_number: editMobile,
        email: editEmail,
        address_line1: editLine1,
        address_line2: editLine2 || null,
        city: editCity,
        province: editProvince,
        postal_code: editPostalCode,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSavingEdit(false);
    if (!res.ok) {
      setModalError(json.error || "Failed to update donor.");
      return;
    }
    setMessage(`Donor "${json.donor.full_name}" (${json.donor.donor_code}) updated.`);
    setEditingDonor(null);
    await loadDonors();
  }

  const canSoftDeleteOrRestore =
    role === "super_admin" || role === "administrator";
  const canCreateOrEdit =
    canSoftDeleteOrRestore || role === "donation_manager";

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Donor Management" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              Donor Management
            </h1>
            <p className="text-sm text-stone-600">
              {canCreateOrEdit
                ? "Create, search, and manage donor profiles."
                : "Read-only directory of donor profiles."}
            </p>
          </div>
          {canCreateOrEdit && (
            <button
              type="button"
              onClick={() => {
                setDuplicateMatches([]);
                setError(null);
                setCreateModalOpen(true);
              }}
              className="rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] shadow-sm"
            >
              + Create Donor
            </button>
          )}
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

        {/* Create Offline Donor Profile Modal */}
        {createModalOpen && canCreateOrEdit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setCreateModalOpen(false)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitDonor(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[calc(100vw-2rem)] sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-stone-900">
                  Create Donor Profile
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
                First Name *
              </label>
              <input
                required
                minLength={1}
                maxLength={80}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="First name"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Last Name *
              </label>
              <input
                required
                minLength={1}
                maxLength={80}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Last name"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                minLength={7}
                maxLength={30}
                pattern="^[+]?[0-9\s\-\(\).]{7,30}$"
                title="Enter a valid phone number (digits, spaces, +, -, parentheses)"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="+1 403-555-0199"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                maxLength={200}
                pattern="^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
                title="Enter a valid email address with a domain (e.g. name@example.com)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="donor@example.com"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Address Line 1 *
              </label>
              <input
                required
                minLength={2}
                maxLength={200}
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder="Street address"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Address Line 2 (Optional)
              </label>
              <input
                maxLength={200}
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
                placeholder="Apt, Suite, Unit"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  City *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lethbridge"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Province *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  placeholder="Alberta"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Postal Code *
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={20}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="T1K 8G2"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
                />
              </div>
            </div>
          </div>

          {duplicateMatches.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-xs text-amber-900">
              <p className="font-bold">
                Possible duplicate donor profile(s) detected:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                {duplicateMatches.map((m) => (
                  <li key={m.id}>
                    {m.donor_code} &mdash; {m.full_name} ({m.email},{" "}
                    {m.mobile_number})
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void submitDonor(true)}
                  className="rounded-md bg-[#8B0000] px-3 py-1.5 font-semibold text-white hover:bg-[#6B0000]"
                >
                  Create Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateMatches([])}
                  className="rounded-md border border-amber-400 px-3 py-1.5 font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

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
              {submitting ? "Saving..." : "Create Donor"}
            </button>
          </div>
            </form>
          </div>
        )}

        {/* Search & Donor Directory */}
        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-stone-900">
              Donor Directory
            </h2>
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, mobile, email, or DNR-..."
                className="w-full sm:w-72 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
              {(canSoftDeleteOrRestore ||
                role === "auditor" ||
                role === "campaign_manager") && (
                <label className="flex items-center gap-1.5 text-xs text-stone-600">
                  <input
                    type="checkbox"
                    checked={includeDeleted}
                    onChange={(e) => setIncludeDeleted(e.target.checked)}
                  />
                  Show archived
                </label>
              )}
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-stone-500">Loading donors...</p>
          ) : donors.length === 0 ? (
            <p className="text-sm text-stone-500">No donors found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-stone-200 text-sm">
                <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase text-stone-600">
                  <tr>
                    <th className="px-3 py-2.5">Donor ID</th>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">Mobile</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {donors.map((d) => (
                    <tr
                      key={d.id}
                      className={d.is_deleted ? "bg-red-50/40 text-stone-500" : ""}
                    >
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#8B0000] whitespace-nowrap">
                        {d.donor_code}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-stone-900">
                        {d.full_name}
                        {d.is_deleted && (
                          <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-800">
                            Archived
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {d.mobile_number}
                      </td>
                      <td className="px-3 py-2.5">{d.email}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1.5">
                        {role !== "auditor" &&
                          role !== "campaign_manager" &&
                          !d.is_deleted && (
                          <button
                            type="button"
                            onClick={() => openEditDonor(d)}
                            className="rounded border border-amber-300 px-2.5 py-1.5 text-xs font-medium text-[#8B0000] hover:bg-amber-50"
                          >
                            Edit
                          </button>
                        )}
                        {canSoftDeleteOrRestore && !d.is_deleted && (
                          <button
                            type="button"
                            onClick={() => void handleSoftDelete(d)}
                            className="rounded border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Deactivate
                          </button>
                        )}
                        {canSoftDeleteOrRestore && d.is_deleted && (
                          <button
                            type="button"
                            onClick={() => void handleRestore(d)}
                            className="rounded border border-emerald-200 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                          >
                            Restore
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Edit Donor Modal */}
      {editingDonor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingDonor(null)}
        >
          <form
            onSubmit={handleSaveDonorEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[calc(100vw-2rem)] sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-stone-900">
                Edit Donor {editingDonor.donor_code}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDonor(null)}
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

            <div className="grid gap-3 sm:grid-cols-2 min-w-0">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  First Name *
                </label>
                <input
                  required
                  minLength={1}
                  maxLength={80}
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Last Name *
                </label>
                <input
                  required
                  minLength={1}
                  maxLength={80}
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  minLength={7}
                  maxLength={30}
                  pattern="^[+]?[0-9\s\-\(\).]{7,30}$"
                  value={editMobile}
                  onChange={(e) => setEditMobile(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  maxLength={200}
                  pattern="^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Address Line 1 *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={200}
                  value={editLine1}
                  onChange={(e) => setEditLine1(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Address Line 2 (Optional)
                </label>
                <input
                  maxLength={200}
                  value={editLine2}
                  onChange={(e) => setEditLine2(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3 min-w-0">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    City *
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Province *
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    value={editProvince}
                    onChange={(e) => setEditProvince(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Postal Code *
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={20}
                    value={editPostalCode}
                    onChange={(e) => setEditPostalCode(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setEditingDonor(null)}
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
