import { describe, expect, it } from "vitest";
import { canCreateRole, hasPermission } from "@/lib/permissions/rbac";
import { generateReceiptPdf } from "@/modules/receipts/pdf";
import { toCsvBuffer } from "@/modules/reports/export-formats";
import { computeUtilizationSummary } from "@/modules/expenses/rules";
import { isAmountEligibleForReceipt } from "@/modules/receipts/rules";
import { formatPostalAddress } from "@/lib/utilities/donor-fields";

describe("Security & RBAC Regression Checks", () => {
  it("blocks Donation Manager from reading audit logs, reversing donations, and managing super admins", () => {
    expect(hasPermission("donation_manager", "audit:read")).toBe(false);
    expect(hasPermission("donation_manager", "report:export")).toBe(false);
    expect(hasPermission("donation_manager", "donor:soft_delete")).toBe(false);
    expect(hasPermission("donation_manager", "expense:soft_delete")).toBe(false);
    expect(hasPermission("donation_manager", "donation:reverse")).toBe(false);
    expect(hasPermission("administrator", "donation:reverse")).toBe(true);
    expect(hasPermission("super_admin", "donation:reverse")).toBe(true);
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

describe("Enhancements: Receipt Minimum, Campaign Manager Role & Structured Address", () => {
  it("only allows receipts for donations of $51.00 or more", () => {
    expect(isAmountEligibleForReceipt("50.00")).toBe(false);
    expect(isAmountEligibleForReceipt("50.99")).toBe(false);
    expect(isAmountEligibleForReceipt("51.00")).toBe(true);
    expect(isAmountEligibleForReceipt("140000.00")).toBe(true);
  });

  it("grants Campaign Manager Option B read-only access plus campaign/event management without audit/export/PDF", () => {
    expect(hasPermission("campaign_manager", "campaign:manage")).toBe(true);
    expect(hasPermission("campaign_manager", "donation:read_all")).toBe(true);
    expect(hasPermission("campaign_manager", "donor:read_all")).toBe(true);
    expect(hasPermission("campaign_manager", "expense:read_all")).toBe(true);
    expect(hasPermission("campaign_manager", "audit:read")).toBe(false);
    expect(hasPermission("campaign_manager", "report:export")).toBe(false);
    expect(hasPermission("campaign_manager", "receipt:download_pdf")).toBe(false);
    expect(hasPermission("campaign_manager", "donation:create")).toBe(false);
    expect(hasPermission("campaign_manager", "donor:update")).toBe(false);
    expect(hasPermission("campaign_manager", "receipt:issue")).toBe(false);
    expect(hasPermission("campaign_manager", "donation:reverse")).toBe(false);
    expect(canCreateRole("administrator", "campaign_manager")).toBe(true);
  });

  it("formats structured donor addresses cleanly with optional line 2", () => {
    expect(
      formatPostalAddress({
        address_line1: "240 Heritage Blvd West",
        address_line2: "Unit 6",
        city: "Lethbridge",
        province: "Alberta",
        postal_code: "t1k 7h3",
      })
    ).toBe("240 Heritage Blvd West, Unit 6, Lethbridge, Alberta T1K 7H3");

    expect(
      formatPostalAddress({
        address_line1: "1500 Sixmileway South",
        address_line2: "",
        city: "Lethbridge",
        province: "Alberta",
        postal_code: "T1K 8G2",
      })
    ).toBe("1500 Sixmileway South, Lethbridge, Alberta T1K 8G2");
  });

  it("appends totals row at the bottom of CSV exports", () => {
    const csv = toCsvBuffer(
      [
        { key: "ref", header: "Ref ID" },
        { key: "amount", header: "Amount ($)" },
      ],
      [
        { ref: "DN-1", amount: "100.00" },
        { ref: "DN-2", amount: "250.50" },
      ],
      { ref: "TOTAL", amount: "350.50" }
    ).toString("utf8");

    const lines = csv.split("\r\n");
    expect(lines[lines.length - 1]).toBe("TOTAL,350.50");
  });
});
