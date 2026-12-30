"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";

interface SafeDonorProfile {
  id: string;
  donor_code: string;
  first_name: string;
  last_name: string;
  full_name: string;
  mobile_number: string;
  email: string;
  address_line1: string;
  address_line2: string;
  city: string;
  province: string;
  postal_code: string;
  postal_address: string | null;
  is_email_verified: boolean;
  needs_profile_completion?: boolean;
}

interface FamilyProfileOption {
  id: string;
  donor_code: string;
  full_name: string;
}

interface ActiveCampaignOption {
  id: string;
  name: string;
  slug: string;
}

interface DonorRequestRow {
  id: string;
  requested_amount: string;
  is_anonymous_requested: boolean;
  status: string;
  notes: string | null;
  created_at: string;
  campaigns?: { name: string } | null;
}

interface DonorDonationRow {
  id: string;
  amount: string;
  donation_date: string;
  payment_method: string;
  payment_status: string;
  is_anonymous: boolean;
  campaigns?: { name: string } | null;
  receipts?: Array<{
    id: string;
    receipt_number: number;
    status: "issued" | "cancelled";
    issue_date: string;
  }>;
}

export function DonorPortalClient() {
  const searchParams = useSearchParams();
  const initialCampaignSlug = searchParams.get("campaign") ?? "";

  const [donor, setDonor] = useState<SafeDonorProfile | null>(null);
  const [familyProfiles, setFamilyProfiles] = useState<FamilyProfileOption[]>([]);
  const [switchingProfile, setSwitchingProfile] = useState(false);
  const [requests, setRequests] = useState<DonorRequestRow[]>([]);
  const [donations, setDonations] = useState<DonorDonationRow[]>([]);
  const [campaigns, setCampaigns] = useState<ActiveCampaignOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Donate Now Request state
  const [amount, setAmount] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [isAnon, setIsAnon] = useState(false);
  const [notes, setNotes] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);

  // Structured Profile fields (used in both Complete Profile Modal & My Profile section)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("Alberta");
  const [postalCode, setPostalCode] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/donor/me");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setDonor(null);
      setError(json.error || "Unable to load your donor portal.");
      setLoading(false);
      return;
    }

    const d = json.donor as SafeDonorProfile;
    const campList = (json.campaigns ?? []) as ActiveCampaignOption[];
    setDonor(d);
    setFamilyProfiles(json.familyProfiles ?? []);
    setRequests(json.requests ?? []);
    setDonations(json.donations ?? []);
    setCampaigns(campList);

    setFirstName(d.first_name ?? "");
    setLastName(d.last_name ?? "");
    setMobileNumber(d.mobile_number ?? "");
    setAddressLine1(d.address_line1 ?? "");
    setAddressLine2(d.address_line2 ?? "");
    setCity(d.city ?? "");
    setProvince(d.province || "Alberta");
    setPostalCode(d.postal_code ?? "");
    setShowCompleteModal(Boolean(d.needs_profile_completion));

    if (initialCampaignSlug) {
      const match = campList.find((c) => c.slug === initialCampaignSlug);
      if (match) setCampaignId(match.id);
    }

    setLoading(false);
  }, [initialCampaignSlug]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  async function handleSwitchProfile(nextDonorId: string) {
    if (!nextDonorId || nextDonorId === donor?.id) return;
    setSwitchingProfile(true);
    setError(null);
    setMessage(null);
    const res = await fetch("/api/donor/auth/switch-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ donorId: nextDonorId }),
    });
    const json = await res.json().catch(() => ({}));
    setSwitchingProfile(false);
    if (!res.ok) {
      setError(json.error || "Failed to switch profile.");
      return;
    }
    setMessage(`Switched to ${json.activeProfile?.full_name ?? "selected profile"}.`);
    await loadPortal();
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (donor?.needs_profile_completion) {
      setShowCompleteModal(true);
      return;
    }
    setSubmittingReq(true);
    setError(null);
    setMessage(null);

    const res = await fetch("/api/donor/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requested_amount: amount,
        campaign_id:
          campaignId && campaignId !== "general" ? campaignId : null,
        is_anonymous_requested: isAnon,
        notes: notes || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmittingReq(false);

    if (!res.ok) {
      setError(json.error || "Failed to submit donation request.");
      return;
    }

    setMessage(
      "Donation request submitted. Our committee will contact you to arrange payment."
    );
    setAmount("");
    setCampaignId("");
    setNotes("");
    setIsAnon(false);
    await loadPortal();
  }

  async function saveProfileRequest(fromModal: boolean) {
    setSavingProfile(true);
    setError(null);
    setModalError(null);
    setMessage(null);

    const res = await fetch("/api/donor/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        mobile_number: mobileNumber,
        address_line1: addressLine1,
        address_line2: addressLine2 || null,
        city,
        province,
        postal_code: postalCode,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSavingProfile(false);

    if (!res.ok) {
      if (fromModal) {
        setModalError(json.error || "Failed to save profile.");
      } else {
        setError(json.error || "Failed to update profile.");
      }
      return;
    }
    setShowCompleteModal(false);
    setMessage("Your profile details have been updated.");
    await loadPortal();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    await saveProfileRequest(false);
  }

  async function handleCompleteModalSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveProfileRequest(true);
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-amber-200/80 bg-white p-8 text-sm text-stone-500">
        Loading your Donor Portal...
      </div>
    );
  }

  if (!donor) {
    return (
      <div className="rounded-2xl border border-amber-200/80 bg-white p-6 sm:p-8 shadow-sm space-y-4">
        <h1 className="text-xl font-bold text-stone-900">
          Donor Portal Access Required
        </h1>
        <p className="text-sm text-stone-600">
          {error ||
            "This page is for registered donor accounts. If you are currently signed in with a staff account, please sign out or switch to the Management Portal."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/admin"
            className="rounded-lg bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C2410C]"
          >
            Go to Management Portal
          </Link>
          <Link
            href="/login?mode=donor&redirectTo=/donor"
            className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            Donor Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">
            Welcome, {donor.full_name}
          </h1>
          <p className="text-xs text-stone-500">
            Donor ID:{" "}
            <span className="font-mono font-semibold text-[#8B0000]">
              {donor.donor_code}
            </span>{" "}
            &middot; {donor.email}
          </p>
        </div>

        {familyProfiles.length > 1 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="family-profile-switcher"
              className="text-xs font-semibold text-stone-600"
            >
              Profile:
            </label>
            <select
              id="family-profile-switcher"
              value={donor.id}
              disabled={switchingProfile}
              onChange={(e) => void handleSwitchProfile(e.target.value)}
              className="rounded-lg border border-amber-300 bg-amber-50/60 px-3 py-1.5 text-xs font-semibold text-[#8B0000]"
            >
              {familyProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.donor_code})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {donor.needs_profile_completion && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-amber-950 font-medium">
            Please complete your mailing address for official donation receipts
            before submitting a donation request.
          </p>
          <button
            type="button"
            onClick={() => setShowCompleteModal(true)}
            className="rounded-lg bg-[#EA580C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C]"
          >
            Complete Profile
          </button>
        </div>
      )}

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

      {/* Donate Now Form */}
      <form
        onSubmit={handleSubmitRequest}
        className="rounded-2xl border border-amber-200/80 border-t-2 border-t-[#EA580C] bg-white p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            Donate Now (Submit Donation Request)
          </h2>
          <p className="text-xs text-stone-500">
            Submitting a request notifies our committee to coordinate payment.
            Requests do not count as collected funds until payment is received
            and verified.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="donor-req-amount"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Amount ($) *
            </label>
            <input
              id="donor-req-amount"
              required
              type="number"
              step="0.01"
              min="1"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="101.00"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-req-campaign"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Campaign / Purpose *
            </label>
            <select
              id="donor-req-campaign"
              required
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="" disabled>
                -- Select Campaign / Purpose --
              </option>
              <option value="general">General Donation</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="donor-req-notes"
            className="block text-xs font-semibold text-stone-700 mb-1"
          >
            Notes / Preferred Contact Time (Optional)
          </label>
          <textarea
            id="donor-req-notes"
            maxLength={1000}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Would like to send via e-Transfer..."
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <label
          htmlFor="donor-req-anon"
          className="inline-flex items-center gap-2 text-xs font-medium text-stone-700"
        >
          <input
            id="donor-req-anon"
            type="checkbox"
            checked={isAnon}
            onChange={(e) => setIsAnon(e.target.checked)}
          />
          Keep my name anonymous on public pages and leaderboard
        </label>

        <div>
          <button
            type="submit"
            disabled={submittingReq}
            className="w-full sm:w-auto rounded-lg bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
          >
            {submittingReq
              ? "Submitting..."
              : donor.needs_profile_completion
              ? "Complete Profile to Donate"
              : "Submit Donation Request"}
          </button>
        </div>
      </form>

      {/* Own Donation History & Receipts */}
      <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-stone-900">
          My Donation History &amp; Receipts
        </h2>
        {donations.length === 0 ? (
          <p className="text-sm text-stone-500">
            No recorded donations linked to your profile yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase text-stone-600">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Campaign</th>
                  <th className="px-3 py-2.5">Method</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {donations.map((dn) => {
                  const issuedReceipt = dn.receipts?.find(
                    (r) => r.status === "issued"
                  );
                  return (
                    <tr key={dn.id}>
                      <td className="px-3 py-2.5 whitespace-nowrap text-xs text-stone-600">
                        {dn.donation_date}
                      </td>
                      <td className="px-3 py-2.5">
                        {dn.campaigns?.name ?? "General Donation"}
                        {dn.is_anonymous && (
                          <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">
                            Anonymous Publicly
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs uppercase text-stone-600">
                        {dn.payment_method.replace("_", " ")}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        {formatCadFromCents(
                          parseAmountToCents(String(dn.amount))
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                            dn.payment_status === "verified"
                              ? "bg-emerald-50 text-emerald-800"
                              : dn.payment_status === "pending"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-red-50 text-red-800"
                          }`}
                        >
                          {dn.payment_status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {issuedReceipt && dn.payment_status !== "reversed" ? (
                          <a
                            href={`/api/donor/receipts/${issuedReceipt.id}/pdf`}
                            className="inline-block rounded bg-[#8B0000] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#6B0000]"
                          >
                            Receipt #{issuedReceipt.receipt_number}
                          </a>
                        ) : (
                          <span className="text-xs text-stone-400">
                            {issuedReceipt ? "Voided" : "Not issued"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Own Donation Requests */}
      {requests.length > 0 && (
        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-stone-900">
            My Donation Requests
          </h2>
          <div className="divide-y divide-stone-100 text-sm">
            {requests.map((r) => (
              <div
                key={r.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="font-semibold text-stone-900">
                    {formatCadFromCents(
                      parseAmountToCents(String(r.requested_amount))
                    )}{" "}
                    &mdash; {r.campaigns?.name ?? "General Donation"}
                  </p>
                  {r.notes && (
                    <p className="text-xs text-stone-500">{r.notes}</p>
                  )}
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-amber-900">
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Personal Profile Editor */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-bold text-stone-900">My Profile</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="donor-profile-first"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              First Name *
            </label>
            <input
              id="donor-profile-first"
              required
              maxLength={80}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-profile-last"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Last Name *
            </label>
            <input
              id="donor-profile-last"
              required
              maxLength={80}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-profile-mobile"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Mobile Number *
            </label>
            <input
              id="donor-profile-mobile"
              type="tel"
              required
              maxLength={25}
              pattern="[0-9+\-\s\(\)\.]{7,25}"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="donor-profile-addr1"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Address Line 1 *
            </label>
            <input
              id="donor-profile-addr1"
              required
              maxLength={160}
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder="Street number and name"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-profile-addr2"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Address Line 2 (Optional)
            </label>
            <input
              id="donor-profile-addr2"
              maxLength={160}
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
              placeholder="Apt, Suite, Unit"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-profile-city"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              City *
            </label>
            <input
              id="donor-profile-city"
              required
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Lethbridge"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-profile-province"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Province *
            </label>
            <input
              id="donor-profile-province"
              required
              maxLength={100}
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              placeholder="Alberta"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="donor-profile-postal"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Postal Code *
            </label>
            <input
              id="donor-profile-postal"
              required
              maxLength={20}
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="T1K 8G2"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="w-full sm:w-auto rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
        >
          {savingProfile ? "Saving..." : "Save Profile"}
        </button>
      </form>

      {/* Complete Your Profile Modal (shown right after OTP registration when address is missing) */}
      {showCompleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-profile-title"
        >
          <form
            onSubmit={handleCompleteModalSubmit}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="complete-profile-title"
                  className="text-lg font-bold text-stone-900"
                >
                  Complete Your Donor Profile
                </h2>
                <p className="mt-1 text-xs text-stone-500">
                  Your email is verified. Please confirm your name, mobile
                  number, and mailing address for official donation receipts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCompleteModal(false)}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800"
              >
                Later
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
                <label
                  htmlFor="cp-first"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  First Name *
                </label>
                <input
                  id="cp-first"
                  required
                  maxLength={80}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="cp-last"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Last Name *
                </label>
                <input
                  id="cp-last"
                  required
                  maxLength={80}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="cp-mobile"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Mobile Number *
                </label>
                <input
                  id="cp-mobile"
                  type="tel"
                  required
                  maxLength={25}
                  pattern="[0-9+\-\s\(\)\.]{7,25}"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="cp-addr1"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Address Line 1 *
                </label>
                <input
                  id="cp-addr1"
                  required
                  maxLength={160}
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Street number and name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="cp-addr2"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Address Line 2 (Optional)
                </label>
                <input
                  id="cp-addr2"
                  maxLength={160}
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Apt, Suite, Unit"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="cp-city"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  City *
                </label>
                <input
                  id="cp-city"
                  required
                  maxLength={100}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lethbridge"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cp-province"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Province *
                  </label>
                  <input
                    id="cp-province"
                    required
                    maxLength={100}
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    placeholder="Alberta"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cp-postal"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Postal Code *
                  </label>
                  <input
                    id="cp-postal"
                    required
                    maxLength={20}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="T1K 8G2"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setShowCompleteModal(false)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Later
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save & Continue"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
