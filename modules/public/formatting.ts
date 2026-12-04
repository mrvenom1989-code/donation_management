import { formatInrFromPaise, parseInrToPaise } from "@/lib/utilities/money";

export interface PublicCampaignItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  targetAmount: string;
  verifiedAmount: string;
  verifiedFormatted: string;
  targetFormatted: string;
  progressPercent: number;
  contributorCount: number;
  startDate: string | null;
  endDate: string | null;
  status: string;
}

export interface PublicLeaderboardItem {
  rank: number;
  displayName: string;
  lifetimeFormatted: string;
  publicDonationCount: number;
}

export interface PublicOverallStats {
  totalVerifiedFormatted: string;
  totalVerifiedDonations: number;
  activeCampaignCount: number;
}

/**
 * Computes campaign progress percentage (0-100, capped at 100 for bar width,
 * or exact integer percent) using integer paise to avoid floating-point drift.
 */
export function computeCampaignProgressPercent(
  verifiedAmount: string | number,
  targetAmount: string | number
): number {
  const verifiedPaise = parseInrToPaise(verifiedAmount);
  const targetPaise = parseInrToPaise(targetAmount);
  if (targetPaise <= 0) return 0;
  return Math.min(100, Math.floor((verifiedPaise * 100) / targetPaise));
}

export function formatPublicInr(amount: string | number): string {
  return formatInrFromPaise(parseInrToPaise(amount));
}
