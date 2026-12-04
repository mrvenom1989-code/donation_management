import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  computeCampaignProgressPercent,
  formatPublicInr,
  type PublicCampaignItem,
  type PublicLeaderboardItem,
  type PublicOverallStats,
} from "@/modules/public/formatting";

export interface PublicHomeData {
  stats: PublicOverallStats;
  campaigns: PublicCampaignItem[];
  leaderboard: PublicLeaderboardItem[];
  isConfigured: boolean;
}

export async function getPublicHomeData(): Promise<PublicHomeData> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return {
      isConfigured: false,
      stats: {
        totalVerifiedFormatted: "₹0.00",
        totalVerifiedDonations: 0,
        activeCampaignCount: 0,
      },
      campaigns: [],
      leaderboard: [],
    };
  }

  const supabase = await createSupabaseServerClient();

  const [summaryRes, campaignsRes, leaderboardRes] = await Promise.all([
    supabase
      .from("public_overall_summary")
      .select(
        "total_verified_amount, total_verified_donations, active_campaign_count"
      )
      .maybeSingle(),
    supabase
      .from("public_campaign_progress")
      .select(
        "id, name, slug, description, target_amount, verified_amount, contributor_count, start_date, end_date, status"
      )
      .order("status", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("public_leaderboard")
      .select(
        "donor_ref, display_name, lifetime_verified_public_amount, public_donation_count"
      )
      .limit(20),
  ]);

  const summaryRow = summaryRes.data;
  const stats: PublicOverallStats = {
    totalVerifiedFormatted: summaryRow
      ? formatPublicInr(String(summaryRow.total_verified_amount ?? "0.00"))
      : "₹0.00",
    totalVerifiedDonations: Number(summaryRow?.total_verified_donations ?? 0),
    activeCampaignCount: Number(summaryRow?.active_campaign_count ?? 0),
  };

  const campaigns: PublicCampaignItem[] = (campaignsRes.data ?? []).map(
    (c) => {
      const target = String(c.target_amount ?? "0.00");
      const verified = String(c.verified_amount ?? "0.00");
      return {
        id: String(c.id),
        name: String(c.name),
        slug: String(c.slug),
        description: c.description ? String(c.description) : null,
        targetAmount: target,
        verifiedAmount: verified,
        verifiedFormatted: formatPublicInr(verified),
        targetFormatted: formatPublicInr(target),
        progressPercent: computeCampaignProgressPercent(verified, target),
        contributorCount: Number(c.contributor_count ?? 0),
        startDate: c.start_date ? String(c.start_date) : null,
        endDate: c.end_date ? String(c.end_date) : null,
        status: String(c.status),
      };
    }
  );

  const leaderboard: PublicLeaderboardItem[] = (leaderboardRes.data ?? []).map(
    (row, idx) => ({
      rank: idx + 1,
      displayName: String(row.display_name),
      lifetimeFormatted: formatPublicInr(
        String(row.lifetime_verified_public_amount ?? "0.00")
      ),
      publicDonationCount: Number(row.public_donation_count ?? 0),
    })
  );

  return {
    isConfigured: true,
    stats,
    campaigns,
    leaderboard,
  };
}
