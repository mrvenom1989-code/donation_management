import Link from "next/link";
import { CampaignCard } from "@/components/public/CampaignCard";
import { LeaderboardTable } from "@/components/public/LeaderboardTable";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getPublicEnv } from "@/lib/env";
import { getPublicHomeData } from "@/modules/public/queries";

export const dynamic = "force-dynamic";

export default async function PublicHomePage() {
  const env = getPublicEnv();
  const institutionName =
    env.NEXT_PUBLIC_INSTITUTION_NAME ||
    "SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA";
  const data = await getPublicHomeData();

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF5]">
      <PublicHeader institutionName={institutionName} />

      <main className="flex-1">
        {/* Hero Section with Ayodhya Ram Mandir & Emblem-Inspired Palette */}
        <section className="relative overflow-hidden border-b-4 border-[#D97706] bg-[#5C0B0B] text-white">
          <div className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/ayodhya-ram-mandir-hero.jpg"
              alt="Ayodhya Shri Ram Mandir at golden hour"
              className="h-full w-full object-cover object-center opacity-45"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#5C0B0B]/95 via-[#7F1D1D]/80 to-[#EA580C]/45" />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 py-14 sm:py-20 grid gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-8 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-[#8B0000]/80 px-3.5 py-1 text-xs font-semibold tracking-wider uppercase text-amber-200">
                <span>ॐ</span>
                <span>Verified Financial Transparency</span>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl drop-shadow-sm">
                {institutionName}
              </h1>

              <p className="max-w-2xl text-base sm:text-lg text-amber-50/95 leading-relaxed">
                Rooted in Sanatan Dharma and community seva. Every contribution
                is recorded with complete auditability—only verified payments
                count toward public fundraising totals, campaign progress, and
                contributor rankings.
              </p>

              <div className="pt-2 flex flex-wrap gap-3.5">
                <Link
                  href="/donor"
                  className="rounded-lg bg-gradient-to-r from-[#EA580C] to-[#D97706] px-6 py-3 text-sm font-bold text-white shadow-lg ring-1 ring-amber-300/70 hover:brightness-110 transition-all"
                >
                  Donate Now
                </Link>
                <a
                  href="#campaigns"
                  className="rounded-lg border border-amber-200/60 bg-white/10 backdrop-blur-sm px-6 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  Explore Campaigns
                </a>
              </div>
            </div>

            <div className="hidden lg:flex lg:col-span-4 justify-end">
              <div className="rounded-2xl border-2 border-amber-300/60 bg-white/95 p-5 shadow-2xl max-w-xs text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/sanatan_nobg.png"
                  alt="Sanatan Hindu Society of Southern Alberta Emblem"
                  className="mx-auto h-36 w-36 object-contain"
                />
                <p className="mt-3 text-xs font-bold tracking-wider uppercase text-[#8B0000]">
                  Dharma &bull; Seva &bull; Transparency
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl w-full px-4 py-12 space-y-14">
          {/* Live Verified Metrics */}
          <section aria-label="Verified fundraising summary">
            <div className="grid gap-6 sm:grid-cols-3">
              <div className="rounded-xl border border-amber-200/80 border-t-4 border-t-[#8B0000] bg-white p-6 shadow-sm">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#8B0000]">
                  Total Verified Collection
                </h2>
                <p className="mt-2 text-3xl font-extrabold text-stone-900">
                  {data.stats.totalVerifiedFormatted}
                </p>
                <p className="mt-1.5 text-xs text-stone-500">
                  Includes verified general, campaign, and anonymous donations.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200/80 border-t-4 border-t-[#EA580C] bg-white p-6 shadow-sm">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                  Verified Donations
                </h2>
                <p className="mt-2 text-3xl font-extrabold text-stone-900">
                  {data.stats.totalVerifiedDonations}
                </p>
                <p className="mt-1.5 text-xs text-stone-500">
                  Confirmed and receipt-eligible transactions.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200/80 border-t-4 border-t-[#1E3A8A] bg-white p-6 shadow-sm">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                  Active Campaigns
                </h2>
                <p className="mt-2 text-3xl font-extrabold text-stone-900">
                  {data.stats.activeCampaignCount}
                </p>
                <p className="mt-1.5 text-xs text-stone-500">
                  Current community initiatives open for support.
                </p>
              </div>
            </div>
          </section>

          {/* Campaigns */}
          <section id="campaigns" className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-amber-200/80 pb-3">
              <div>
                <h2 className="text-2xl font-bold text-[#7F1D1D]">Campaigns</h2>
                <p className="text-sm text-stone-600">
                  Progress reflects verified donations linked to each campaign.
                </p>
              </div>
              <Link
                href="/donor"
                className="text-sm font-semibold text-[#EA580C] hover:text-[#8B0000] hover:underline"
              >
                Submit a Donation Request &rarr;
              </Link>
            </div>

            {data.campaigns.length === 0 ? (
              <div className="rounded-xl border border-amber-200/80 bg-white p-8 text-center text-sm text-stone-500 shadow-sm">
                No active or completed campaigns published yet.
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {data.campaigns.map((campaign) => (
                  <CampaignCard key={campaign.id} campaign={campaign} />
                ))}
              </div>
            )}
          </section>

          {/* Public Contributor Leaderboard */}
          <section id="leaderboard" className="space-y-4">
            <div className="border-b border-amber-200/80 pb-3">
              <h2 className="text-2xl font-bold text-[#7F1D1D]">
                Public Contributor Leaderboard
              </h2>
              <p className="text-sm text-stone-600">
                Ranked by lifetime verified non-anonymous donations. Anonymous
                donations are never attributed publicly.
              </p>
            </div>

            <LeaderboardTable entries={data.leaderboard} />
          </section>
        </div>
      </main>

      <footer className="border-t-2 border-[#D97706]/40 bg-[#7F1D1D] py-6 text-center text-xs text-amber-100/90">
        {institutionName} &middot; Single-Institution Donation Management
        Platform
      </footer>
    </div>
  );
}
