"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { DonorSearchPicker } from "@/components/admin/DonorSearchPicker";
import { formatDateTimeMountain } from "@/lib/utilities/datetime";
import {
  formatCadFromCents,
  parseAmountToCents,
} from "@/lib/utilities/money";
import type {
  AppRole,
  Campaign,
  PaymentMethod,
  PaymentStatus,
} from "@/types/domain";

interface ReceiptSummary {
  id: string;
  receipt_number: number;
  status: "issued" | "cancelled";
  issue_date: string;
  duplicate_copy_count: number;
  cancellation_reason: string | null;
}

interface DonationRow {
  id: string;
  donor_id: string;
  campaign_id: string | null;
  amount: string;
  advantage_amount?: string;
  donation_date: string;
  payment_method: PaymentMethod;
  transaction_reference: string | null;
  payment_status: PaymentStatus;
  is_anonymous: boolean;
  created_at: string;
  updated_at: string;
  donors?: { donor_code: string; full_name: string; email: string } | null;
  campaigns?: { name: string } | null;
  receipts?: ReceiptSummary[];
}

interface DonationRequestRow {
  id: string;
  donor_id: string;
  campaign_id: string | null;
  requested_amount: string | number;
  is_anonymous_requested: boolean;
  status: string;
  donors?: { donor_code: string; full_name: string; email: string } | null;
  campaigns?: { name: string } | null;
}

interface CancellationRequestRow {
  id: string;
  receipt_id: string;
  reason: string;
  request_donation_reversal: boolean;
  reversal_reason: string | null;
  status: "pending" | "approved" | "rejected";
  receipts?: { receipt_number: number; status: string } | null;
}

interface SummaryData {
  verifiedCount: number;
  verifiedTotalFormatted: string;
  pendingCount: number;
  pendingTotalPaise: number;
  failedCount: number;
  reversedCount: number;
}

const PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "E-Transfer / Bank Transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export default function AdminDonationsAndReceiptsPage() {
  const [donations, setDonations] = useState<DonationRow[]>([]);
  const [requests, setRequests] = useState<DonationRequestRow[]>([]);
  const [cancelRequests, setCancelRequests] = useState<
    CancellationRequestRow[]
  >([]);
  const [selectedDonorLabel, setSelectedDonorLabel] = useState("");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const loadedRef = useRef(false);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");
  const [showReversed, setShowReversed] = useState(false);

  // Create / View / Edit Donation Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "view" | "edit">("create");
  const [editingDonation, setEditingDonation] = useState<DonationRow | null>(
    null
  );
  const [donationAuditLogs, setDonationAuditLogs] = useState<
    Array<{
      id: string;
      action: string;
      actor_display: string;
      reason: string | null;
      created_at: string;
    }>
  >([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [donorId, setDonorId] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [amount, setAmount] = useState("");
  const [advantageAmount, setAdvantageAmount] = useState("0.00");
  const [donationDate, setDonationDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [modalPaymentStatus, setModalPaymentStatus] =
    useState<PaymentStatus>("verified");
  const [txRef, setTxRef] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [editReason, setEditReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Inline New Donor state inside modal
  const [creatingNewDonor, setCreatingNewDonor] = useState(false);
  const [newDonorFirstName, setNewDonorFirstName] = useState("");
  const [newDonorLastName, setNewDonorLastName] = useState("");
  const [newDonorMobile, setNewDonorMobile] = useState("");
  const [newDonorEmail, setNewDonorEmail] = useState("");
  const [newDonorLine1, setNewDonorLine1] = useState("");
  const [newDonorLine2, setNewDonorLine2] = useState("");
  const [newDonorCity, setNewDonorCity] = useState("");
  const [newDonorProvince, setNewDonorProvince] = useState("Alberta");
  const [newDonorPostalCode, setNewDonorPostalCode] = useState("");

  // Supporting attachments state (inside View / Edit modal)
  const [attachments, setAttachments] = useState<
    Array<{ id: string; file_name: string; created_at: string }>
  >([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);

  // Receipt cancellation modal state
  const [cancelTarget, setCancelTarget] = useState<ReceiptSummary | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [reverseChoice, setReverseChoice] = useState<"no" | "yes" | "">("");
  const [reversalReason, setReversalReason] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Dual Signatory settings state (Secretary & Treasurer)
  const [showSignatory, setShowSignatory] = useState(false);
  const [secName, setSecName] = useState("");
  const [secTitle, setSecTitle] = useState("President");
  const [secPath, setSecPath] = useState<string | null>(null);
  const [secFile, setSecFile] = useState<File | null>(null);
  const [tresName, setTresName] = useState("");
  const [tresTitle, setTresTitle] = useState("Treasurer");
  const [tresPath, setTresPath] = useState<string | null>(null);
  const [tresFile, setTresFile] = useState<File | null>(null);
  const [savingSig, setSavingSig] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (methodFilter) params.set("method", methodFilter);
    if (campaignFilter) params.set("campaignId", campaignFilter);
    if (startDateFilter) params.set("startDate", startDateFilter);
    if (endDateFilter) params.set("endDate", endDateFilter);
    if (!loadedRef.current) params.set("includeRef", "true");

    const donRes = await fetch(`/api/admin/donations?${params.toString()}`);
    const donJson = await donRes.json().catch(() => ({}));
    if (!donRes.ok) {
      setError(donJson.error || "Unable to load donations.");
      setLoading(false);
      return;
    }

    setDonations(donJson.donations ?? []);
    setRequests(donJson.requests ?? []);
    setCancelRequests(donJson.cancellationRequests ?? []);
    setSummary(donJson.summary ?? null);
    setRole(donJson.role ?? null);
    if (Array.isArray(donJson.campaigns)) {
      setCampaigns(donJson.campaigns);
      loadedRef.current = true;
    }
    if (donJson.receiptSettings) {
      const s = donJson.receiptSettings;
      setSecName(s.secretary_name ?? "");
      setSecTitle(
        s.secretary_title && s.secretary_title !== "Secretary"
          ? s.secretary_title
          : "President"
      );
      setSecPath(s.secretary_signature_path ?? null);
      setTresName(s.treasurer_name ?? "");
      setTresTitle(s.treasurer_title || "Treasurer");
      setTresPath(s.treasurer_signature_path ?? null);
    }
    setLoading(false);
  }, [
    statusFilter,
    methodFilter,
    campaignFilter,
    startDateFilter,
    endDateFilter,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!modalOpen && !cancelTarget) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModalOpen(false);
        setCancelTarget(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, cancelTarget]);

  function openCreateModal(prefill?: DonationRequestRow) {
    setModalMode("create");
    setModalError(null);
    setEditingDonation(null);
    setDonationAuditLogs([]);
    setCreatingNewDonor(false);
    setNewDonorFirstName("");
    setNewDonorLastName("");
    setNewDonorMobile("");
    setNewDonorEmail("");
    setNewDonorLine1("");
    setNewDonorLine2("");
    setNewDonorCity("");
    setNewDonorProvince("Alberta");
    setNewDonorPostalCode("");
    setDonorId(prefill?.donor_id ?? "");
    setSelectedDonorLabel(
      prefill?.donors
        ? `${prefill.donors.donor_code} — ${prefill.donors.full_name}`
        : ""
    );
    setCampaignId(prefill ? prefill.campaign_id ?? "general" : "");
    setRequestId(prefill?.id ?? "");
    setAmount(prefill ? String(prefill.requested_amount) : "");
    setAdvantageAmount("0.00");
    setDonationDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod("cash");
    setModalPaymentStatus("verified");
    setTxRef("");
    setIsAnonymous(prefill?.is_anonymous_requested ?? false);
    setOverrideConfirmed(false);
    setEditReason("");
    setModalOpen(true);
  }

  function populateFromDonation(dn: DonationRow) {
    setEditingDonation(dn);
    setCreatingNewDonor(false);
    setDonorId(dn.donor_id);
    setSelectedDonorLabel(
      dn.donors ? `${dn.donors.donor_code} — ${dn.donors.full_name}` : ""
    );
    setCampaignId(dn.campaign_id ?? "general");
    setRequestId("");
    setAmount(String(dn.amount));
    setAdvantageAmount(String(dn.advantage_amount ?? "0.00"));
    setDonationDate(dn.donation_date);
    setPaymentMethod(dn.payment_method);
    setModalPaymentStatus(dn.payment_status);
    setTxRef(dn.transaction_reference ?? "");
    setIsAnonymous(dn.is_anonymous);
    setOverrideConfirmed(false);
    setEditReason("");
  }

  function openViewModal(dn: DonationRow) {
    setModalMode("view");
    setModalError(null);
    populateFromDonation(dn);
    setModalOpen(true);
    if (
      role === "super_admin" ||
      role === "administrator" ||
      role === "auditor"
    ) {
      setLoadingAudit(true);
      fetch(`/api/admin/donations/${dn.id}/audit`)
        .then((r) => r.json())
        .then((j) => {
          setDonationAuditLogs(j.logs ?? []);
          setLoadingAudit(false);
        })
        .catch(() => setLoadingAudit(false));
    } else {
      setDonationAuditLogs([]);
    }
    void loadAttachments(dn.id);
  }

  function openEditModal(dn: DonationRow) {
    setModalMode("edit");
    setModalError(null);
    populateFromDonation(dn);
    setModalOpen(true);
    if (
      role === "super_admin" ||
      role === "administrator" ||
      role === "auditor"
    ) {
      setLoadingAudit(true);
      fetch(`/api/admin/donations/${dn.id}/audit`)
        .then((r) => r.json())
        .then((j) => {
          setDonationAuditLogs(j.logs ?? []);
          setLoadingAudit(false);
        })
        .catch(() => setLoadingAudit(false));
    } else {
      setDonationAuditLogs([]);
    }
    void loadAttachments(dn.id);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setModalError(null);
    setMessage(null);

    const resolvedCampaignId =
      campaignId && campaignId !== "general" ? campaignId : null;

    if (editingDonation) {
      const res = await fetch(`/api/admin/donations/${editingDonation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_id: donorId,
          campaign_id: resolvedCampaignId,
          amount: String(amount).trim(),
          advantage_amount: String(advantageAmount || "0.00").trim(),
          donation_date: donationDate,
          payment_method: paymentMethod,
          payment_status: modalPaymentStatus,
          transaction_reference: txRef || null,
          is_anonymous: isAnonymous,
          override_confirmed: overrideConfirmed,
          edit_reason: editReason || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      setSubmitting(false);
      if (!res.ok) {
        setModalError(json.error || "Failed to update donation.");
        return;
      }
      setMessage("Donation updated.");
      setModalOpen(false);
      await loadData();
      return;
    }

    let targetDonorId = donorId;
    if (creatingNewDonor) {
      const donorRes = await fetch("/api/admin/donors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: newDonorFirstName,
          last_name: newDonorLastName,
          mobile_number: newDonorMobile,
          email: newDonorEmail,
          address_line1: newDonorLine1,
          address_line2: newDonorLine2 || null,
          city: newDonorCity,
          province: newDonorProvince,
          postal_code: newDonorPostalCode,
          confirm_duplicate: false,
        }),
      });
      const donorJson = await donorRes.json().catch(() => ({}));
      if (!donorRes.ok) {
        setSubmitting(false);
        setModalError(
          donorJson.duplicateWarning
            ? "A donor with a matching First Name, Last Name, Email, or Mobile already exists. Switch off '+ New Donor' and select them from the list."
            : donorJson.error || "Failed to create donor."
        );
        return;
      }
      targetDonorId = donorJson.donor.id;
    }

    const res = await fetch("/api/admin/donations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        donor_id: targetDonorId,
        campaign_id: resolvedCampaignId,
        donation_request_id: requestId || null,
        amount: String(amount).trim(),
        advantage_amount: String(advantageAmount || "0.00").trim(),
        donation_date: donationDate,
        payment_method: paymentMethod,
        payment_status: modalPaymentStatus,
        transaction_reference: txRef || null,
        is_anonymous: isAnonymous,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmitting(false);

    if (!res.ok) {
      setModalError(json.error || "Failed to record donation.");
      return;
    }

    setMessage(
      `Donation of $${json.donation.amount} recorded as ${json.donation.payment_status.toUpperCase()}.`
    );
    setModalOpen(false);
    await loadData();
  }

  async function handleStatusTransition(
    id: string,
    nextStatus: PaymentStatus
  ) {
    let reason: string | undefined;
    if (nextStatus === "failed" || nextStatus === "reversed") {
      const promptReason = window.prompt(
        `Enter a mandatory reason to mark this donation as ${nextStatus}:`
      );
      if (!promptReason || !promptReason.trim()) return;
      reason = promptReason;
    }

    const res = await fetch(`/api/admin/donations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payment_status: nextStatus, reason }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to update payment status.");
      return;
    }
    const cancelledNums: number[] = Array.isArray(json.cancelled_receipt_numbers)
      ? json.cancelled_receipt_numbers
      : [];
    setMessage(
      cancelledNums.length > 0
        ? `Donation marked as ${nextStatus}. Official Receipt ${cancelledNums.join(", ")} auto-cancelled with audit trail.`
        : `Donation marked as ${nextStatus}.`
    );
    await loadData();
  }

  async function handleIssueReceipt(donationId: string) {
    setError(null);
    setMessage(null);
    const res = await fetch("/api/admin/receipts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ donation_id: donationId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to issue receipt.");
      return;
    }
    setMessage(`Receipt #${json.receipt.receipt_number} issued.`);
    await loadData();
  }

  async function handleSendReceiptEmail(
    receiptId: string,
    receiptNumber: number,
    paymentStatus: string,
    donorEmail: string | undefined
  ) {
    setError(null);
    setMessage(null);

    if (paymentStatus !== "verified") {
      const ok = window.confirm(
        `Warning: Donation for Receipt #${receiptNumber} is currently "${paymentStatus.toUpperCase()}" (not yet verified).\n\nSending this receipt will NOT verify the donation. Send email to ${donorEmail ?? "donor"}?`
      );
      if (!ok) return;
    }

    const res = await fetch(`/api/admin/receipts/${receiptId}/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_duplicate: false }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to send receipt email.");
      return;
    }
    setMessage(
      `Receipt #${receiptNumber} emailed (${json.deliveryStatus}). Donation status remains ${json.donationStatusAtSend}.`
    );
  }

  async function handleSubmitCancellation(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget || !reverseChoice) return;
    setSubmittingCancel(true);
    setError(null);
    setMessage(null);

    const res = await fetch(`/api/admin/receipts/${cancelTarget.id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cancellation_reason: cancelReason,
        also_reverse_donation: reverseChoice === "yes",
        reversal_reason: reverseChoice === "yes" ? reversalReason : undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSubmittingCancel(false);

    if (!res.ok) {
      setError(json.error || "Cancellation failed.");
      return;
    }

    setMessage(
      json.mode === "direct_cancelled"
        ? `Receipt #${cancelTarget.receipt_number} cancelled.`
        : `Cancellation request submitted for Receipt #${cancelTarget.receipt_number}.`
    );
    setCancelTarget(null);
    setCancelReason("");
    setReverseChoice("");
    setReversalReason("");
    await loadData();
  }

  async function handleApprovalDecision(
    reqId: string,
    decision: "approved" | "rejected"
  ) {
    const note = window.prompt(`Optional note for ${decision} decision:`);
    const res = await fetch(`/api/admin/receipt-cancellations/${reqId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        review_decision_note: note || undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Decision failed.");
      return;
    }
    setMessage(`Cancellation request ${decision}.`);
    await loadData();
  }

  async function cleanSignatureImageToPng(file: File): Promise<File> {
    if (typeof window === "undefined") return file;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Read failed"));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = dataUrl;
    });

    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample border pixels to estimate paper background brightness
    let borderSum = 0;
    let borderCount = 0;
    for (let x = 0; x < w; x += 2) {
      for (const y of [0, h - 1]) {
        const idx = (y * w + x) * 4;
        borderSum +=
          0.299 * (d[idx] ?? 0) +
          0.587 * (d[idx + 1] ?? 0) +
          0.114 * (d[idx + 2] ?? 0);
        borderCount++;
      }
    }
    const bgLum = borderCount > 0 ? borderSum / borderCount : 230;
    const threshold = Math.max(115, bgLum - 22);

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = d[idx] ?? 0;
        const g = d[idx + 1] ?? 0;
        const b = d[idx + 2] ?? 0;
        const a = d[idx + 3] ?? 0;
        if (a < 20) {
          d[idx + 3] = 0;
          continue;
        }
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC - minC;

        // Keep ink pixels (darker than paper or clearly colored like blue pen)
        if (lum < threshold || sat > 28) {
          const strength = Math.min(1, Math.max((threshold - lum) / 45, sat / 45));
          d[idx + 3] = Math.round(Math.max(140, strength * 255));
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        } else {
          d[idx + 3] = 0;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) return file;
    ctx.putImageData(imgData, 0, 0);

    const pad = 8;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

    const outCanvas = document.createElement("canvas");
    outCanvas.width = cropW;
    outCanvas.height = cropH;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) return file;
    outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

    const blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, "image/png")
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, ".png"), {
      type: "image/png",
    });
  }

  async function handleSaveSignatory(e: React.FormEvent) {
    e.preventDefault();
    setSavingSig(true);
    setError(null);
    setMessage(null);

    const formData = new FormData();
    formData.set("secretary_name", secName);
    formData.set("secretary_title", secTitle);
    if (secFile) {
      formData.set("secretary_signature", await cleanSignatureImageToPng(secFile));
    }
    formData.set("treasurer_name", tresName);
    formData.set("treasurer_title", tresTitle);
    if (tresFile) {
      formData.set("treasurer_signature", await cleanSignatureImageToPng(tresFile));
    }

    const res = await fetch("/api/admin/receipt-settings", {
      method: "POST",
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    setSavingSig(false);
    if (!res.ok) {
      setError(json.error || "Failed to save signatory settings.");
      return;
    }
    setSecFile(null);
    setTresFile(null);
    setSecPath(json.settings?.secretary_signature_path ?? secPath);
    setTresPath(json.settings?.treasurer_signature_path ?? tresPath);
    setShowSignatory(false);
    setMessage("Authorized signatory settings updated for future receipts.");
  }

  async function loadAttachments(donationId: string) {
    setAttachFile(null);
    setLoadingAttachments(true);
    try {
      const res = await fetch(`/api/admin/attachments?donationId=${donationId}`);
      const json = await res.json().catch(() => ({}));
      setAttachments(json.attachments ?? []);
    } finally {
      setLoadingAttachments(false);
    }
  }

  async function handleUploadAttachment() {
    if (!editingDonation || !attachFile) return;
    setUploadingAtt(true);
    setModalError(null);
    const fd = new FormData();
    fd.set("donation_id", editingDonation.id);
    fd.set("file", attachFile);
    const res = await fetch("/api/admin/attachments", {
      method: "POST",
      body: fd,
    });
    const json = await res.json().catch(() => ({}));
    setUploadingAtt(false);
    if (!res.ok) {
      setModalError(json.error || "Attachment upload failed.");
      return;
    }
    setAttachFile(null);
    await loadAttachments(editingDonation.id);
  }

  const isAdmin = role === "super_admin" || role === "administrator";
  const canOperate = isAdmin || role === "donation_manager";
  const canDownloadPdf = canOperate || role === "auditor";
  const isEditingProtected = Boolean(
    editingDonation &&
      (editingDonation.payment_status === "verified" ||
        editingDonation.receipts?.some((r) => r.status === "issued"))
  );

  let eligiblePreview = "$0.00";
  try {
    const giftCents = amount.trim() ? parseAmountToCents(amount.trim()) : 0;
    const advCents = advantageAmount.trim()
      ? parseAmountToCents(advantageAmount.trim())
      : 0;
    eligiblePreview = formatCadFromCents(Math.max(0, giftCents - advCents));
  } catch {
    eligiblePreview = "$0.00";
  }

  const normalizedQuery = searchQuery.trim().toLowerCase().replace(/^#/, "");
  const visibilityFiltered =
    showReversed || statusFilter === "reversed"
      ? donations
      : donations.filter((dn) => dn.payment_status !== "reversed");
  const filteredDonations = normalizedQuery
    ? visibilityFiltered.filter((dn) => {
        const nameMatch = dn.donors?.full_name
          ?.toLowerCase()
          .includes(normalizedQuery);
        const codeMatch = dn.donors?.donor_code
          ?.toLowerCase()
          .includes(normalizedQuery);
        const receiptMatch = dn.receipts?.some((r) =>
          String(r.receipt_number).toLowerCase().includes(normalizedQuery)
        );
        return Boolean(nameMatch || codeMatch || receiptMatch);
      })
    : visibilityFiltered;

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Donations & Receipts" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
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

        {/* Header & Primary Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-stone-900">
            Donations, Requests &amp; Official Receipts
          </h1>
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowSignatory((p) => !p)}
                className="rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B0000] hover:bg-amber-50"
              >
                {showSignatory ? "Hide Signatory" : "Signatory Settings"}
              </button>
            )}
            {canOperate && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="rounded-lg bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#C2410C]"
              >
                + Record Donation
              </button>
            )}
          </div>
        </div>

        {isAdmin && showSignatory && (
          <form
            onSubmit={handleSaveSignatory}
            className="rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Authorized Signatories (President &amp; Treasurer)
              </h2>
              <p className="text-xs text-stone-500">
                Both signatures are printed side-by-side on all newly
                downloaded and emailed PDF receipts.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#8B0000]">
                  President Signatory
                </p>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Name
                  </label>
                  <input
                    value={secName}
                    onChange={(e) => setSecName(e.target.value)}
                    placeholder="e.g., Ramesh Sharma"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Title / Designation
                  </label>
                  <input
                    value={secTitle}
                    onChange={(e) => setSecTitle(e.target.value)}
                    placeholder="President"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Signature Image (PNG / JPEG)
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                      <span>{secFile ? "Change Image" : "Upload Signature Image"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={(e) => setSecFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                    <span className="text-xs text-stone-600 truncate max-w-[200px]">
                      {secFile ? secFile.name : "No new file selected"}
                    </span>
                  </div>
                  {secPath && (
                    <p className="mt-1.5 text-[11px] text-emerald-700">
                      Current President signature uploaded.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-stone-200 bg-stone-50/50 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#8B0000]">
                  Treasurer Signatory
                </p>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Name
                  </label>
                  <input
                    value={tresName}
                    onChange={(e) => setTresName(e.target.value)}
                    placeholder="e.g., Anita Patel"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Title / Designation
                  </label>
                  <input
                    value={tresTitle}
                    onChange={(e) => setTresTitle(e.target.value)}
                    placeholder="Treasurer"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Signature Image (PNG / JPEG)
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                      <span>{tresFile ? "Change Image" : "Upload Signature Image"}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={(e) => setTresFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                    <span className="text-xs text-stone-600 truncate max-w-[200px]">
                      {tresFile ? tresFile.name : "No new file selected"}
                    </span>
                  </div>
                  {tresPath && (
                    <p className="mt-1.5 text-[11px] text-emerald-700">
                      Current Treasurer signature uploaded.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSig}
              className="rounded-lg bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
            >
              {savingSig ? "Saving..." : "Save Signatory Settings"}
            </button>
          </form>
        )}

        {summary && (
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-emerald-700">
                Verified Collected
              </p>
              <p className="mt-1 text-2xl font-bold text-stone-900">
                {summary.verifiedTotalFormatted}
              </p>
              <p className="text-xs text-stone-500">
                {summary.verifiedCount} verified
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-amber-700">
                Pending (Unverified)
              </p>
              <p className="mt-1 text-2xl font-bold text-stone-900">
                {formatCadFromCents(summary.pendingTotalPaise)}
              </p>
              <p className="text-xs text-stone-500">
                {summary.pendingCount} pending
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase text-stone-500">
                Failed
              </p>
              <p className="mt-1 text-2xl font-bold text-stone-900">
                {summary.failedCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("reversed");
                setShowReversed(true);
                document
                  .getElementById("donation-records-section")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              title="Click to filter Donation Records & Receipts to Reversed donations"
              className={`text-left rounded-xl border bg-white p-4 transition-all hover:border-red-400 hover:bg-red-50/40 cursor-pointer ${
                statusFilter === "reversed"
                  ? "border-red-400 ring-2 ring-red-200"
                  : "border-red-200"
              }`}
            >
              <p className="text-xs font-semibold uppercase text-red-700">
                Reversed
              </p>
              <p className="mt-1 text-2xl font-bold text-stone-900">
                {summary.reversedCount}
              </p>
              <p className="text-[11px] text-red-600/80 mt-0.5">
                Click to view &rarr;
              </p>
            </button>
          </div>
        )}

        {/* Pending Receipt Cancellation Requests */}
        {cancelRequests.length > 0 && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#7F1D1D]">
              Pending Receipt Cancellation Requests ({cancelRequests.length})
            </h2>
            <div className="divide-y divide-amber-200/70 text-sm">
              {cancelRequests.map((req) => (
                <div
                  key={req.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-stone-900">
                      Receipt #{req.receipts?.receipt_number} &mdash;{" "}
                      {req.reason}
                    </p>
                    <p className="text-xs text-stone-600">
                      Donation Reversal Requested:{" "}
                      {req.request_donation_reversal
                        ? `Yes (${req.reversal_reason})`
                        : "No"}
                    </p>
                  </div>
                  {isAdmin && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleApprovalDecision(req.id, "approved")
                        }
                        className="rounded bg-[#8B0000] px-3 py-1 text-xs font-semibold text-white hover:bg-[#6B0000]"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleApprovalDecision(req.id, "rejected")
                        }
                        className="rounded border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Pending Donation Requests */}
        {requests.length > 0 && (
          <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-stone-900">
              Pending Donation Requests ({requests.length})
            </h2>
            <div className="divide-y divide-stone-100 text-sm">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-stone-900">
                      {r.donors?.full_name} ({r.donors?.donor_code}) &mdash; $
                      {r.requested_amount}
                    </p>
                    <p className="text-xs text-stone-500">
                      {r.campaigns?.name ?? "General"} &middot; Status:{" "}
                      {r.status}
                    </p>
                  </div>
                  {canOperate && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(r)}
                      className="rounded-md bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-[#8B0000] hover:bg-amber-100"
                    >
                      Record Payment &rarr;
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Unified Donations & Receipts Ledger + Filters */}
        <section
          id="donation-records-section"
          className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4 scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-stone-900">
              Donation Records &amp; Receipts
            </h2>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-1.5 text-xs font-medium text-stone-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showReversed || statusFilter === "reversed"}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setShowReversed(checked);
                    if (!checked && statusFilter === "reversed") {
                      setStatusFilter("");
                    }
                  }}
                />
                Show Reversed
              </label>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("");
                  setMethodFilter("");
                  setSearchQuery("");
                  setCampaignFilter("");
                  setStartDateFilter("");
                  setEndDateFilter("");
                  setShowReversed(false);
                }}
                className="text-xs font-medium text-[#8B0000] hover:underline"
              >
                Reset Filters
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 text-xs">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Receipt # or donor..."
              aria-label="Search by receipt number or donor name"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            />
            <select
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              aria-label="Filter by campaign"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            >
              <option value="">All Campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.is_deleted ? ` (Archived · ${c.slug})` : ""}
                </option>
              ))}
            </select>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              aria-label="Filter by payment method"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            >
              <option value="">All Methods</option>
              {PAYMENT_METHOD_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="failed">Failed</option>
              <option value="reversed">Reversed</option>
            </select>
            <input
              type="date"
              value={startDateFilter}
              onChange={(e) => setStartDateFilter(e.target.value)}
              aria-label="Start date"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            />
            <input
              type="date"
              value={endDateFilter}
              onChange={(e) => setEndDateFilter(e.target.value)}
              aria-label="End date"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            />
          </div>

          {loading ? (
            <p className="text-sm text-stone-500">Loading donations...</p>
          ) : filteredDonations.length === 0 ? (
            <p className="text-sm text-stone-500">No donations found.</p>
          ) : (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full divide-y divide-stone-200 text-sm">
                <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase text-stone-600">
                  <tr>
                    <th className="pl-3 pr-2 py-2.5">Receipt # / Date</th>
                    <th className="px-2 py-2.5">Donor / Campaign</th>
                    <th className="px-2 py-2.5 text-right">Amount / Status</th>
                    <th className="px-2 py-2.5 hidden xl:table-cell">Created / Updated (MT)</th>
                    <th className="pl-2 pr-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredDonations.map((dn) => {
                    const issuedRec = dn.receipts?.find(
                      (r) => r.status === "issued"
                    );
                    const cancelledRec = dn.receipts?.find(
                      (r) => r.status === "cancelled"
                    );
                    const isReceiptAmountEligible = (() => {
                      try {
                        return parseAmountToCents(String(dn.amount)) >= 5100;
                      } catch {
                        return false;
                      }
                    })();
                    return (
                      <tr key={dn.id} className="align-top hover:bg-amber-50/20">
                        <td className="pl-3 pr-2 py-2.5 text-xs whitespace-nowrap">
                          {issuedRec ? (
                            <div className="font-mono font-bold text-[#8B0000]">
                              {issuedRec.receipt_number}
                            </div>
                          ) : cancelledRec ? (
                            <div className="text-red-700 font-medium">
                              {cancelledRec.receipt_number}{" "}
                              <span className="text-[10px]">(Cancelled)</span>
                            </div>
                          ) : (
                            <div className="text-stone-400">&mdash;</div>
                          )}
                          <div className="text-[11px] text-stone-500 mt-0.5">
                            {dn.donation_date}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 min-w-0 max-w-[220px]">
                          <div className="font-medium text-stone-900 truncate">
                            {dn.donors?.full_name ?? dn.donor_id}
                            {dn.is_anonymous && (
                              <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-normal text-stone-600">
                                Anon
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-500 truncate mt-0.5">
                            {dn.campaigns?.name ?? "General"}
                          </div>
                          <div className="xl:hidden text-[10px] text-stone-400 mt-0.5">
                            U: {formatDateTimeMountain(dn.updated_at)}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap">
                          <div className="font-semibold text-stone-900">
                            {formatCadFromCents(parseAmountToCents(String(dn.amount)))}
                          </div>
                          <div className="mt-1 flex flex-wrap justify-end gap-1">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                dn.payment_status === "verified"
                                  ? "bg-emerald-50 text-emerald-800"
                                  : dn.payment_status === "pending"
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-red-50 text-red-800"
                              }`}
                            >
                              {dn.payment_status}
                            </span>
                            <span className="inline-block rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium capitalize text-stone-600">
                              {dn.payment_method.replace("_", " ")}
                            </span>
                          </div>
                          {dn.payment_status === "reversed" && issuedRec && (
                            <div className="mt-1 text-[10px] font-semibold text-red-700">
                              Receipt active &mdash; cancel required
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2.5 hidden xl:table-cell whitespace-nowrap text-[11px] text-stone-500">
                          <div>C: {formatDateTimeMountain(dn.created_at)}</div>
                          <div>U: {formatDateTimeMountain(dn.updated_at)}</div>
                        </td>
                        <td className="pl-2 pr-3 py-2.5">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openViewModal(dn)}
                              className="rounded border border-stone-300 px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                            >
                              View
                            </button>
                            {canOperate && (
                              <button
                                type="button"
                                onClick={() => openEditModal(dn)}
                                className="rounded border border-amber-300 px-2 py-1 text-xs font-medium text-[#8B0000] hover:bg-amber-50"
                              >
                                Edit
                              </button>
                            )}
                            {issuedRec && (
                              <>
                                {canDownloadPdf && dn.payment_status !== "reversed" && (
                                  <a
                                    href={`/api/admin/receipts/${issuedRec.id}/pdf`}
                                    className="inline-block rounded border border-stone-300 px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                                  >
                                    PDF
                                  </a>
                                )}
                                {canOperate && (
                                  <>
                                    {dn.payment_status !== "reversed" && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleSendReceiptEmail(
                                            issuedRec.id,
                                            issuedRec.receipt_number,
                                            dn.payment_status,
                                            dn.donors?.email
                                          )
                                        }
                                        className="rounded bg-[#EA580C] px-2 py-1 text-xs font-semibold text-white hover:bg-[#C2410C]"
                                      >
                                        Email
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCancelTarget(issuedRec);
                                        setCancelReason("");
                                        setReverseChoice("");
                                        setReversalReason("");
                                      }}
                                      title={
                                        isAdmin
                                          ? "Directly cancel this official receipt"
                                          : "Submit a receipt cancellation request for Admin/Super Admin approval"
                                      }
                                      className="rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                                    >
                                      {isAdmin ? "Cancel" : "Request Cancel"}
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                            {!issuedRec &&
                              canOperate &&
                              dn.payment_status !== "reversed" &&
                              dn.payment_status !== "failed" &&
                              (isReceiptAmountEligible ? (
                                <button
                                  type="button"
                                  onClick={() => void handleIssueReceipt(dn.id)}
                                  className="rounded bg-[#8B0000] px-2 py-1 text-xs font-semibold text-white hover:bg-[#6B0000]"
                                >
                                  {cancelledRec ? "Reissue Receipt" : "Issue Receipt"}
                                </button>
                              ) : (
                                <span
                                  title="Official receipts require a donation of $51.00 or more (greater than $50.00)."
                                  className="inline-flex items-center rounded border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-medium text-stone-400"
                                >
                                  Min $51
                                </span>
                              ))}
                            {canOperate && dn.payment_status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleStatusTransition(dn.id, "verified")
                                  }
                                  className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                                >
                                  Verify
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleStatusTransition(dn.id, "failed")
                                  }
                                  className="rounded border border-stone-300 px-2 py-1 text-xs text-stone-700 hover:bg-stone-50"
                                >
                                  Fail
                                </button>
                              </>
                            )}
                            {isAdmin && dn.payment_status === "verified" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleStatusTransition(dn.id, "reversed")
                                }
                                className="rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                Reverse
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Create / View / Edit Donation Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-2xl border border-amber-200 bg-white p-5 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-stone-900">
                {modalMode === "view"
                  ? "View Donation Record"
                  : editingDonation
                  ? "Edit Donation Record"
                  : "Record New Donation"}
              </h3>
              <div className="flex items-center gap-3">
                {modalMode === "view" && canOperate && (
                  <button
                    type="button"
                    onClick={() => setModalMode("edit")}
                    className="rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C]"
                  >
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-800"
                >
                  Close
                </button>
              </div>
            </div>

            {modalError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
              >
                {modalError}
              </div>
            )}

            {editingDonation && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-600">
                <span>
                  <strong className="text-stone-800">Created (MT):</strong>{" "}
                  {formatDateTimeMountain(editingDonation.created_at)}
                </span>
                <span>
                  <strong className="text-stone-800">Last Updated (MT):</strong>{" "}
                  {formatDateTimeMountain(editingDonation.updated_at)}
                </span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 min-w-0">
              <div className="sm:col-span-2 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-stone-700">
                    Donor *
                  </label>
                  {!editingDonation && modalMode !== "view" && (
                    <button
                      type="button"
                      onClick={() => setCreatingNewDonor((p) => !p)}
                      className="text-xs font-semibold text-[#EA580C] hover:underline"
                    >
                      {creatingNewDonor
                        ? "Select Existing Donor"
                        : "+ New Donor"}
                    </button>
                  )}
                </div>
                {creatingNewDonor ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 grid gap-3 sm:grid-cols-2 min-w-0">
                    <input
                      required
                      minLength={1}
                      maxLength={80}
                      value={newDonorFirstName}
                      onChange={(e) => setNewDonorFirstName(e.target.value)}
                      placeholder="First Name *"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      minLength={1}
                      maxLength={80}
                      value={newDonorLastName}
                      onChange={(e) => setNewDonorLastName(e.target.value)}
                      placeholder="Last Name *"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      type="tel"
                      minLength={7}
                      maxLength={30}
                      pattern="^[+]?[0-9\s\-\(\).]{7,30}$"
                      value={newDonorMobile}
                      onChange={(e) => setNewDonorMobile(e.target.value)}
                      placeholder="Mobile Number *"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      type="email"
                      maxLength={200}
                      value={newDonorEmail}
                      onChange={(e) => setNewDonorEmail(e.target.value)}
                      placeholder="Email Address *"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      minLength={2}
                      maxLength={200}
                      value={newDonorLine1}
                      onChange={(e) => setNewDonorLine1(e.target.value)}
                      placeholder="Address Line 1 *"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      maxLength={200}
                      value={newDonorLine2}
                      onChange={(e) => setNewDonorLine2(e.target.value)}
                      placeholder="Address Line 2 (Optional)"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3 min-w-0">
                      <input
                        required
                        minLength={2}
                        maxLength={100}
                        value={newDonorCity}
                        onChange={(e) => setNewDonorCity(e.target.value)}
                        placeholder="City *"
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      />
                      <input
                        required
                        minLength={2}
                        maxLength={100}
                        value={newDonorProvince}
                        onChange={(e) => setNewDonorProvince(e.target.value)}
                        placeholder="Province *"
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      />
                      <input
                        required
                        minLength={3}
                        maxLength={20}
                        value={newDonorPostalCode}
                        onChange={(e) => setNewDonorPostalCode(e.target.value)}
                        placeholder="Postal Code *"
                        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm uppercase"
                      />
                    </div>
                  </div>
                ) : (
                  <DonorSearchPicker
                    value={donorId}
                    selectedLabel={selectedDonorLabel}
                    disabled={
                      modalMode === "view" ||
                      (isEditingProtected && !overrideConfirmed)
                    }
                    onSelect={(d) => {
                      setDonorId(d?.id ?? "");
                      setSelectedDonorLabel(
                        d ? `${d.donor_code} — ${d.full_name}` : ""
                      );
                    }}
                  />
                )}
              </div>

              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Campaign / Purpose *
                </label>
                <select
                  required
                  disabled={modalMode === "view"}
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                >
                  <option value="" disabled>
                    -- Select Campaign / Purpose --
                  </option>
                  <option value="general">General Donation</option>
                  {editingDonation?.campaign_id &&
                    !campaigns.some(
                      (c) => c.id === editingDonation.campaign_id
                    ) && (
                      <option value={editingDonation.campaign_id}>
                        {editingDonation.campaigns?.name ?? "Archived Campaign"}{" "}
                        (Archived)
                      </option>
                    )}
                  {campaigns
                    .filter(
                      (c) =>
                        (!c.is_deleted && c.status !== "draft") ||
                        c.id === editingDonation?.campaign_id
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.is_deleted ? ` (Archived · ${c.slug})` : ""}
                      </option>
                    ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Date Gift Received *
                </label>
                <input
                  required
                  disabled={modalMode === "view"}
                  type="date"
                  max={new Date().toLocaleDateString("en-CA")}
                  value={donationDate}
                  onChange={(e) => setDonationDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Amount of Gift ($) *
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  disabled={
                    modalMode === "view" ||
                    (isEditingProtected && !overrideConfirmed)
                  }
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="250.00"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Advantage Received by Donor ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  disabled={
                    modalMode === "view" ||
                    (isEditingProtected && !overrideConfirmed)
                  }
                  value={advantageAmount}
                  onChange={(e) => setAdvantageAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Payment Method *
                </label>
                <select
                  disabled={modalMode === "view"}
                  value={paymentMethod}
                  onChange={(e) => {
                    const m = e.target.value as PaymentMethod;
                    setPaymentMethod(m);
                    if (!editingDonation) {
                      setModalPaymentStatus(m === "cash" ? "verified" : "pending");
                    }
                  }}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                >
                  {PAYMENT_METHOD_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Payment Status *
                </label>
                <select
                  disabled={
                    modalMode === "view" ||
                    (editingDonation?.payment_status === "verified" &&
                      !overrideConfirmed)
                  }
                  value={modalPaymentStatus}
                  onChange={(e) =>
                    setModalPaymentStatus(e.target.value as PaymentStatus)
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                >
                  <option value="verified">Verified / Completed</option>
                  <option value="pending">Pending / In Progress</option>
                  <option value="failed">Failed</option>
                  {(isAdmin || modalPaymentStatus === "reversed") && (
                    <option value="reversed">Reversed</option>
                  )}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Transaction / Cheque Reference
                </label>
                <input
                  disabled={modalMode === "view"}
                  value={txRef}
                  maxLength={150}
                  onChange={(e) => setTxRef(e.target.value)}
                  placeholder="Optional reference number"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* CRA Receipt Summary Preview */}
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-stone-500">Eligible Amount</p>
                  <p className="font-bold text-[#8B0000]">{eligiblePreview} CAD</p>
                </div>
                <div>
                  <p className="text-stone-500">Advantage</p>
                  <p className="font-semibold text-stone-800">
                    {(() => {
                      try {
                        return formatCadFromCents(
                          parseAmountToCents((advantageAmount || "0.00").trim())
                        );
                      } catch {
                        return "$0.00";
                      }
                    })()}
                  </p>
                </div>
                <div>
                  <p className="text-stone-500">Issued At</p>
                  <p className="font-semibold text-stone-800">
                    Lethbridge, Alberta
                  </p>
                </div>
              </div>
              {(() => {
                const modalIssuedReceipt = editingDonation?.receipts?.find(
                  (r) => r.status === "issued"
                );
                if (!modalIssuedReceipt) return null;
                const isModalReversed = editingDonation?.payment_status === "reversed";
                return (
                  <div className="pt-2 border-t border-amber-200/70 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#8B0000]">
                      Official Receipt {modalIssuedReceipt.receipt_number}
                      {isModalReversed ? " (Reversed — Void)" : ""}
                    </span>
                    {isModalReversed ? (
                      <span className="text-[11px] font-semibold text-red-700">
                        Downloads disabled for reversed donation
                      </span>
                    ) : canDownloadPdf ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`/api/admin/receipts/${modalIssuedReceipt.id}/pdf`}
                          className="rounded border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                        >
                          Download PDF
                        </a>
                        {canOperate && (
                          <a
                            href={`/api/admin/receipts/${modalIssuedReceipt.id}/pdf?duplicate=true`}
                            className="rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-50"
                          >
                            Download Duplicate Copy
                          </a>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })()}
            </div>

            <div className="space-y-2 text-xs text-stone-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={modalMode === "view"}
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                />
                Mark this donation anonymous on public pages &amp; leaderboard
              </label>
            </div>

            {modalMode !== "view" && isEditingProtected && !isAdmin && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs text-stone-700">
                Financial fields (Donor, Amount, Advantage, Status) on a
                verified or receipted donation can only be modified by an
                Administrator or Super Admin.
              </div>
            )}

            {modalMode !== "view" && isEditingProtected && isAdmin && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3 text-xs">
                <label className="flex items-start gap-2 font-semibold text-[#7F1D1D]">
                  <input
                    type="checkbox"
                    checked={overrideConfirmed}
                    onChange={(e) => setOverrideConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm editing a verified or receipted donation
                    (Administrator / Super Admin approval required for financial
                    changes)
                  </span>
                </label>
                {overrideConfirmed && (
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Mandatory Justification / Reason *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      placeholder="Explain why this verified/receipted donation is being edited..."
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {editingDonation && (
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Proof &amp; Supporting Documents
                </p>
                {loadingAttachments ? (
                  <p className="text-xs text-stone-500">
                    Loading supporting documents...
                  </p>
                ) : attachments.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No supporting documents uploaded yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white px-3 text-xs">
                    {attachments.map((att) => (
                      <li
                        key={att.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-medium text-stone-800">
                          {att.file_name}
                        </span>
                        <a
                          href={`/api/admin/attachments/${att.id}/download`}
                          className="shrink-0 font-semibold text-[#8B0000] hover:underline"
                        >
                          Download
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {canOperate && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                      <span>{attachFile ? "Change File" : "Choose Proof File"}</span>
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                    <span className="flex-1 min-w-[140px] truncate text-xs text-stone-600">
                      {attachFile ? attachFile.name : "No file selected"}
                    </span>
                    <button
                      type="button"
                      disabled={!attachFile || uploadingAtt}
                      onClick={() => void handleUploadAttachment()}
                      className="rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
                    >
                      {uploadingAtt ? "Uploading..." : "Upload Proof"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {editingDonation &&
              (role === "super_admin" ||
                role === "administrator" ||
                role === "auditor") && (
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Audit Trail
                </p>
                {loadingAudit ? (
                  <p className="text-xs text-stone-500">Loading audit history...</p>
                ) : donationAuditLogs.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No audit entries recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {donationAuditLogs.map((log) => (
                      <li
                        key={log.id}
                        className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-stone-900">
                            {log.action.replace(/_/g, " ")}
                          </span>
                          <span className="text-[11px] text-stone-500">
                            {formatDateTimeMountain(log.created_at)}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 mt-0.5">
                          By: {log.actor_display}
                        </p>
                        {log.reason && (
                          <p className="text-[11px] text-stone-700 mt-0.5 italic">
                            Reason: {log.reason}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="pt-2 flex justify-end gap-3 border-t border-stone-100">
              {modalMode === "view" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                  >
                    Close
                  </button>
                  {canOperate && (
                    <button
                      type="button"
                      onClick={() => setModalMode("edit")}
                      className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C]"
                    >
                      Edit Donation
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50"
                  >
                    {submitting
                      ? "Saving..."
                      : editingDonation
                      ? "Save Changes"
                      : "Save Donation"}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Receipt Cancellation & Donation Reversal Prompt Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCancelTarget(null)}
        >
          <form
            onSubmit={handleSubmitCancellation}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-stone-900">
              {isAdmin ? "Cancel" : "Request Cancellation for"} Receipt #
              {cancelTarget.receipt_number}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Mandatory Cancellation Reason *
              </label>
              <textarea
                required
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain why this receipt is being cancelled..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
              <p className="text-xs font-bold text-stone-900">
                Should the associated donation&apos;s financial status also be
                reversed? *
              </p>
              <div className="space-y-1.5 text-xs text-stone-700">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="reverseChoice"
                    required
                    checked={reverseChoice === "no"}
                    onChange={() => setReverseChoice("no")}
                  />
                  No — cancel the receipt only and keep the donation status
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="reverseChoice"
                    required
                    checked={reverseChoice === "yes"}
                    onChange={() => setReverseChoice("yes")}
                  />
                  Yes — also reverse the associated donation
                </label>
              </div>
            </div>

            {reverseChoice === "yes" && (
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Mandatory Donation Reversal Reason *
                </label>
                <input
                  required
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="e.g., Cheque bounced / payment refunded"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="pt-2 flex justify-end gap-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submittingCancel}
                className="rounded-lg bg-[#8B0000] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6B0000] disabled:opacity-50"
              >
                {submittingCancel
                  ? "Submitting..."
                  : isAdmin
                  ? "Confirm Cancellation"
                  : "Submit Request"}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
