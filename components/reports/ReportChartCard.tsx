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

export interface ReportChartData {
  title: string;
  unit: "currency" | "count";
  color: string;
  data: Array<{ label: string; value: number }>;
}

export function ReportChartCard({ chart }: { chart: ReportChartData }) {
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 479px)").matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 479px)");
    const update = () => setIsNarrow(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <div className="min-w-0 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <h2 className="text-xs font-bold uppercase tracking-wider text-stone-600 mb-3">
        {chart.title}
      </h2>
      {chart.data.length === 0 ? (
        <p className="text-xs text-stone-400 py-10 text-center">
          No matching data for the selected filters.
        </p>
      ) : (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chart.data}
              margin={{ top: 22, right: 10, left: 4, bottom: chart.data.length > 4 ? 18 : 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#f3e8d8"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10 }}
                interval={0}
                tickFormatter={(v: unknown) => {
                  const s = String(v ?? "");
                  return s.length > 14 ? `${s.slice(0, 12)}…` : s;
                }}
                angle={chart.data.length > 4 ? -20 : 0}
                textAnchor={chart.data.length > 4 ? "end" : "middle"}
                height={chart.data.length > 4 ? 56 : 28}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                width={chart.unit === "currency" ? 56 : 36}
                allowDecimals={chart.unit === "currency"}
              />
              <Tooltip
                cursor={{ fill: "rgba(234, 88, 12, 0.06)" }}
                formatter={(val) =>
                  chart.unit === "currency"
                    ? [`$${Number(val).toFixed(2)}`, "Amount"]
                    : [Number(val), "Count"]
                }
              />
              <Bar
                dataKey="value"
                fill={chart.color}
                maxBarSize={44}
                radius={[6, 6, 0, 0]}
              >
                {!isNarrow && (
                  <LabelList
                    dataKey="value"
                    position="top"
                    style={{ fontSize: 10, fontWeight: 700, fill: "#292524" }}
                    formatter={(val: unknown) => {
                      const n = Number(val ?? 0);
                      if (chart.unit === "currency") {
                        return n.toLocaleString("en-CA", {
                          style: "currency",
                          currency: "CAD",
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        });
                      }
                      return String(n);
                    }}
                  />
                )}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
