import { describe, expect, it } from "vitest";
import {
  assertPermission,
  canCreateRole,
  hasPermission,
} from "@/lib/permissions/rbac";

describe("RBAC permissions", () => {
  it("denies access by default for null/undefined roles", () => {
    expect(hasPermission(null, "donation:read_all")).toBe(false);
    expect(hasPermission(undefined, "donor:create")).toBe(false);
    expect(() => assertPermission(null, "receipt:issue")).toThrow(/Forbidden/);
  });

  it("enforces Super Admin vs Administrator user-creation boundary", () => {
    expect(canCreateRole("super_admin", "super_admin")).toBe(true);
    expect(canCreateRole("administrator", "super_admin")).toBe(false);
    expect(canCreateRole("administrator", "administrator")).toBe(true);
    expect(canCreateRole("administrator", "donation_manager")).toBe(true);
    expect(canCreateRole("donation_manager", "administrator")).toBe(false);
    expect(canCreateRole("auditor", "donor")).toBe(false);
  });

  it("prevents Donation Manager from directly cancelling receipts or soft-deleting donors", () => {
    expect(hasPermission("donation_manager", "receipt:request_cancellation")).toBe(true);
    expect(hasPermission("donation_manager", "receipt:direct_cancel")).toBe(false);
    expect(hasPermission("donation_manager", "donor:soft_delete")).toBe(false);
    expect(hasPermission("donation_manager", "donation:verify")).toBe(true);
  });

  it("allows either Administrator or Super Admin to directly cancel or approve cancellations", () => {
    expect(hasPermission("administrator", "receipt:direct_cancel")).toBe(true);
    expect(hasPermission("administrator", "receipt:approve_cancellation")).toBe(true);
    expect(hasPermission("super_admin", "receipt:direct_cancel")).toBe(true);
    expect(hasPermission("super_admin", "receipt:approve_cancellation")).toBe(true);
  });

  it("keeps Auditor strictly read-only plus authorized exports and receipt PDFs", () => {
    expect(hasPermission("auditor", "audit:read")).toBe(true);
    expect(hasPermission("auditor", "report:export")).toBe(true);
    expect(hasPermission("auditor", "receipt:download_pdf")).toBe(true);
    expect(hasPermission("auditor", "donation:create")).toBe(false);
    expect(hasPermission("auditor", "donation:verify")).toBe(false);
    expect(hasPermission("auditor", "receipt:direct_cancel")).toBe(false);
  });

  it("enforces Campaign Manager Option B (read-only donations/donors/expenses, no audit/export/PDF)", () => {
    expect(hasPermission("campaign_manager", "campaign:manage")).toBe(true);
    expect(hasPermission("campaign_manager", "donation:read_all")).toBe(true);
    expect(hasPermission("campaign_manager", "donor:read_all")).toBe(true);
    expect(hasPermission("campaign_manager", "expense:read_all")).toBe(true);
    expect(hasPermission("campaign_manager", "audit:read")).toBe(false);
    expect(hasPermission("campaign_manager", "report:export")).toBe(false);
    expect(hasPermission("campaign_manager", "receipt:download_pdf")).toBe(false);
    expect(hasPermission("campaign_manager", "donation:reverse")).toBe(false);
  });
});
