import { assertPermission, hasPermission } from "@/lib/permissions/rbac";
import { parseAmountToCents } from "@/lib/utilities/money";
import type { AppRole } from "@/types/domain";

/**
 * Receipts may only be issued for donations strictly greater than $50.00 ($51.00 and above).
 */
export const MIN_RECEIPT_AMOUNT_CENTS = 5100;

export function isAmountEligibleForReceipt(amount: string | number): boolean {
  try {
    return parseAmountToCents(String(amount)) >= MIN_RECEIPT_AMOUNT_CENTS;
  } catch {
    return false;
  }
}

export interface ReceiptCancellationDecision {
  alsoReverseDonation: boolean;
  cancellationReason: string;
  reversalReason?: string;
}

/**
 * Enforces Section 10 receipt cancellation & donation reversal prompt rules:
 * - Only Administrator and Super Admin may directly cancel a receipt.
 * - Donation Manager must submit a cancellation request.
 * - User must explicitly decide whether to reverse the associated donation.
 * - If reversal is chosen, a non-empty reversalReason is mandatory.
 */
export function validateDirectReceiptCancellation(
  actorRole: AppRole,
  decision: ReceiptCancellationDecision
): void {
  assertPermission(actorRole, "receipt:direct_cancel");

  if (!decision.cancellationReason.trim()) {
    throw new Error("A mandatory reason is required to cancel a receipt.");
  }

  if (
    decision.alsoReverseDonation &&
    (!decision.reversalReason || !decision.reversalReason.trim())
  ) {
    throw new Error(
      "A reversal reason is required when reversing the associated donation."
    );
  }
}

export function validateCancellationRequestSubmission(
  actorRole: AppRole,
  reason: string,
  requestDonationReversal: boolean,
  reversalReason?: string
): void {
  if (!hasPermission(actorRole, "receipt:request_cancellation")) {
    throw new Error(
      `Role "${actorRole}" cannot request receipt cancellation.`
    );
  }
  if (!reason.trim()) {
    throw new Error(
      "A mandatory reason is required when requesting receipt cancellation."
    );
  }
  if (requestDonationReversal && (!reversalReason || !reversalReason.trim())) {
    throw new Error(
      "A reversal reason is required when requesting donation reversal."
    );
  }
}
