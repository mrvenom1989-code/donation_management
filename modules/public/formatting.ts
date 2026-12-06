import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";

export interface PublicCampaignItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  targetAmount: string;
  verifiedAmount: string;
  verifiedFormatted: string;
  targetFormatted: string;
  remainingFormatted: string;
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

export interface PublicRecentDonationItem {
  id: string;
  displayName: string;
  amountFormatted: string;
  donationDate: string;
  campaignName: string;
}

export interface PublicEventAlbumItem {
  id: string;
  eventId: string;
  title: string;
  description: string | null;
  photoUrls: string[];
  displayOrder: number;
}

export interface PublicEventItem {
  id: string;
  title: string;
  slug: string;
  eventDate: string;
  location: string | null;
  summary: string | null;
  description: string;
  photoUrls: string[];
  albumCount?: number;
  totalPhotoCount?: number;
}

export function computeCampaignProgressPercent(
  verifiedAmount: string | number,
  targetAmount: string | number
): number {
  const verifiedCents = parseAmountToCents(verifiedAmount);
  const targetCents = parseAmountToCents(targetAmount);
  if (targetCents <= 0) return 0;
  return Math.min(100, Math.floor((verifiedCents * 100) / targetCents));
}

export function computeRemainingFormatted(
  verifiedAmount: string | number,
  targetAmount: string | number
): string {
  const verifiedCents = parseAmountToCents(verifiedAmount);
  const targetCents = parseAmountToCents(targetAmount);
  const remainingCents = Math.max(0, targetCents - verifiedCents);
  return formatCadFromCents(remainingCents);
}

export function formatPublicDollars(amount: string | number): string {
  return formatCadFromCents(parseAmountToCents(amount));
}
