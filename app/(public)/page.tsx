import Link from "next/link";
import { CampaignGrid } from "@/components/public/CampaignGrid";
import { LeaderboardTable } from "@/components/public/LeaderboardTable";
import { RecentDonorsList } from "@/components/public/RecentDonorsList";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getInstitutionDetails } from "@/lib/institution";
import { getPublicHomeData } from "@/modules/public/queries";

export const revalidate = 60;

export default async function PublicHomePage() {
  const institution = getInstitutionDetails();
  const data = await getPublicHomeData();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <PublicHeader institutionName={institution.name} />

      <main className="flex-1">
        {/* Hero Section — Clear Ayodhya Ram Mandir Photo with Subtle Scrim */}
        <section className="relative overflow-hidden border-b border-amber-200 bg-stone-900 text-white">
          <div className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/ayodhya-ram-mandir-hero.webp"
              alt="Ayodhya Shri Ram Mandir at golden hour"
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-stone-950/80 via-stone-950/45 to-stone-950/15" />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:py-24 grid gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-8 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-stone-950/55 backdrop-blur-sm px-3.5 py-1 text-xs font-semibold tracking-wider uppercase text-amber-200">
                <span>ॐ</span>
                <span>Lethbridge &amp; Southern Alberta Community</span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl drop-shadow">
                {institution.name}
              </h1>

              <p className="max-w-2xl text-base sm:text-lg text-stone-100 leading-relaxed drop-shadow-sm">
                A welcoming spiritual home for families across Lethbridge and
                Southern Alberta—where we gather to celebrate our festivals,
                pass down timeless Sanatan values to the next generation, and
                serve our neighbours with open hearts and full financial
                transparency.
              </p>

              <div className="pt-2 flex flex-wrap gap-3.5">
                <Link
                  href="/donor"
                  className="rounded-lg bg-[#EA580C] px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-[#C2410C] transition-colors"
                >
                  Donate Now
                </Link>
                <a
                  href="#campaigns"
                  className="rounded-lg border border-white/50 bg-stone-950/40 backdrop-blur-sm px-6 py-3 text-sm font-semibold text-white hover:bg-stone-950/60 transition-colors"
                >
                  Explore Campaigns
                </a>
              </div>
            </div>

            <div className="hidden lg:flex lg:col-span-4 justify-end">
              <div className="rounded-2xl border border-amber-200/80 bg-white/95 backdrop-blur-sm p-5 shadow-xl max-w-xs text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/sanatan_logo_ui.png"
                  alt="Sanatan Hindu Society of Southern Alberta Emblem"
                  className="mx-auto h-36 w-36 object-contain"
                />
                <p className="mt-3 text-xs font-bold tracking-wider uppercase text-[#8B0000]">
                  Dharma &bull; Seva &bull; Community
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl w-full px-4 py-12 space-y-14">
          {/* Campaigns with Active / Past Filter, Creative Milestone Progress & Modal */}
          <section id="campaigns" className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-amber-200/70 pb-3">
              <div>
                <h2 className="text-2xl font-bold text-stone-900">Campaigns</h2>
                <p className="text-sm text-stone-600">
                  Select any campaign to view full details, milestones, and
                  verified progress.
                </p>
              </div>
              <Link
                href="/donor"
                className="text-sm font-semibold text-[#EA580C] hover:text-[#8B0000] hover:underline"
              >
                Submit a Donation Request &rarr;
              </Link>
            </div>

            <CampaignGrid campaigns={data.campaigns} />
          </section>

          {/* Past Community Events Showcase Link */}
          <section className="rounded-2xl border border-amber-200/80 bg-white p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-stone-900">
                Past Community Events &amp; Photo Albums
              </h2>
              <p className="text-sm text-stone-600">
                Browse photo albums and stories from festivals, pujas, and
                community seva gatherings ({data.eventsCount}{" "}
                {data.eventsCount === 1 ? "event" : "events"} published).
              </p>
            </div>
            <Link
              href="/events"
              className="shrink-0 rounded-lg bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#C2410C] transition-colors"
            >
              Explore Event Albums &rarr;
            </Link>
          </section>

          {/* Public Contributor Leaderboard & Recent Donors */}
          <section id="leaderboard" className="space-y-4">
            <div className="border-b border-stone-200 pb-3">
              <h2 className="text-2xl font-bold text-stone-900">
                Community Transparency &amp; Contributors
              </h2>
              <p className="text-sm text-stone-600">
                Ranked by lifetime verified non-anonymous donations. Anonymous
                donations are never attributed publicly.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-3 items-start">
              <div className="lg:col-span-2">
                <LeaderboardTable entries={data.leaderboard} />
              </div>
              <div className="lg:col-span-1">
                <RecentDonorsList entries={data.recentDonations} />
              </div>
            </div>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
