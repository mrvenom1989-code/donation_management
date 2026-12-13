import { describe, expect, it } from "vitest";
import { canCreateRole, hasPermission } from "@/lib/permissions/rbac";
import { generateReceiptPdf } from "@/modules/receipts/pdf";
import { toCsvBuffer } from "@/modules/reports/export-formats";
import { computeUtilizationSummary } from "@/modules/expenses/rules";

describe("Security & RBAC Regression Checks", () => {
  it("blocks Donation Manager from reading audit logs and managing super admins", () => {
    expect(hasPermission("donation_manager", "audit:read")).toBe(false);
    expect(hasPermission("donation_manager", "report:export")).toBe(false);
    expect(hasPermission("donation_manager", "donor:soft_delete")).toBe(false);
    expect(hasPermission("donation_manager", "expense:soft_delete")).toBe(false);
  });

  it("blocks Auditor from mutating operational records or notifications", () => {
    expect(hasPermission("auditor", "audit:read")).toBe(true);
    expect(hasPermission("auditor", "report:export")).toBe(true);
    expect(hasPermission("auditor", "donation_request:manage")).toBe(false);
    expect(hasPermission("auditor", "donation:update")).toBe(false);
    expect(hasPermission("auditor", "expense:create")).toBe(false);
  });

  it("prevents Administrator from creating Super Admin accounts", () => {
    expect(canCreateRole("administrator", "super_admin")).toBe(false);
    expect(canCreateRole("administrator", "administrator")).toBe(true);
    expect(canCreateRole("super_admin", "super_admin")).toBe(true);
  });
});

describe("CSV Formula Injection Protection", () => {
  it("neutralizes leading formula trigger characters (=, +, -, @) in CSV exports", () => {
    const csv = toCsvBuffer(
      [
        { key: "name", header: "Donor Name" },
        { key: "notes", header: "Notes" },
      ],
      [
        { name: "=CMD|' /C calc'!A0", notes: "+1-403-555-0100" },
        { name: "@SUM(1+1)", notes: "-100" },
        { name: "Normal Donor", notes: "Safe note" },
      ]
    ).toString("utf8");

    expect(csv).toContain("'=CMD|");
    expect(csv).toContain("'+1-403-555-0100");
    expect(csv).toContain("'@SUM(1+1)");
    expect(csv).toContain("'-100");
    expect(csv).toContain("Normal Donor,Safe note");
  });
});

describe("Dual Signatory Receipt PDF Regression", () => {
  it("generates a valid CRA receipt PDF with President & Treasurer signatories", async () => {
    const bytes = await generateReceiptPdf({
      receiptNumber: 1001,
      issueDate: "2026-12-12",
      placeOfIssue: "Lethbridge, Alberta",
      donationDate: "2026-12-12",
      donorName: "Regression Test Donor",
      donorAddress: "1500 Sixmileway South, Lethbridge, AB",
      amount: "250.00",
      advantageAmount: "25.00",
      paymentMethod: "cash",
      transactionReference: null,
      campaignName: "Temple Funds",
      paymentStatus: "verified",
      receiptStatus: "issued",
      secretarySignatory: { name: "Jane Doe", title: "President" },
      treasurerSignatory: { name: "John Smith", title: "Treasurer" },
    });

    const header = Buffer.from(bytes.slice(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(10000);
  });
});

describe("Expense Utilization Disambiguation", () => {
  it("disambiguates duplicate campaign names and marks archived campaigns", () => {
    const rows = computeUtilizationSummary(
      [
        {
          amount: "100.00",
          payment_status: "verified",
          campaign_id: "c-1",
          campaign_name: "Diwali Fund",
          campaign_slug: "diwali-2025",
          campaign_is_deleted: true,
        },
        {
          amount: "200.00",
          payment_status: "verified",
          campaign_id: "c-2",
          campaign_name: "Diwali Fund",
          campaign_slug: "diwali-2026",
          campaign_is_deleted: false,
        },
      ],
      []
    );
    expect(rows.map((r) => r.label)).toContain("Diwali Fund (diwali-2026)");
    expect(rows.map((r) => r.label)).toContain(
      "Diwali Fund (diwali-2025 · Archived)"
    );
  });
});
