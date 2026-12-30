"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import type { ReportChartData } from "@/components/reports/ReportChartCard";
import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";

const ReportChartCard = dynamic(
  () =>
    import("@/components/reports/ReportChartCard").then((m) => m.ReportChartCard),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="h-3 w-40 rounded bg-stone-200 animate-pulse mb-3" />
        <div className="h-52 w-full rounded bg-stone-100 animate-pulse" />
      </div>
    ),
  }
);

const REPORT_TABS = [
  { value: "donation_register", label: "Donations", fullLabel: "Donation Register" },
  { value: "campaign_report", label: "Campaigns", fullLabel: "Campaign Collection Report" },
  { value: "receipt_register", label: "Receipts", fullLabel: "Receipt Register" },
  { value: "expense_register", label: "Expenses", fullLabel: "Expense & Utilization Register" },
  { value: "financial_summary", label: "Summary", fullLabel: "Financial Summary" },
  { value: "pending_donations", label: "Pending", fullLabel: "Pending Donations" },
  { value: "donor_register", label: "Donors", fullLabel: "Donor Register" },
  { value: "audit_trail", label: "Audit Trail", fullLabel: "Audit Trail" },
] as const;

interface CampaignOption {
  id: string;
  name: string;
  slug?: string;
  status: string;
  is_deleted?: boolean;
}

const MONEY_COL_KEYS = new Set([
  "amount",
  "verified_amount",
  "target_amount",
  "total_amount",
  "requested_amount",
  "advantage_amount",
]);

function formatReportCell(key: string, val: unknown): string {
  if (val == null || val === "") return "";
  const raw = String(val);
  if (MONEY_COL_KEYS.has(key) && /^-?\d+(\.\d+)?$/.test(raw.trim())) {
    try {
      return formatCadFromCents(parseAmountToCents(raw.trim()));
    } catch {
      return raw;
    }
  }
  return raw;
}

interface ReportSummary {
  recordCount: number;
  totalLabel: string;
  totalAmount: string;
  secondaryLabel?: string;
  secondaryValue?: string;
  numericColumnKey?: string;
}

const CAMPAIGN_GROUP_OPTIONS = [
  { value: "campaign", label: "By Campaign" },
  { value: "payment_method", label: "By Payment Mode" },
  { value: "campaign_method", label: "Campaign × Payment Mode" },
  { value: "amount_tier", label: "By Gift Size" },
  { value: "status", label: "By Payment Status" },
] as const;

interface BreakdownCard {
  key: string;
  title: string;
  subtitle: string;
  items: Array<{
    label: string;
    count: number;
    totalFormatted: string;
    sharePct: number;
  }>;
}

interface PreviewData {
  title: string;
  columns: Array<{ key: string; header: string }>;
  rows: Array<Record<string, unknown>>;
  totalsRow?: Record<string, unknown> | null;
  summary?: ReportSummary | null;
  breakdowns?: BreakdownCard[] | null;
  charts?: ReportChartData[] | null;
  totalRows: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
}

function getDatePreset(preset: "this_month" | "ytd" | "l90d" | "l30d" | "all") {
  if (preset === "all") return { start: "", end: "" };
  const now = new Date();
  const fmt = (d: Date) => d.toLocaleDateString("en-CA");
  const end = fmt(now);
  if (preset === "this_month") {
    const start = fmt(new Date(now.getFullYear(), now.getMonth(), 1));
    return { start, end };
  }
  if (preset === "ytd") {
    const start = fmt(new Date(now.getFullYear(), 0, 1));
    return { start, end };
  }
  const days = preset === "l90d" ? 90 : 30;
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - days);
  return { start: fmt(startDate), end };
}

interface FilterValues {
  startDate: string;
  endDate: string;
  campaignId: string;
  minAmount: string;
  maxAmount: string;
  paymentStatus: string;
  paymentMethod: string;
}

const EMPTY_FILTERS: FilterValues = {
  startDate: "",
  endDate: "",
  campaignId: "",
  minAmount: "",
  maxAmount: "",
  paymentStatus: "",
  paymentMethod: "",
};

