import type { AppRole } from "@/types/domain";

export type PermissionAction =
  | "donor:create"
  | "donor:read_all"
  | "donor:update"
  | "donor:soft_delete"
  | "donor:restore"
  | "donation:create"
  | "donation:read_all"
  | "donation:update"
  | "donation:verify"
  | "donation:reverse"
  | "donation_request:read_all"
  | "donation_request:manage"
  | "campaign:read_all"
  | "campaign:manage"
  | "expense:read_all"
  | "expense:create"
  | "expense:update"
  | "expense:soft_delete"
  | "expense:restore"
  | "receipt:issue"
  | "receipt:download_pdf"
  | "receipt:send_email"
  | "receipt:issue_duplicate"
  | "receipt:direct_cancel"
  | "receipt:request_cancellation"
  | "receipt:approve_cancellation"
  | "audit:read"
  | "report:export"
  | "user:manage_operational"
  | "user:manage_super_admin"
  | "backup:oversee";

const ROLE_PERMISSIONS: Record<AppRole, ReadonlySet<PermissionAction>> = {
  super_admin: new Set<PermissionAction>([
    "donor:create",
    "donor:read_all",
    "donor:update",
    "donor:soft_delete",
    "donor:restore",
    "donation:create",
    "donation:read_all",
    "donation:update",
    "donation:verify",
    "donation:reverse",
    "donation_request:read_all",
    "donation_request:manage",
    "campaign:read_all",
    "campaign:manage",
    "expense:read_all",
    "expense:create",
    "expense:update",
    "expense:soft_delete",
    "expense:restore",
    "receipt:issue",
    "receipt:download_pdf",
    "receipt:send_email",
    "receipt:issue_duplicate",
    "receipt:direct_cancel",
    "receipt:request_cancellation",
    "receipt:approve_cancellation",
    "audit:read",
    "report:export",
    "user:manage_operational",
    "user:manage_super_admin",
    "backup:oversee",
  ]),
  administrator: new Set<PermissionAction>([
    "donor:create",
    "donor:read_all",
    "donor:update",
    "donor:soft_delete",
    "donor:restore",
    "donation:create",
    "donation:read_all",
    "donation:update",
    "donation:verify",
    "donation:reverse",
    "donation_request:read_all",
    "donation_request:manage",
    "campaign:read_all",
    "campaign:manage",
    "expense:read_all",
    "expense:create",
    "expense:update",
    "expense:soft_delete",
    "expense:restore",
    "receipt:issue",
    "receipt:download_pdf",
    "receipt:send_email",
    "receipt:issue_duplicate",
    "receipt:direct_cancel",
    "receipt:request_cancellation",
    "receipt:approve_cancellation",
    "audit:read",
    "report:export",
    "user:manage_operational",
  ]),
  donation_manager: new Set<PermissionAction>([
    "donor:create",
    "donor:read_all",
    "donor:update",
    "donation:create",
    "donation:read_all",
    "donation:update",
    "donation:verify",
    "donation_request:read_all",
    "donation_request:manage",
    "campaign:read_all",
    "expense:read_all",
    "expense:create",
    "expense:update",
    "receipt:issue",
    "receipt:download_pdf",
    "receipt:send_email",
    "receipt:issue_duplicate",
    "receipt:request_cancellation",
  ]),
  campaign_manager: new Set<PermissionAction>([
    "donor:read_all",
    "donation:read_all",
    "donation_request:read_all",
    "campaign:read_all",
    "campaign:manage",
    "expense:read_all",
  ]),
  auditor: new Set<PermissionAction>([
    "donor:read_all",
    "donation:read_all",
    "donation_request:read_all",
    "campaign:read_all",
    "expense:read_all",
    "receipt:download_pdf",
    "audit:read",
    "report:export",
  ]),
  donor: new Set<PermissionAction>([]),
};

export function hasPermission(
  role: AppRole | null | undefined,
  action: PermissionAction
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function assertPermission(
  role: AppRole | null | undefined,
  action: PermissionAction
): void {
  if (!hasPermission(role, action)) {
    throw new Error(
      "Forbidden: you do not have permission to perform this action."
    );
  }
}

export function canCreateRole(
  actorRole: AppRole | null | undefined,
  targetRole: AppRole
): boolean {
  if (!actorRole) return false;
  if (actorRole === "super_admin") return true;
  if (actorRole === "administrator") {
    return (
      targetRole === "administrator" ||
      targetRole === "donation_manager" ||
      targetRole === "campaign_manager" ||
      targetRole === "auditor" ||
      targetRole === "donor"
    );
  }
  return false;
}

export function isStaffRole(role: AppRole | null | undefined): boolean {
  return (
    role === "super_admin" ||
    role === "administrator" ||
    role === "donation_manager" ||
    role === "campaign_manager" ||
    role === "auditor"
  );
}
