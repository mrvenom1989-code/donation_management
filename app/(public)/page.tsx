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
    env.NEXT_PUBLIC_INSTITUTION_NAME || "Donation Management Platform";
  const data = await getPublicHomeData();

  return (
    <div className="min-h-screen flex flex-col">
      <PublicHeader institutionName={institutionName} />

      <main className="flex-1 mx-auto max-w-6xl w-full px-4 py-10 space-y-14">
        {/* Hero & Mission */}
        <section className="rounded-2xl border border-stone-200 bg-white p-8 sm:p-10 shadow-sm">
          <div className="max-w-3xl space-y-4">
            <span className="inline-block rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 border border-amber-200">
              Verified Financial Transparency
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
              {institutionName}
            </h1>
            <p className="text-stone-600 leading-relaxed">
              Every contribution supports our institution&apos;s mission with
              full auditability. Only verified payments count toward public
              fundraising totals and campaign progress—pending requests and
              unverified transfers are never counted as collected funds.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/donor"
                className="rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 transition-colors"
              >
                Donate Now
              </Link>
              <a
                href="#campaigns"
                className="rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 transition-colors"
              >
                Explore Campaigns
              </a>
            </div>
          </div>
        </section>

        {/* Live Verified Metrics */}
        <section aria-label="Verified fundraising summary">
          <div className="grid gap-6 sm:grid-cols-3">
            <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Total Verified Collection
              </h2>
              <p className="mt-2 text-3xl font-bold text-stone-900">
                {data.stats.totalVerifiedFormatted}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Includes verified general, campaign, and anonymous donations.
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Verified Donations
              </h2>
              <p className="mt-2 text-3xl font-bold text-stone-900">
                {data.stats.totalVerifiedDonations}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Confirmed and receipt-eligible transactions.
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Active Campaigns
              </h2>
              <p className="mt-2 text-3xl font-bold text-stone-900">
                {data.stats.activeCampaignCount}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Current fundraising initiatives open for support.
              </p>
            </div>
          </div>
        </section>

        {/* Campaigns */}
        <section id="campaigns" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-stone-900">Campaigns</h2>
              <p className="text-sm text-stone-600">
                Progress reflects verified donations linked to each campaign.
              </p>
            </div>
            <Link
              href="/donor"
              className="text-sm font-semibold text-amber-800 hover:underline"
            >
              Submit a Donation Request &rarr;
            </Link>
          </div>

          {data.campaigns.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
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
          <div>
            <h2 className="text-2xl font-bold text-stone-900">
              Public Contributor Leaderboard
            </h2>
            <p className="text-sm text-stone-600">
              Ranked by lifetime verified non-anonymous donations. Anonymous
              donations are never attributed publicly.
            </p>
          </div>

          <LeaderboardTable entries={data.leaderboard} />
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white py-6 text-center text-xs text-stone-500">
        {institutionName} &middot; Single-Institution Donation Management
        Platform
      </footer>
    </div>
  );
}
