import type { AppRole } from "@/types/domain";

export interface AuditEventInput {
  actorId: string | null;
  actorRole: AppRole | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  previousValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  reason?: string | null;
  approvalRequestId?: string | null;
}

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|service_role|authorization|cookie)/i;

/**
 * Strips sensitive keys before persisting audit payloads.
 */
export function sanitizeAuditPayload(
  payload: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!payload) return null;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = "[REDACTED]";
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
