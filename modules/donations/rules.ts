import {
  formatCadFromCents,
  parseAmountToCents,
} from "@/lib/utilities/money";
import type { DonationRecord, PaymentStatus } from "@/types/domain";

const ALLOWED_TRANSITIONS: Record<PaymentStatus, ReadonlySet<PaymentStatus>> = {
  pending: new Set<PaymentStatus>(["verified", "failed", "reversed"]),
  verified: new Set<PaymentStatus>(["reversed"]),
  failed: new Set<PaymentStatus>(["pending"]),
  reversed: new Set<PaymentStatus>([]),
};

export function canTransitionPaymentStatus(
  from: PaymentStatus,
  to: PaymentStatus
): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

export function assertPaymentStatusTransition(
  from: PaymentStatus,
  to: PaymentStatus,
  reason?: string
): void {
  if (!canTransitionPaymentStatus(from, to)) {
    throw new Error(
      `Invalid payment status transition from "${from}" to "${to}".`
    );
  }
  if ((to === "reversed" || to === "failed") && (!reason || !reason.trim())) {
    throw new Error(
      `A reason is required when marking a donation as "${to}".`
    );
  }
}

export interface CollectionSummary {
  verifiedCount: number;
  verifiedTotalPaise: number;
  verifiedTotalFormatted: string;
  pendingCount: number;
  pendingTotalPaise: number;
  failedCount: number;
  reversedCount: number;
}

/**
 * Computes financial totals strictly from non-deleted donations.
 * Pending, failed, and reversed donations NEVER count toward verifiedTotalPaise.
 * Anonymous verified donations DO count toward verifiedTotalPaise.
 */
export function summarizeDonations(
  donations: ReadonlyArray<
    Pick<DonationRecord, "amount" | "payment_status" | "is_deleted">
  >
): CollectionSummary {
  let verifiedCount = 0;
  let verifiedTotalPaise = 0;
  let pendingCount = 0;
  let pendingTotalPaise = 0;
  let failedCount = 0;
  let reversedCount = 0;

  for (const d of donations) {
    if (d.is_deleted) continue;
    const cents = parseAmountToCents(d.amount);
    switch (d.payment_status) {
      case "verified":
        verifiedCount += 1;
        verifiedTotalPaise += cents;
        break;
      case "pending":
        pendingCount += 1;
        pendingTotalPaise += cents;
        break;
      case "failed":
        failedCount += 1;
        break;
      case "reversed":
        reversedCount += 1;
        break;
    }
  }

  return {
    verifiedCount,
    verifiedTotalPaise,
    verifiedTotalFormatted: formatCadFromCents(verifiedTotalPaise),
    pendingCount,
    pendingTotalPaise,
    failedCount,
    reversedCount,
  };
}

export interface LeaderboardEntry {
  donorId: string;
  displayName: string;
  totalPaise: number;
  totalFormatted: string;
  publicDonationCount: number;
}

/**
 * Ranks contributors by lifetime verified NON-ANONYMOUS donations only.
 * Anonymous donations must never be attributed to an identifiable donor.
 */
export function buildPublicLeaderboard(
  donations: ReadonlyArray<
    Pick<
      DonationRecord,
      "donor_id" | "amount" | "payment_status" | "is_anonymous" | "is_deleted"
    >
  >,
  donorNamesById: ReadonlyMap<string, string>
): LeaderboardEntry[] {
  const totals = new Map<
    string,
    { paise: number; count: number; displayName: string }
  >();

  for (const d of donations) {
    if (d.is_deleted || d.payment_status !== "verified" || d.is_anonymous) {
      continue;
    }
    const displayName = donorNamesById.get(d.donor_id);
    if (!displayName) continue;

    const current = totals.get(d.donor_id) ?? {
      paise: 0,
      count: 0,
      displayName,
    };
    current.paise += parseAmountToCents(d.amount);
    current.count += 1;
    totals.set(d.donor_id, current);
  }

  return Array.from(totals.entries())
    .map(([donorId, entry]) => ({
      donorId,
      displayName: entry.displayName,
      totalPaise: entry.paise,
      totalFormatted: formatCadFromCents(entry.paise),
      publicDonationCount: entry.count,
    }))
    .sort((a, b) => b.totalPaise - a.totalPaise);
}
