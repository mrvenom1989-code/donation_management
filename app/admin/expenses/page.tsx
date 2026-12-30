"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { EXPENSE_CATEGORIES } from "@/modules/expenses/rules";
import { formatDateTimeMountain } from "@/lib/utilities/datetime";
import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";
import type { AppRole, PaymentMethod } from "@/types/domain";

interface Campaign {
  id: string;
  name: string;
  slug: string;
  status?: string;
}

interface ExpenseRow {
  id: string;
  expense_code: string;
  expense_date: string;
  amount: string;
  category: string;
  purpose: string;
  vendor_name: string | null;
  payment_method: PaymentMethod;
  payment_reference: string | null;
  campaign_id: string | null;
  notes: string | null;
  is_deleted: boolean;
  deletion_reason: string | null;
  created_at: string;
  updated_at: string;
  campaigns?: { id: string; name: string; slug: string } | null;
}

interface ExpenseSummary {
  totalCents: number;
  totalFormatted: string;
  count: number;
  byCategory: Array<{
    category: string;
    totalCents: number;
    totalFormatted: string;
    count: number;
  }>;
}

interface UtilizationRow {
  campaignId: string | null;
  label: string;
  verifiedDonationsCents: number;
  verifiedDonationsFormatted: string;
  expensesCents: number;
  expensesFormatted: string;
}

const PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "bank_transfer", label: "E-Transfer / Bank Transfer" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];

