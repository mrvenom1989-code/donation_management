"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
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
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>(
    []
  );
  const [submitting, setSubmitting] = useState(false);

  const loadDonors = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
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
  }, [search, includeDeleted]);

  useEffect(() => {
    void loadDonors();
  }, [loadDonors]);

  async function submitDonor(confirmDuplicate: boolean) {
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const res = await fetch("/api/admin/donors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName,
        mobile_number: mobileNumber,
        email,
        postal_address: postalAddress || null,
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
    setFullName("");
    setMobileNumber("");
    setEmail("");
    setPostalAddress("");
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

  const canSoftDeleteOrRestore =
    role === "super_admin" || role === "administrator";

  return (
    <div className="min-h-screen bg-[#FFFBF5]">
      <AdminTopBar title="Donor Management" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-8">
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

        {/* Create Offline Donor Profile */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitDonor(false);
          }}
          className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4"
        >
          <h1 className="text-lg font-bold text-stone-900">
            Create Donor Profile
          </h1>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Full Name *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Donor full name"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Mobile Number *
              </label>
              <input
                required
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="donor@example.com"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Postal Address *
              </label>
              <input
                required
                value={postalAddress}
                onChange={(e) => setPostalAddress(e.target.value)}
                placeholder="Street, City, Province, Postal Code"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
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

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Create Donor"}
          </button>
        </form>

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
              {(canSoftDeleteOrRestore || role === "auditor") && (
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
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {canSoftDeleteOrRestore && !d.is_deleted && (
                          <button
                            type="button"
                            onClick={() => void handleSoftDelete(d)}
                            className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            Deactivate
                          </button>
                        )}
                        {canSoftDeleteOrRestore && d.is_deleted && (
                          <button
                            type="button"
                            onClick={() => void handleRestore(d)}
                            className="rounded border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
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
    </div>
  );
}
