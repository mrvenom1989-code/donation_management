"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardAnalytics } from "@/modules/reports/analytics";

export function AdminAnalyticsSection() {
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/dashboard")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!active) return;
        if (!r.ok) {
          setError(j.error || "Unable to load analytics.");
          return;
        }
        setAnalytics(j.analytics);
      })
      .catch(() => {
        if (active) setError("Unable to load analytics.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200/80 bg-white p-5 text-xs text-stone-500">
        {error}
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="rounded-xl border border-amber-200/80 bg-white p-5 text-sm text-stone-500">
        Loading verified collection analytics...
      </div>
    );
  }

  return (
    <section className="space-y-5">
      {/* KPI Grid */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-emerald-700">
            Total Verified Collected
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {analytics.verifiedTotalFormatted}
          </p>
          <p className="text-xs text-stone-500">
            {analytics.verifiedCount} verified donations &middot;{" "}
            {analytics.uniqueVerifiedDonors} unique donors
          </p>
        </div>

        <div className="rounded-xl border border-amber-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-[#EA580C]">
            Today / This Month (MT)
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {analytics.todayVerifiedFormatted}
          </p>
          <p className="text-xs text-stone-500">
            Month: {analytics.monthVerifiedFormatted} &middot; Avg:{" "}
            {analytics.averageVerifiedFormatted}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-amber-800">
            Pending / Unverified
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {analytics.pendingTotalFormatted}
          </p>
          <p className="text-xs text-stone-500">
            {analytics.pendingCount} pending &middot; {analytics.failedCount}{" "}
            failed &middot; {analytics.reversedCount} reversed
          </p>
        </div>
      </div>

      {/* Compact, Aesthetic Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600 mb-3">
            Monthly Verified Collection ($)
          </h2>
          {analytics.monthlyTrend.length === 0 ? (
            <p className="text-xs text-stone-500 py-8 text-center">
              No verified donations recorded yet.
            </p>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.monthlyTrend}
                  margin={{ top: 22, right: 8, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f3e8d8"
                  />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={48} />
                  <Tooltip
                    cursor={{ fill: "rgba(234, 88, 12, 0.08)" }}
                    formatter={(value) => [`$${value}`, "Verified"]}
                  />
                  <Bar
                    dataKey="verifiedDollars"
                    name="Verified ($)"
                    fill="#EA580C"
                    maxBarSize={40}
                    radius={[6, 6, 0, 0]}
                  >
                    <LabelList
                      dataKey="verifiedDollars"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 700, fill: "#292524" }}
                      formatter={(val: unknown) =>
                        `$${Number(val ?? 0).toLocaleString("en-CA", {
                          maximumFractionDigits: 2,
                        })}`
                      }
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600 mb-3">
            Verified Collection by Payment Method ($)
          </h2>
          {analytics.paymentMethodBreakdown.length === 0 ? (
            <p className="text-xs text-stone-500 py-8 text-center">
              No verified donations recorded yet.
            </p>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.paymentMethodBreakdown}
                  margin={{ top: 22, right: 8, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f3e8d8"
                  />
                  <XAxis dataKey="method" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={48} />
                  <Tooltip
                    cursor={{ fill: "rgba(139, 0, 0, 0.06)" }}
                    formatter={(value) => [`$${value}`, "Verified"]}
                  />
                  <Bar
                    dataKey="verifiedDollars"
                    name="Verified ($)"
                    fill="#8B0000"
                    maxBarSize={40}
                    radius={[6, 6, 0, 0]}
                  >
                    <LabelList
                      dataKey="verifiedDollars"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 700, fill: "#292524" }}
                      formatter={(val: unknown) =>
                        `$${Number(val ?? 0).toLocaleString("en-CA", {
                          maximumFractionDigits: 2,
                        })}`
                      }
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