export default function AdminExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [utilization, setUtilization] = useState<UtilizationRow[]>([]);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "view" | "edit">("create");
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null);
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [purpose, setPurpose] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("bank_transfer");
  const [paymentRef, setPaymentRef] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Proof attachments & Audit trail inside View / Edit modal
  const [attachments, setAttachments] = useState<
    Array<{ id: string; file_name: string; created_at: string }>
  >([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: string;
      action: string;
      actor_display: string;
      reason: string | null;
      created_at: string;
    }>
  >([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadCampaigns = useCallback(async () => {
    const res = await fetch("/api/admin/campaigns");
    const json = await res.json().catch(() => ({}));
    setCampaigns(json.campaigns ?? []);
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (categoryFilter) params.set("category", categoryFilter);
    if (campaignFilter) params.set("campaignId", campaignFilter);
    if (methodFilter) params.set("method", methodFilter);
    if (startDateFilter) params.set("startDate", startDateFilter);
    if (endDateFilter) params.set("endDate", endDateFilter);
    if (includeDeleted) params.set("includeDeleted", "true");

    const res = await fetch(`/api/admin/expenses?${params.toString()}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load expenses.");
      setLoading(false);
      return;
    }

    setExpenses(json.expenses ?? []);
    setSummary(json.summary ?? null);
    setUtilization(json.utilization ?? []);
    setRole(json.role ?? null);
    setLoading(false);
  }, [
    categoryFilter,
    campaignFilter,
    methodFilter,
    startDateFilter,
    endDateFilter,
    includeDeleted,
  ]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    if (!modalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  const isAdmin = role === "super_admin" || role === "administrator";
  const canOperate = isAdmin || role === "donation_manager";
  const canViewDeleted = isAdmin || role === "auditor";

  async function loadAttachments(expenseId: string) {
    setAttachFile(null);
    setLoadingAttachments(true);
    try {
      const res = await fetch(`/api/admin/attachments?expenseId=${expenseId}`);
      const json = await res.json().catch(() => ({}));
      setAttachments(json.attachments ?? []);
    } finally {
      setLoadingAttachments(false);
    }
  }

  function loadAudit(expenseId: string) {
    if (!canViewDeleted) {
      setAuditLogs([]);
      return;
    }
    setLoadingAudit(true);
    fetch(`/api/admin/expenses/${expenseId}/audit`)
      .then((r) => r.json())
      .then((j) => {
        setAuditLogs(j.logs ?? []);
        setLoadingAudit(false);
      })
      .catch(() => setLoadingAudit(false));
  }

  function populateFromExpense(exp: ExpenseRow) {
    setEditingExpense(exp);
    setExpenseDate(exp.expense_date);
    setAmount(String(exp.amount));
    setCategory(exp.category);
    setPurpose(exp.purpose);
    setVendorName(exp.vendor_name ?? "");
    setPaymentMethod(exp.payment_method);
    setPaymentRef(exp.payment_reference ?? "");
    setCampaignId(exp.campaign_id ?? "general");
    setNotes(exp.notes ?? "");
  }

  function openCreateModal() {
    setModalMode("create");
    setModalError(null);
    setEditingExpense(null);
    setAttachments([]);
    setAttachFile(null);
    setAuditLogs([]);
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setAmount("");
    setCategory(EXPENSE_CATEGORIES[0]);
    setPurpose("");
    setVendorName("");
    setPaymentMethod("bank_transfer");
    setPaymentRef("");
    setCampaignId("");
    setNotes("");
    setModalOpen(true);
  }

  function openViewModal(exp: ExpenseRow) {
    setModalMode("view");
    setModalError(null);
    populateFromExpense(exp);
    setModalOpen(true);
    loadAudit(exp.id);
    void loadAttachments(exp.id);
  }

  function openEditModal(exp: ExpenseRow) {
    setModalMode("edit");
    setModalError(null);
    populateFromExpense(exp);
    setModalOpen(true);
    loadAudit(exp.id);
    void loadAttachments(exp.id);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setModalError(null);
    setMessage(null);

    const resolvedCampaignId =
      campaignId && campaignId !== "general" ? campaignId : null;

    if (editingExpense) {
      const res = await fetch(`/api/admin/expenses/${editingExpense.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          expense_date: expenseDate,
          amount: String(amount).trim(),
          category,
          purpose,
          vendor_name: vendorName || null,
          payment_method: paymentMethod,
          payment_reference: paymentRef || null,
          campaign_id: resolvedCampaignId,
          notes: notes || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      setSubmitting(false);
      if (!res.ok) {
        setModalError(json.error || "Failed to update expense.");
        return;
      }
      setMessage(`Expense ${json.expense.expense_code} updated.`);
      setModalOpen(false);
      await loadExpenses();
      return;
    }

    const res = await fetch("/api/admin/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expense_date: expenseDate,
        amount: String(amount).trim(),
        category,
        purpose,
        vendor_name: vendorName || null,
        payment_method: paymentMethod,
        payment_reference: paymentRef || null,
        campaign_id: resolvedCampaignId,
        notes: notes || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSubmitting(false);
      setModalError(json.error || "Failed to record expense.");
      return;
    }

    if (attachFile && json.expense?.id) {
      const fd = new FormData();
      fd.set("expense_id", json.expense.id);
      fd.set("file", attachFile);
      const attRes = await fetch("/api/admin/attachments", {
        method: "POST",
        body: fd,
      });
      if (!attRes.ok) {
        const attJson = await attRes.json().catch(() => ({}));
        setSubmitting(false);
        setError(
          `Expense ${json.expense.expense_code} recorded, but proof upload failed: ${attJson.error || "Upload error"}`
        );
        setModalOpen(false);
        await loadExpenses();
        return;
      }
      setAttachFile(null);
    }

    setSubmitting(false);
    setMessage(`Expense ${json.expense.expense_code} recorded.`);
    setModalOpen(false);
    await loadExpenses();
  }

  async function handleUploadAttachment() {
    if (!editingExpense || !attachFile) return;
    setUploadingAtt(true);
    setError(null);
    const fd = new FormData();
    fd.set("expense_id", editingExpense.id);
    fd.set("file", attachFile);
    const res = await fetch("/api/admin/attachments", {
      method: "POST",
      body: fd,
    });
    const json = await res.json().catch(() => ({}));
    setUploadingAtt(false);
    if (!res.ok) {
      setError(json.error || "Attachment upload failed.");
      return;
    }
    setAttachFile(null);
    await loadAttachments(editingExpense.id);
  }

  async function handleSoftDelete(exp: ExpenseRow) {
    const reason = window.prompt(
      `Enter a mandatory reason to archive expense ${exp.expense_code} ($${exp.amount}):`
    );
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/admin/expenses/${exp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "soft_delete", reason: reason.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to archive expense.");
      return;
    }
    setMessage(`Expense ${exp.expense_code} archived.`);
    await loadExpenses();
  }

  async function handleRestore(exp: ExpenseRow) {
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/admin/expenses/${exp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore" }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Failed to restore expense.");
      return;
    }
    setMessage(`Expense ${exp.expense_code} restored.`);
    await loadExpenses();
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredExpenses = normalizedQuery
    ? expenses.filter(
        (exp) =>
          exp.expense_code.toLowerCase().includes(normalizedQuery) ||
          exp.purpose.toLowerCase().includes(normalizedQuery) ||
          (exp.vendor_name ?? "").toLowerCase().includes(normalizedQuery)
      )
    : expenses;

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Expenses & Fund Utilization" />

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

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-stone-900">
              Expenses &amp; Fund Utilization
            </h1>
            <p className="text-xs text-stone-500">
              Internal operational expenses and campaign utilization. Kept
              distinct from donations and official receipts.
            </p>
          </div>
          {canOperate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C2410C]"
            >
              + Record Expense
            </button>
          )}
        </div>

        {/* Summary & Campaign Utilization */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm space-y-2">
            <p className="text-xs font-semibold uppercase text-stone-500">
              Total Recorded Expenses
            </p>
            <p className="text-2xl font-bold text-[#8B0000]">
              {summary?.totalFormatted ?? "$0.00"}
            </p>
            <p className="text-xs text-stone-500">
              {summary?.count ?? 0} active expense record(s)
            </p>
            {summary && summary.byCategory.length > 0 && (
              <div className="pt-2 border-t border-stone-100 space-y-1 text-xs">
                {summary.byCategory.slice(0, 4).map((cat) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between text-stone-700"
                  >
                    <span>{cat.category}</span>
                    <span className="font-semibold">{cat.totalFormatted}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 min-w-0 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">
                Fund Utilization by Campaign / Purpose
              </h2>
              <span className="text-[11px] text-stone-500">
                Verified Donations vs. Recorded Expenses (CAD)
              </span>
            </div>
            {utilization.length === 0 ? (
              <p className="text-xs text-stone-500">
                No verified donations or expenses recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-stone-200 text-xs">
                  <thead className="bg-amber-50/60 text-left font-semibold uppercase text-stone-600">
                    <tr>
                      <th className="px-3 py-2">Campaign / Fund</th>
                      <th className="px-3 py-2 text-right">
                        Verified Donations
                      </th>
                      <th className="px-3 py-2 text-right">
                        Recorded Expenses
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {utilization.map((u) => (
                      <tr key={u.campaignId ?? "general"}>
                        <td className="px-3 py-2 font-medium text-stone-800">
                          {u.label}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-800">
                          {u.verifiedDonationsFormatted}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[#8B0000]">
                          {u.expensesFormatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Expenses Register + Filters */}
        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-stone-900">
              Expense Register
            </h2>
            <div className="flex items-center gap-4">
              {canViewDeleted && (
                <label className="flex items-center gap-1.5 text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={includeDeleted}
                    onChange={(e) => setIncludeDeleted(e.target.checked)}
                  />
                  Show Archived
                </label>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("");
                  setCampaignFilter("");
                  setMethodFilter("");
                  setStartDateFilter("");
                  setEndDateFilter("");
                  setIncludeDeleted(false);
                }}
                className="text-xs font-medium text-[#8B0000] hover:underline"
              >
                Reset Filters
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 text-xs">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, purpose, vendor..."
              aria-label="Search expenses"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            >
              <option value="">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              aria-label="Filter by campaign"
              className="rounded-lg border border-stone-300 px-2.5 py-2"
            >
              <option value="">All Funds / Campaigns</option>
              <option value="general">General / Unassigned</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
            <p className="text-sm text-stone-500">Loading expenses...</p>
          ) : filteredExpenses.length === 0 ? (
            <p className="text-sm text-stone-500">No expenses found.</p>
          ) : (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full divide-y divide-stone-200 text-sm">
                <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase text-stone-600">
                  <tr>
                    <th className="pl-3 pr-2 py-2.5">Code / Date</th>
                    <th className="px-2 py-2.5">Purpose / Category</th>
                    <th className="px-2 py-2.5 text-right">Amount / Fund</th>
                    <th className="px-2 py-2.5 hidden xl:table-cell">Created / Updated (MT)</th>
                    <th className="pl-2 pr-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredExpenses.map((exp) => (
                    <tr
                      key={exp.id}
                      className={`align-top hover:bg-amber-50/20 ${
                        exp.is_deleted ? "bg-stone-50 opacity-70" : ""
                      }`}
                    >
                      <td className="pl-3 pr-2 py-2.5 whitespace-nowrap text-xs">
                        <div className="font-mono font-bold text-[#8B0000]">
                          {exp.expense_code}
                          {exp.is_deleted && (
                            <span className="ml-1.5 rounded bg-red-100 px-1.5 py-0.5 font-sans text-[10px] text-red-700">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5">
                          {exp.expense_date}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 min-w-0 max-w-[240px]">
                        <div className="font-medium text-stone-900 truncate">
                          {exp.purpose}
                        </div>
                        <div className="text-xs text-stone-500 truncate mt-0.5">
                          {exp.category}
                          {exp.vendor_name ? ` · ${exp.vendor_name}` : ""}
                        </div>
                        <div className="xl:hidden text-[10px] text-stone-400 mt-0.5">
                          U: {formatDateTimeMountain(exp.updated_at)}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        <div className="font-semibold text-stone-900">
                          {formatCadFromCents(parseAmountToCents(String(exp.amount)))}
                        </div>
                        <div className="mt-1 flex justify-end">
                          <span className="inline-block max-w-[160px] truncate rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                            {exp.campaigns?.name ?? "General"}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 hidden xl:table-cell whitespace-nowrap text-[11px] text-stone-500">
                        <div>C: {formatDateTimeMountain(exp.created_at)}</div>
                        <div>U: {formatDateTimeMountain(exp.updated_at)}</div>
                      </td>
                      <td className="pl-2 pr-3 py-2.5">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openViewModal(exp)}
                            className="rounded border border-stone-300 px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            View
                          </button>
                          {canOperate && !exp.is_deleted && (
                            <button
                              type="button"
                              onClick={() => openEditModal(exp)}
                              className="rounded border border-amber-300 px-2 py-1 text-xs font-medium text-[#8B0000] hover:bg-amber-50"
                            >
                              Edit
                            </button>
                          )}
                          {isAdmin && !exp.is_deleted && (
                            <button
                              type="button"
                              onClick={() => void handleSoftDelete(exp)}
                              className="rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                            >
                              Archive
                            </button>
                          )}
                          {isAdmin && exp.is_deleted && (
                            <button
                              type="button"
                              onClick={() => void handleRestore(exp)}
                              className="rounded border border-emerald-300 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                            >
                              Restore
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Create / View / Edit Expense Modal */}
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
                  ? `View Expense ${editingExpense?.expense_code ?? ""}`
                  : editingExpense
                  ? `Edit Expense ${editingExpense.expense_code}`
                  : "Record New Expense"}
              </h3>
              <div className="flex items-center gap-3">
                {modalMode === "view" &&
                  canOperate &&
                  !editingExpense?.is_deleted && (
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

            {editingExpense && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-600">
                <span>
                  <strong className="text-stone-800">Created (MT):</strong>{" "}
                  {formatDateTimeMountain(editingExpense.created_at)}
                </span>
                <span>
                  <strong className="text-stone-800">Last Updated (MT):</strong>{" "}
                  {formatDateTimeMountain(editingExpense.updated_at)}
                </span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 min-w-0">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Expense Date *
                </label>
                <input
                  required
                  disabled={modalMode === "view"}
                  type="date"
                  max={new Date().toLocaleDateString("en-CA")}
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Amount ($) *
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  disabled={modalMode === "view"}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="150.00"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Category *
                </label>
                <select
                  required
                  disabled={modalMode === "view"}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Campaign / Fund *
                </label>
                <select
                  required
                  disabled={modalMode === "view"}
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                >
                  <option value="" disabled>
                    -- Select Campaign / General --
                  </option>
                  <option value="general">General / Unassigned</option>
                  {editingExpense?.campaign_id &&
                    !campaigns.some(
                      (c) => c.id === editingExpense.campaign_id
                    ) && (
                      <option value={editingExpense.campaign_id}>
                        {editingExpense.campaigns?.name ?? "Archived Campaign"}{" "}
                        (Archived)
                      </option>
                    )}
                  {campaigns
                    .filter(
                      (c) =>
                        c.status !== "draft" ||
                        c.id === editingExpense?.campaign_id
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Purpose / Description *
                </label>
                <input
                  required
                  maxLength={250}
                  disabled={modalMode === "view"}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g., Grocery supplies for Sunday Langar"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Vendor / Payee
                </label>
                <input
                  maxLength={150}
                  disabled={modalMode === "view"}
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="Optional vendor or payee name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Payment Method *
                </label>
                <select
                  disabled={modalMode === "view"}
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethod)
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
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
                  Bill / Transaction Reference
                </label>
                <input
                  disabled={modalMode === "view"}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="Invoice # or Cheque #"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Notes
                </label>
                <input
                  disabled={modalMode === "view"}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional internal note"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-600"
                />
              </div>
            </div>

            {(editingExpense || canOperate) && (
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Receipt / Proof Documents (Optional)
                </p>
                {editingExpense ? (
                  <>
                    {loadingAttachments ? (
                      <p className="text-xs text-stone-500">
                        Loading supporting documents...
                      </p>
                    ) : attachments.length === 0 ? (
                      <p className="text-xs text-stone-500">
                        No receipt or invoice uploaded yet.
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
                    {canOperate && !editingExpense.is_deleted && (
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                          <span>
                            {attachFile ? "Change File" : "Choose Proof File"}
                          </span>
                          <input
                            type="file"
                            accept="application/pdf,image/jpeg,image/png,image/webp"
                            onChange={(e) =>
                              setAttachFile(e.target.files?.[0] ?? null)
                            }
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
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#8B0000] shadow-sm hover:bg-amber-50 transition-colors">
                        <span>
                          {attachFile ? "Change Proof File" : "Upload Proof File"}
                        </span>
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            setAttachFile(e.target.files?.[0] ?? null)
                          }
                          className="sr-only"
                        />
                      </label>
                      <span className="text-xs text-stone-600 truncate max-w-[240px]">
                        {attachFile ? attachFile.name : "No file selected"}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Optional: attach a bill, invoice, or receipt (PDF, JPEG,
                      PNG, WebP) — it will upload when you save.
                    </p>
                  </div>
                )}
              </div>
            )}

            {editingExpense && canViewDeleted && (
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Audit Trail
                </p>
                {loadingAudit ? (
                  <p className="text-xs text-stone-500">Loading audit history...</p>
                ) : auditLogs.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No audit entries recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {auditLogs.map((log) => (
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
                  {canOperate && !editingExpense?.is_deleted && (
                    <button
                      type="button"
                      onClick={() => setModalMode("edit")}
                      className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C2410C]"
                    >
                      Edit Expense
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
                      : editingExpense
                      ? "Save Changes"
                      : "Save Expense"}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