export default function AdminReportsHubPage() {
  const [reportType, setReportType] = useState("donation_register");
  const [activePreset, setActivePreset] = useState<string>("all");
  // Draft inputs (edited freely without firing API requests on every keystroke)
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  // Applied filters sent to the API
  const [appliedFilters, setAppliedFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [campaignGroupBy, setCampaignGroupBy] = useState<string>("campaign");
  const [search, setSearch] = useState("");
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([]);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const loadedCampaignsRef = useRef(false);

  const supportsAmountRange =
    reportType !== "donor_register" && reportType !== "audit_trail";
  const supportsCampaignFilter =
    reportType !== "donor_register" && reportType !== "audit_trail";
  const supportsMethodFilter =
    reportType !== "donor_register" && reportType !== "audit_trail";
  const supportsStatusFilter =
    reportType === "donation_register" || reportType === "receipt_register";

  const buildParams = useCallback(
    (extra: Record<string, string>, filters: FilterValues = appliedFilters) => {
      const params = new URLSearchParams({ type: reportType, ...extra });
      if (filters.startDate) params.set("startDate", filters.startDate);
      if (filters.endDate) params.set("endDate", filters.endDate);
      if (supportsCampaignFilter && filters.campaignId) {
        params.set("campaignId", filters.campaignId);
      }
      if (supportsAmountRange && filters.minAmount.trim()) {
        params.set("minAmount", filters.minAmount.trim());
      }
      if (supportsAmountRange && filters.maxAmount.trim()) {
        params.set("maxAmount", filters.maxAmount.trim());
      }
      if (supportsStatusFilter && filters.paymentStatus) {
        params.set("paymentStatus", filters.paymentStatus);
      }
      if (supportsMethodFilter && filters.paymentMethod) {
        params.set("paymentMethod", filters.paymentMethod);
      }
      if (reportType === "campaign_report" && campaignGroupBy) {
        params.set("groupBy", campaignGroupBy);
      }
      return params.toString();
    },
    [
      reportType,
      appliedFilters,
      campaignGroupBy,
      supportsCampaignFilter,
      supportsAmountRange,
      supportsStatusFilter,
      supportsMethodFilter,
    ]
  );

  const loadPreview = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const extra: Record<string, string> = {
          format: "json",
          preview: "true",
          page: String(page),
          pageSize: "50",
        };
        if (!loadedCampaignsRef.current) {
          extra.includeCampaigns = "true";
        }
        const res = await fetch(
          `/api/admin/reports/export?${buildParams(extra)}`,
          { signal }
        );
        const json = await res.json().catch(() => ({}));
        if (signal?.aborted) return;
        setLoading(false);
        if (!res.ok) {
          if (res.status === 403) {
            setForbidden(true);
            setPreview(null);
          }
          setError(json.error || "Unable to load report.");
          return;
        }
        setForbidden(false);
        if (Array.isArray(json.campaigns)) {
          setCampaigns(json.campaigns);
          loadedCampaignsRef.current = true;
        }
        setPreview(json as PreviewData);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setLoading(false);
        setError("Unable to load report.");
      }
    },
    [buildParams, page]
  );

  useEffect(() => {
    setPage(1);
  }, [reportType, appliedFilters, campaignGroupBy]);

  useEffect(() => {
    const controller = new AbortController();
    void loadPreview(controller.signal);
    return () => controller.abort();
  }, [loadPreview]);

  function handleApplyFilters() {
    setError(null);
    if (startDate && endDate && endDate < startDate) {
      setError("To Date cannot be earlier than From Date.");
      return;
    }
    if (supportsAmountRange && minAmount.trim() && maxAmount.trim()) {
      try {
        const minC = parseAmountToCents(minAmount.trim());
        const maxC = parseAmountToCents(maxAmount.trim());
        if (minC > maxC) {
          setError("Minimum amount cannot be greater than maximum amount.");
          return;
        }
      } catch {
        setError("Please enter valid numeric values for Min and Max Amount.");
        return;
      }
    }
    setPage(1);
    setAppliedFilters({
      startDate,
      endDate,
      campaignId,
      minAmount,
      maxAmount,
      paymentStatus,
      paymentMethod,
    });
  }

  function applyPreset(preset: "this_month" | "ytd" | "l90d" | "l30d" | "all") {
    const range = getDatePreset(preset);
    setActivePreset(preset);
    setStartDate(range.start);
    setEndDate(range.end);
    setError(null);
    setPage(1);
    setAppliedFilters((prev) => ({
      ...prev,
      startDate: range.start,
      endDate: range.end,
    }));
  }

  function resetFilters() {
    setActivePreset("all");
    setStartDate("");
    setEndDate("");
    setCampaignId("");
    setMinAmount("");
    setMaxAmount("");
    setPaymentStatus("");
    setPaymentMethod("");
    setSearch("");
    setError(null);
    setPage(1);
    setAppliedFilters(EMPTY_FILTERS);
  }

  const hasUnappliedChanges =
    startDate !== appliedFilters.startDate ||
    endDate !== appliedFilters.endDate ||
    campaignId !== appliedFilters.campaignId ||
    minAmount !== appliedFilters.minAmount ||
    maxAmount !== appliedFilters.maxAmount ||
    paymentStatus !== appliedFilters.paymentStatus ||
    paymentMethod !== appliedFilters.paymentMethod;

  function handleExport(format: "csv" | "xlsx" | "pdf") {
    window.location.href = `/api/admin/reports/export?${buildParams({ format })}`;
  }

  const filteredRows = (preview?.rows ?? []).filter((row) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return Object.values(row).some((v) =>
      String(v ?? "")
        .toLowerCase()
        .includes(q)
    );
  });

  // When Quick Search narrows visible rows, show an accurate visible-subset total alongside full report total
  const numericKey = preview?.summary?.numericColumnKey;
  const searchActive = Boolean(search.trim());
  const visibleNumericTotalFormatted = (() => {
    if (!numericKey || !searchActive) return null;
    let sumCents = 0;
    for (const r of filteredRows) {
      if (reportType === "receipt_register" && r.status === "cancelled") continue;
      const val = r[numericKey];
      if (val == null || val === "" || val === "—") continue;
      try {
        sumCents += parseAmountToCents(String(val));
      } catch {
        // skip non-numeric
      }
    }
    return formatCadFromCents(sumCents);
  })();

  const activeCampaignLabel =
    appliedFilters.campaignId === "general"
      ? "General / Unassigned"
      : appliedFilters.campaignId
      ? campaigns.find((c) => c.id === appliedFilters.campaignId)?.name ??
        "Selected Campaign"
      : "All Campaigns";

  const amountRangeLabel =
    appliedFilters.minAmount || appliedFilters.maxAmount
      ? `$${appliedFilters.minAmount || "0"} – ${
          appliedFilters.maxAmount ? `$${appliedFilters.maxAmount}` : "No Max"
        }`
      : "Any Amount";

  const activeTabMeta = REPORT_TABS.find((t) => t.value === reportType);

  if (forbidden) {
    return (
      <div className="min-h-screen bg-stone-50/60">
        <AdminTopBar title="Reporting Hub & Exports" />
        <main className="mx-auto max-w-4xl p-4 sm:p-6">
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-white p-6 sm:p-8 shadow-sm space-y-2"
          >
            <h1 className="text-lg font-bold text-stone-900">
              Access Restricted
            </h1>
            <p className="text-sm text-red-700">
              {error || "You do not have permission to view or export reports."}
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50/60">
      <AdminTopBar title="Reporting Hub & Exports" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
        {/* Scorecard-inspired Tabbed Report Control Bar */}
        <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 shadow-sm space-y-5">
          {/* Header & Export Actions */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-stone-900">
                Interactive Reporting Hub
              </h1>
              <p className="mt-1 text-xs text-stone-500">
                Switch report tabs, filter by date, campaign, or amount range,
                and export the filtered totals in CSV, XLSX, or PDF.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleExport("csv")}
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport("xlsx")}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#8B0000] hover:bg-amber-100 transition-colors"
              >
                Export XLSX
              </button>
              <button
                type="button"
                onClick={() => handleExport("pdf")}
                className="rounded-lg bg-[#EA580C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C2410C] shadow-sm transition-colors"
              >
                Export PDF
              </button>
            </div>
          </div>

          {/* Horizontal Scrollable Report Tabs (inspired by Franchise Scorecard tabs-nav) */}
          <nav
            aria-label="Report categories"
            className="flex gap-1.5 overflow-x-auto rounded-xl border border-stone-200 bg-stone-50 p-1.5"
          >
            {REPORT_TABS.map((tab) => {
              const active = reportType === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setReportType(tab.value)}
                  className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? "bg-[#8B0000] text-white shadow-sm"
                      : "text-stone-600 hover:bg-white hover:text-stone-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Date Preset Pills + Filter Controls */}
          <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mr-1">
                  Quick Range:
                </span>
                {(
                  [
                    ["this_month", "This Month"],
                    ["ytd", "YTD"],
                    ["l90d", "Last 90d"],
                    ["l30d", "Last 30d"],
                    ["all", "All Time"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors ${
                      activePreset === key
                        ? "border-[#EA580C] bg-[#EA580C] text-white"
                        : "border-stone-300 bg-white text-stone-600 hover:border-amber-300 hover:text-stone-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-[#8B0000] hover:underline"
              >
                Reset Filters
              </button>
            </div>

            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setActivePreset("custom");
                    setStartDate(e.target.value);
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setActivePreset("custom");
                    setEndDate(e.target.value);
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              {supportsCampaignFilter && (
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Campaign / Fund
                  </label>
                  <select
                    value={campaignId}
                    onChange={(e) => setCampaignId(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">All Campaigns</option>
                    <option value="general">General / Unassigned</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.is_deleted
                          ? ` (Archived${c.slug ? ` · ${c.slug}` : ""})`
                          : c.status === "draft"
                          ? " (Draft)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Quick Search
                </label>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter current page..."
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                />
              </div>

              {supportsAmountRange && (
                <>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Min Amount ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      value={minAmount}
                      onChange={(e) => setMinAmount(e.target.value)}
                      placeholder="e.g. 50.00"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Max Amount ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      value={maxAmount}
                      onChange={(e) => setMaxAmount(e.target.value)}
                      placeholder="e.g. 1000.00"
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                </>
              )}

              {supportsStatusFilter && (
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">All Statuses</option>
                    <option value="verified">Verified</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                    <option value="reversed">Reversed</option>
                  </select>
                </div>
              )}

              {supportsMethodFilter && (
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">All Methods</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">E-Transfer / Bank</option>
                    <option value="cheque">Cheque</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1 border-t border-stone-200/70">
              {hasUnappliedChanges && (
                <span className="text-xs font-medium text-amber-700">
                  Filter changes pending — click Apply Filters to refresh report.
                </span>
              )}
              <button
                type="button"
                onClick={handleApplyFilters}
                disabled={loading}
                className="rounded-lg bg-[#8B0000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B0000] shadow-sm disabled:opacity-50 transition-colors"
              >
                {loading ? "Applying..." : "Apply Filters"}
              </button>
            </div>
          </div>

          {/* Group By Selector for Campaign Reporting */}
          {reportType === "campaign_report" && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B0000] mr-1">
                Group By:
              </span>
              {CAMPAIGN_GROUP_OPTIONS.map((opt) => {
                const active = campaignGroupBy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCampaignGroupBy(opt.value)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      active
                        ? "border-[#8B0000] bg-[#8B0000] text-white shadow-sm"
                        : "border-amber-200 bg-white text-stone-700 hover:bg-amber-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scorecard-inspired KPI Summary Strip for Filtered Report */}
          {preview?.summary && (
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0 rounded-xl border border-stone-200 border-t-4 border-t-[#8B0000] bg-white p-3.5 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  {preview.summary.totalLabel}
                </p>
                <p className="mt-1 text-xl font-bold text-stone-900">
                  {visibleNumericTotalFormatted ?? preview.summary.totalAmount}
                </p>
                {visibleNumericTotalFormatted && (
                  <p className="mt-0.5 text-[11px] text-stone-500">
                    Full filtered: {preview.summary.totalAmount}
                  </p>
                )}
              </div>
              <div className="min-w-0 rounded-xl border border-stone-200 border-t-4 border-t-[#EA580C] bg-white p-3.5 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  Matching Records
                </p>
                <p className="mt-1 text-xl font-bold text-stone-900">
                  {searchActive ? filteredRows.length : preview.summary.recordCount}
                </p>
                <p className="mt-0.5 text-[11px] text-stone-500 truncate">
                  {activeTabMeta?.fullLabel}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-stone-200 border-t-4 border-t-emerald-600 bg-white p-3.5 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  {preview.summary.secondaryLabel ?? "Campaign Scope"}
                </p>
                <p className="mt-1 text-lg font-bold text-stone-900 truncate">
                  {preview.summary.secondaryValue ?? activeCampaignLabel}
                </p>
                {preview.summary.secondaryLabel && supportsCampaignFilter && (
                  <p className="mt-0.5 text-[11px] text-stone-500 truncate">
                    {activeCampaignLabel}
                  </p>
                )}
              </div>
              <div className="min-w-0 rounded-xl border border-stone-200 border-t-4 border-t-amber-500 bg-white p-3.5 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                  Active Filters
                </p>
                <p className="mt-1 text-sm font-bold text-stone-800 truncate">
                  {appliedFilters.startDate || appliedFilters.endDate
                    ? `${appliedFilters.startDate || "Start"} → ${
                        appliedFilters.endDate || "Today"
                      }`
                    : "All Dates"}
                </p>
                <p className="mt-0.5 text-[11px] text-stone-500 truncate">
                  {supportsAmountRange ? amountRangeLabel : "No Amount Filter"}
                </p>
              </div>
            </div>
          )}

          {preview?.charts && preview.charts.length > 0 && (
            <div
              className={`grid gap-4 ${
                preview.charts.length > 1 ? "lg:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {preview.charts.map((chart) => (
                <ReportChartCard key={chart.title} chart={chart} />
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-stone-500 py-6 text-center">
              Loading report preview...
            </p>
          ) : preview ? (
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                <span>
                  Showing {filteredRows.length} of {preview.totalRows} row(s)
                  {(preview.totalPages ?? 1) > 1
                    ? ` · Page ${preview.page ?? page} of ${preview.totalPages}`
                    : ""}
                </span>
                {(preview.totalPages ?? 1) > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={(preview.page ?? page) <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded border border-stone-300 bg-white px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={(preview.page ?? page) >= (preview.totalPages ?? 1)}
                      onClick={() =>
                        setPage((p) =>
                          Math.min(preview.totalPages ?? p + 1, p + 1)
                        )
                      }
                      className="rounded border border-stone-300 bg-white px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="min-w-full divide-y divide-stone-200 text-xs sm:text-sm">
                  <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase text-stone-600">
                    <tr>
                      {preview.columns.map((col) => (
                        <th key={col.key} className="px-3 py-2.5 whitespace-nowrap">
                          {col.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={preview.columns.length}
                          className="px-3 py-6 text-center text-stone-500"
                        >
                          No matching rows.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-amber-50/30 align-top">
                          {preview.columns.map((col) => {
                            const isWrapCol =
                              col.key === "details" ||
                              col.key === "reason" ||
                              col.key === "cancellation_reason" ||
                              col.key === "purpose" ||
                              col.key === "notes" ||
                              col.key === "address" ||
                              col.key === "campaign" ||
                              col.key === "donor_name";
                            return (
                              <td
                                key={col.key}
                                className={`px-3 py-2 text-stone-700 ${
                                  isWrapCol
                                    ? "min-w-[140px] max-w-[260px] break-words"
                                    : "whitespace-nowrap"
                                } ${
                                  MONEY_COL_KEYS.has(col.key) ? "text-right font-medium" : ""
                                }`}
                              >
                                {formatReportCell(col.key, row[col.key])}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                  {preview.totalsRow && (
                    <tfoot className="bg-amber-50 border-t-2 border-amber-300">
                      <tr>
                        {preview.columns.map((col) => {
                          const cellVal =
                            visibleNumericTotalFormatted &&
                            col.key === numericKey
                              ? visibleNumericTotalFormatted
                              : preview.totalsRow?.[col.key];
                          return (
                            <td
                              key={col.key}
                              className={`px-3 py-2.5 whitespace-nowrap font-bold text-stone-900 ${
                                MONEY_COL_KEYS.has(col.key) ? "text-right" : ""
                              }`}
                            >
                              {formatReportCell(col.key, cellVal)}
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              {searchActive && (preview.totalPages ?? 1) > 1 && (
                <p className="text-[11px] text-stone-500">
                  Quick Search filters only the currently loaded page. Use the
                  server filters above (date, campaign, amount range, method,
                  status) to filter and export the complete dataset.
                </p>
              )}

              {/* Grouped Breakdown Cards for Campaign Reporting */}
              {reportType === "campaign_report" &&
                preview.breakdowns &&
                preview.breakdowns.length > 0 && (
                  <div className="pt-4 grid gap-4 grid-cols-1 md:grid-cols-3">
                    {preview.breakdowns.map((card) => (
                      <div
                        key={card.key}
                        className="min-w-0 rounded-xl border border-stone-200 bg-stone-50/40 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800">
                              {card.title}
                            </h3>
                            <p className="text-[11px] text-stone-500">
                              {card.subtitle}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCampaignGroupBy(card.key)}
                            className="text-[11px] font-semibold text-[#EA580C] hover:underline shrink-0"
                          >
                            View table →
                          </button>
                        </div>

                        {card.items.length === 0 ? (
                          <p className="text-xs text-stone-400">
                            No matching donations.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {card.items.map((item) => (
                              <div key={item.label} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-stone-700 truncate">
                                    {item.label}{" "}
                                    <span className="text-[11px] text-stone-400">
                                      ({item.count})
                                    </span>
                                  </span>
                                  <span className="font-semibold text-stone-900 whitespace-nowrap">
                                    {item.totalFormatted}{" "}
                                    <span className="text-[10px] font-normal text-stone-500">
                                      {item.sharePct.toFixed(1)}%
                                    </span>
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#8B0000] to-[#EA580C]"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, item.sharePct))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
