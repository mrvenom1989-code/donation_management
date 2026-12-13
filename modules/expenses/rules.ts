import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";

export const EXPENSE_CATEGORIES = [
  "Temple Operations",
  "Puja & Religious Services",
  "Langar / Prasad",
  "Building & Maintenance",
  "Utilities",
  "Community Event",
  "Administration",
  "Other",
] as const;

export interface ExpenseLike {
  amount: string | number;
  category: string;
  campaign_id: string | null;
  campaign_name?: string | null;
  campaign_slug?: string | null;
  campaign_is_deleted?: boolean;
  is_deleted?: boolean;
}

export interface VerifiedDonationLike {
  amount: string | number;
  payment_status: string;
  campaign_id: string | null;
  campaign_name?: string | null;
  campaign_slug?: string | null;
  campaign_is_deleted?: boolean;
  is_deleted?: boolean;
}

export interface ExpenseSummary {
  totalCents: number;
  totalFormatted: string;
  count: number;
  byCategory: Array<{
    category: string;
    totalCents: number;
    totalFormatted: string;
    count: number;
  }>;
}

export interface UtilizationRow {
  campaignId: string | null;
  label: string;
  verifiedDonationsCents: number;
  verifiedDonationsFormatted: string;
  expensesCents: number;
  expensesFormatted: string;
}

export function summarizeExpenses(expenses: ExpenseLike[]): ExpenseSummary {
  let totalCents = 0;
  let count = 0;
  const catMap = new Map<string, { cents: number; count: number }>();

  for (const exp of expenses) {
    if (exp.is_deleted) continue;
    const cents = parseAmountToCents(String(exp.amount));
    totalCents += cents;
    count += 1;
    const existing = catMap.get(exp.category) ?? { cents: 0, count: 0 };
    existing.cents += cents;
    existing.count += 1;
    catMap.set(exp.category, existing);
  }

  const byCategory = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      totalCents: v.cents,
      totalFormatted: formatCadFromCents(v.cents),
      count: v.count,
    }))
    .sort((a, b) => b.totalCents - a.totalCents);

  return {
    totalCents,
    totalFormatted: formatCadFromCents(totalCents),
    count,
    byCategory,
  };
}

/**
 * Computes strictly separate Verified Donations vs. Recorded Expenses per campaign
 * and for General/Unassigned funds (per AGENTS.md Section 11, does not compute an
 * implied cash/bank balance).
 */
export function computeUtilizationSummary(
  donations: VerifiedDonationLike[],
  expenses: ExpenseLike[]
): UtilizationRow[] {
  const buckets = new Map<
    string,
    {
      campaignId: string | null;
      label: string;
      slug: string | null;
      archived: boolean;
      donated: number;
      spent: number;
    }
  >();

  const ensureBucket = (
    campaignId: string | null,
    label: string,
    slug: string | null,
    archived: boolean
  ) => {
    const key = campaignId ?? "__general__";
    let b = buckets.get(key);
    if (!b) {
      b = { campaignId, label, slug, archived, donated: 0, spent: 0 };
      buckets.set(key, b);
    }
    return b;
  };

  for (const dn of donations) {
    if (dn.is_deleted || dn.payment_status !== "verified") continue;
    const b = ensureBucket(
      dn.campaign_id,
      dn.campaign_name ?? (dn.campaign_id ? "Campaign" : "General / Unassigned"),
      dn.campaign_slug ?? null,
      Boolean(dn.campaign_is_deleted)
    );
    b.donated += parseAmountToCents(String(dn.amount));
  }

  for (const exp of expenses) {
    if (exp.is_deleted) continue;
    const b = ensureBucket(
      exp.campaign_id,
      exp.campaign_name ?? (exp.campaign_id ? "Campaign" : "General / Unassigned"),
      exp.campaign_slug ?? null,
      Boolean(exp.campaign_is_deleted)
    );
    b.spent += parseAmountToCents(String(exp.amount));
  }

  const labelCounts = new Map<string, number>();
  for (const b of buckets.values()) {
    labelCounts.set(b.label, (labelCounts.get(b.label) ?? 0) + 1);
  }

  return Array.from(buckets.values())
    .map((b) => {
      const hasDupName = (labelCounts.get(b.label) ?? 0) > 1 && b.campaignId;
      const suffixParts: string[] = [];
      if (hasDupName) {
        suffixParts.push(b.slug || b.campaignId!.slice(0, 6));
      }
      if (b.archived) {
        suffixParts.push("Archived");
      }
      const displayLabel =
        suffixParts.length > 0 ? `${b.label} (${suffixParts.join(" · ")})` : b.label;
      return {
        campaignId: b.campaignId,
        label: displayLabel,
        verifiedDonationsCents: b.donated,
        verifiedDonationsFormatted: formatCadFromCents(b.donated),
        expensesCents: b.spent,
        expensesFormatted: formatCadFromCents(b.spent),
      };
    })
    .sort((a, b) => {
      if (a.campaignId === null) return 1;
      if (b.campaignId === null) return -1;
      return b.verifiedDonationsCents - a.verifiedDonationsCents;
    });
}
