"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { AdminAnalyticsSection } from "@/components/dashboard/AdminAnalyticsSection";

const REPORT_TYPES = [
  { value: "donation_register", label: "Donation Register" },
  { value: "donor_register", label: "Donor Register" },
  { value: "receipt_register", label: "Receipt Register (Includes Cancelled)" },
  { value: "campaign_report", label: "Campaign Collection Report" },
  { value: "expense_register", label: "Expense & Utilization Register" },
  { value: "financial_summary", label: "Financial Summary (Status Breakdown)" },
  { value: "pending_donations", label: "Pending Donations" },
  { value: "audit_trail", label: "Audit Trail" },
];

interface PreviewData {
  title: string;
  columns: Array<{ key: string; header: string }>;
  rows: Array<Record<string, unknown>>;
  totalRows: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
}

export default function AdminReportsHubPage() {
  const [reportType, setReportType] = useState("donation_register");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildParams = useCallback(
    (extra: Record<string, string>) => {
      const params = new URLSearchParams({ type: reportType, ...extra });
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (paymentStatus) params.set("paymentStatus", paymentStatus);
      if (paymentMethod) params.set("paymentMethod", paymentMethod);
      return params.toString();
    },
    [reportType, startDate, endDate, paymentStatus, paymentMethod]
  );

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(
      `/api/admin/reports/export?${buildParams({
        format: "json",
        preview: "true",
        page: String(page),
        pageSize: "50",
      })}`
    );
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      setError(json.error || "Unable to load report.");
      return;
    }
    setPreview(json as PreviewData);
  }, [buildParams, page]);

  useEffect(() => {
    setPage(1);
  }, [reportType, startDate, endDate, paymentStatus, paymentMethod]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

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

  return (
    <div className="min-h-screen bg-white">
      <AdminTopBar title="Reporting Hub & Exports" />

      <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-8">
        {/* Analytics KPIs & Charts moved from /admin */}
        <AdminAnalyticsSection />

        {/* Interactive Report Viewer & Export Controls */}
        <section className="min-w-0 rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-stone-900">
                Interactive Reporting Hub
              </h1>
              <p className="mt-1 text-xs text-stone-500">
                Preview, search, and filter live reports on-screen, then export
                the filtered dataset in CSV, XLSX, or PDF.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleExport("csv")}
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport("xlsx")}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-[#8B0000] hover:bg-amber-100"
              >
                Export XLSX
              </button>
              <button
                type="button"
                onClick={() => handleExport("pdf")}
                className="rounded-lg bg-[#EA580C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C]"
              >
                Export PDF
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Report Type
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs sm:text-sm"
              >
                {REPORT_TYPES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs sm:text-sm"
              >
                <option value="">All Statuses</option>
                <option value="verified">Verified</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="reversed">Reversed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs sm:text-sm"
              >
                <option value="">All Methods</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">E-Transfer / Bank</option>
                <option value="cheque">Cheque</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Quick Search
              </label>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter visible rows..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs sm:text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-stone-500">Loading report preview...</p>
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
                        <tr key={idx} className="hover:bg-amber-50/30">
                          {preview.columns.map((col) => (
                            <td
                              key={col.key}
                              className="px-3 py-2 whitespace-nowrap text-stone-700"
                            >
                              {row[col.key] == null ? "" : String(row[col.key])}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
