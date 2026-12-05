import {
  formatCadFromCents,
  parseAmountToCents,
} from "@/lib/utilities/money";

export interface AnalyticsDonationInput {
  donor_id: string;
  amount: string;
  donation_date: string;
  payment_method: string;
  payment_status: string;
  is_deleted: boolean;
  campaign_name?: string | null;
}

export interface DashboardAnalytics {
  verifiedCount: number;
  verifiedTotalFormatted: string;
  uniqueVerifiedDonors: number;
  todayVerifiedFormatted: string;
  monthVerifiedFormatted: string;
  averageVerifiedFormatted: string;
  pendingCount: number;
  pendingTotalFormatted: string;
  failedCount: number;
  reversedCount: number;
  monthlyTrend: Array<{ month: string; verifiedDollars: number }>;
  paymentMethodBreakdown: Array<{
    method: string;
    count: number;
    verifiedDollars: number;
  }>;
  campaignBreakdown: Array<{ campaign: string; verifiedDollars: number }>;
}

function getMountainTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function computeDashboardAnalytics(
  donations: ReadonlyArray<AnalyticsDonationInput>,
  now: Date = new Date()
): DashboardAnalytics {
  const todayIso = getMountainTodayIso(now);
  const currentMonth = todayIso.slice(0, 7);

  let verifiedCount = 0;
  let verifiedCents = 0;
  let todayCents = 0;
  let monthCents = 0;
  let pendingCount = 0;
  let pendingCents = 0;
  let failedCount = 0;
  let reversedCount = 0;

  const uniqueDonors = new Set<string>();
  const monthlyMap = new Map<string, number>();
  const methodMap = new Map<string, { count: number; cents: number }>();
  const campaignMap = new Map<string, number>();

  for (const d of donations) {
    if (d.is_deleted) continue;
    const cents = parseAmountToCents(d.amount);

    if (d.payment_status === "pending") {
      pendingCount += 1;
      pendingCents += cents;
      continue;
    }
    if (d.payment_status === "failed") {
      failedCount += 1;
      continue;
    }
    if (d.payment_status === "reversed") {
      reversedCount += 1;
      continue;
    }
    if (d.payment_status !== "verified") continue;

    verifiedCount += 1;
    verifiedCents += cents;
    uniqueDonors.add(d.donor_id);

    if (d.donation_date === todayIso) {
      todayCents += cents;
    }
    if (d.donation_date.startsWith(currentMonth)) {
      monthCents += cents;
    }

    const monthKey = d.donation_date.slice(0, 7);
    monthlyMap.set(monthKey, (monthlyMap.get(monthKey) ?? 0) + cents);

    const methodKey = d.payment_method.replace("_", " ").toUpperCase();
    const mEntry = methodMap.get(methodKey) ?? { count: 0, cents: 0 };
    mEntry.count += 1;
    mEntry.cents += cents;
    methodMap.set(methodKey, mEntry);

    const campKey = d.campaign_name || "General Donation";
    campaignMap.set(campKey, (campaignMap.get(campKey) ?? 0) + cents);
  }

  const avgCents =
    verifiedCount > 0 ? Math.round(verifiedCents / verifiedCount) : 0;

  return {
    verifiedCount,
    verifiedTotalFormatted: formatCadFromCents(verifiedCents),
    uniqueVerifiedDonors: uniqueDonors.size,
    todayVerifiedFormatted: formatCadFromCents(todayCents),
    monthVerifiedFormatted: formatCadFromCents(monthCents),
    averageVerifiedFormatted: formatCadFromCents(avgCents),
    pendingCount,
    pendingTotalFormatted: formatCadFromCents(pendingCents),
    failedCount,
    reversedCount,
    monthlyTrend: Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, cents]) => ({
        month,
        verifiedDollars: Number((cents / 100).toFixed(2)),
      })),
    paymentMethodBreakdown: Array.from(methodMap.entries()).map(
      ([method, entry]) => ({
        method,
        count: entry.count,
        verifiedDollars: Number((entry.cents / 100).toFixed(2)),
      })
    ),
    campaignBreakdown: Array.from(campaignMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([campaign, cents]) => ({
        campaign,
        verifiedDollars: Number((cents / 100).toFixed(2)),
      })),
  };
}
