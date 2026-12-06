import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/permissions/rbac";
import {
  computeUtilizationSummary,
  summarizeExpenses,
} from "@/modules/expenses/rules";

describe("Expenses RBAC permissions", () => {
  it("allows Donation Manager to create and update expenses but not soft-delete", () => {
    expect(hasPermission("donation_manager", "expense:read_all")).toBe(true);
    expect(hasPermission("donation_manager", "expense:create")).toBe(true);
    expect(hasPermission("donation_manager", "expense:update")).toBe(true);
    expect(hasPermission("donation_manager", "expense:soft_delete")).toBe(false);
    expect(hasPermission("donation_manager", "expense:restore")).toBe(false);
  });

  it("allows Administrator and Super Admin full expense control, Auditor read-only, and Donor none", () => {
    expect(hasPermission("administrator", "expense:soft_delete")).toBe(true);
    expect(hasPermission("super_admin", "expense:restore")).toBe(true);
    expect(hasPermission("auditor", "expense:read_all")).toBe(true);
    expect(hasPermission("auditor", "expense:create")).toBe(false);
    expect(hasPermission("donor", "expense:read_all")).toBe(false);
  });
});

describe("Expense summaries & fund utilization", () => {
  it("aggregates active expenses by category using integer cents", () => {
    const summary = summarizeExpenses([
      { amount: "120.50", category: "Langar / Prasad", campaign_id: null },
      { amount: "79.50", category: "Langar / Prasad", campaign_id: "c1" },
      { amount: "50.00", category: "Utilities", campaign_id: null },
      {
        amount: "999.00",
        category: "Utilities",
        campaign_id: null,
        is_deleted: true,
      },
    ]);

    expect(summary.totalCents).toBe(25000);
    expect(summary.totalFormatted).toBe("$250.00");
    expect(summary.count).toBe(3);
    expect(summary.byCategory[0]).toMatchObject({
      category: "Langar / Prasad",
      totalCents: 20000,
      totalFormatted: "$200.00",
      count: 2,
    });
  });

  it("computes campaign and general utilization keeping verified donations and expenses distinct", () => {
    const rows = computeUtilizationSummary(
      [
        {
          amount: "500.00",
          payment_status: "verified",
          campaign_id: "c1",
          campaign_name: "Temple Funds",
        },
        {
          amount: "200.00",
          payment_status: "pending",
          campaign_id: "c1",
          campaign_name: "Temple Funds",
        },
        {
          amount: "100.00",
          payment_status: "verified",
          campaign_id: null,
        },
      ],
      [
        {
          amount: "150.25",
          category: "Building & Maintenance",
          campaign_id: "c1",
          campaign_name: "Temple Funds",
        },
        {
          amount: "40.00",
          category: "Utilities",
          campaign_id: null,
        },
      ]
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      campaignId: "c1",
      label: "Temple Funds",
      verifiedDonationsCents: 50000,
      expensesCents: 15025,
    });
    expect(rows[1]).toMatchObject({
      campaignId: null,
      label: "General / Unassigned",
      verifiedDonationsCents: 10000,
      expensesCents: 4000,
    });
  });
});
