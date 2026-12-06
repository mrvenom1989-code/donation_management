import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  computeCampaignProgressPercent,
  computeRemainingFormatted,
  formatPublicDollars,
  type PublicCampaignItem,
  type PublicEventAlbumItem,
  type PublicEventItem,
  type PublicLeaderboardItem,
  type PublicRecentDonationItem,
} from "@/modules/public/formatting";

export interface PublicHomeData {
  campaigns: PublicCampaignItem[];
  leaderboard: PublicLeaderboardItem[];
  recentDonations: PublicRecentDonationItem[];
  eventsCount: number;
  isConfigured: boolean;
}

export async function getPublicHomeData(): Promise<PublicHomeData> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return {
      isConfigured: false,
      campaigns: [],
      leaderboard: [],
      recentDonations: [],
      eventsCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();

  const [campaignsRes, leaderboardRes, recentRes, eventsCountRes] =
    await Promise.all([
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
        .limit(10),
      supabase
        .from("public_recent_donations")
        .select("id, display_name, amount, donation_date, campaign_name")
        .limit(8),
      supabase
        .from("community_events")
        .select("id", { count: "exact", head: true })
        .eq("is_deleted", false)
        .eq("is_published", true),
    ]);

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
        verifiedFormatted: formatPublicDollars(verified),
        targetFormatted: formatPublicDollars(target),
        remainingFormatted: computeRemainingFormatted(verified, target),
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
      lifetimeFormatted: formatPublicDollars(
        String(row.lifetime_verified_public_amount ?? "0.00")
      ),
      publicDonationCount: Number(row.public_donation_count ?? 0),
    })
  );

  const recentDonations: PublicRecentDonationItem[] = (recentRes.data ?? []).map(
    (row) => ({
      id: String(row.id),
      displayName: String(row.display_name),
      amountFormatted: formatPublicDollars(String(row.amount ?? "0.00")),
      donationDate: String(row.donation_date),
      campaignName: String(row.campaign_name ?? "General Donation"),
    })
  );

  return {
    isConfigured: true,
    campaigns,
    leaderboard,
    recentDonations,
    eventsCount: eventsCountRes.count ?? 0,
  };
}

export async function getAllPublicEvents(): Promise<PublicEventItem[]> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return [];
  }
  const supabase = await createSupabaseServerClient();
  const [eventsRes, albumsRes] = await Promise.all([
    supabase
      .from("community_events")
      .select(
        "id, title, slug, event_date, location, summary, description, photo_urls"
      )
      .eq("is_deleted", false)
      .eq("is_published", true)
      .order("event_date", { ascending: false }),
    supabase
      .from("event_albums")
      .select("id, event_id, photo_urls")
      .eq("is_deleted", false)
      .eq("is_published", true),
  ]);

  const albumsByEvent = new Map<
    string,
    { count: number; coverUrls: string[] }
  >();
  for (const a of albumsRes.data ?? []) {
    const eid = String(a.event_id);
    const urls = Array.isArray(a.photo_urls)
      ? a.photo_urls.map((u) => String(u))
      : [];
    const current = albumsByEvent.get(eid) ?? { count: 0, coverUrls: [] };
    current.count += 1;
    current.coverUrls.push(...urls);
    albumsByEvent.set(eid, current);
  }

  return (eventsRes.data ?? []).map((ev) => {
    const id = String(ev.id);
    const basePhotos = Array.isArray(ev.photo_urls)
      ? ev.photo_urls.map((u) => String(u))
      : [];
    const albumInfo = albumsByEvent.get(id);
    const mergedPhotos =
      basePhotos.length > 0 ? basePhotos : (albumInfo?.coverUrls ?? []);

    return {
      id,
      title: String(ev.title),
      slug: String(ev.slug),
      eventDate: String(ev.event_date),
      location: ev.location ? String(ev.location) : null,
      summary: ev.summary ? String(ev.summary) : null,
      description: String(ev.description),
      photoUrls: mergedPhotos,
      albumCount: albumInfo?.count ?? 0,
      totalPhotoCount: basePhotos.length + (albumInfo?.coverUrls.length ?? 0),
    };
  });
}

export async function getPublicEventBySlug(slug: string): Promise<{
  event: PublicEventItem;
  albums: PublicEventAlbumItem[];
} | null> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const { data: ev } = await supabase
    .from("community_events")
    .select(
      "id, title, slug, event_date, location, summary, description, photo_urls"
    )
    .eq("slug", slug)
    .eq("is_deleted", false)
    .eq("is_published", true)
    .maybeSingle();

  if (!ev) return null;

  const { data: albumsData } = await supabase
    .from("event_albums")
    .select("id, event_id, title, description, photo_urls, display_order")
    .eq("event_id", ev.id)
    .eq("is_deleted", false)
    .eq("is_published", true)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  const albums: PublicEventAlbumItem[] = (albumsData ?? []).map((a) => ({
    id: String(a.id),
    eventId: String(a.event_id),
    title: String(a.title),
    description: a.description ? String(a.description) : null,
    photoUrls: Array.isArray(a.photo_urls)
      ? a.photo_urls.map((u) => String(u))
      : [],
    displayOrder: Number(a.display_order ?? 0),
  }));

  const basePhotos = Array.isArray(ev.photo_urls)
    ? ev.photo_urls.map((u) => String(u))
    : [];

  return {
    event: {
      id: String(ev.id),
      title: String(ev.title),
      slug: String(ev.slug),
      eventDate: String(ev.event_date),
      location: ev.location ? String(ev.location) : null,
      summary: ev.summary ? String(ev.summary) : null,
      description: String(ev.description),
      photoUrls: basePhotos,
    },
    albums,
  };
}
