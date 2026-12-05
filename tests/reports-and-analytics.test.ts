import { describe, expect, it } from "vitest";
import { computeDashboardAnalytics } from "@/modules/reports/analytics";
import {
  toCsvBuffer,
  toPdfBuffer,
  toXlsxBuffer,
} from "@/modules/reports/export-formats";

describe("Dashboard analytics & export formats", () => {
  it("excludes pending/failed/reversed/deleted from verified KPIs", () => {
    const analytics = computeDashboardAnalytics(
      [
        {
          donor_id: "d1",
          amount: "200.00",
          donation_date: "2026-12-05",
          payment_method: "cash",
          payment_status: "verified",
          is_deleted: false,
          campaign_name: "Temple Fund",
        },
        {
          donor_id: "d1",
          amount: "100.00",
          donation_date: "2026-12-01",
          payment_method: "bank_transfer",
          payment_status: "verified",
          is_deleted: false,
          campaign_name: "Temple Fund",
        },
        {
          donor_id: "d2",
          amount: "500.00",
          donation_date: "2026-12-05",
          payment_method: "cheque",
          payment_status: "pending",
          is_deleted: false,
        },
        {
          donor_id: "d3",
          amount: "999.00",
          donation_date: "2026-12-05",
          payment_method: "cash",
          payment_status: "verified",
          is_deleted: true,
        },
      ],
      new Date("2026-12-05T18:00:00Z")
    );

    expect(analytics.verifiedCount).toBe(2);
    expect(analytics.verifiedTotalFormatted).toBe("$300.00");
    expect(analytics.uniqueVerifiedDonors).toBe(1);
    expect(analytics.todayVerifiedFormatted).toBe("$200.00");
    expect(analytics.monthVerifiedFormatted).toBe("$300.00");
    expect(analytics.pendingCount).toBe(1);
    expect(analytics.pendingTotalFormatted).toBe("$500.00");
  });

  it("generates valid CSV, XLSX, and PDF export buffers", async () => {
    const cols = [
      { key: "id", header: "ID", width: 12 },
      { key: "name", header: "Name", width: 20 },
    ];
    const rows = [{ id: "1001", name: 'Asha "Patel"' }];

    const csv = toCsvBuffer(cols, rows).toString("utf8");
    expect(csv).toContain('"Asha ""Patel"""');

    const xlsx = await toXlsxBuffer("Test", "Title", cols, rows);
    expect(xlsx.byteLength).toBeGreaterThan(500);

    const pdf = await toPdfBuffer("Title", "Sub", cols, rows);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
  });
});
