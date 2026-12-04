import Link from "next/link";
import type { PublicCampaignItem } from "@/modules/public/formatting";

interface CampaignCardProps {
  campaign: PublicCampaignItem;
}

export function CampaignCard({ campaign }: CampaignCardProps) {
  const isCompleted = campaign.status === "completed";

  return (
    <article className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-stone-900">
            {campaign.name}
          </h3>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
              isCompleted
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            {campaign.status}
          </span>
        </div>

        {campaign.description && (
          <p className="mt-2 text-sm text-stone-600 line-clamp-3">
            {campaign.description}
          </p>
        )}

        <div className="mt-5 space-y-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold text-stone-900">
              {campaign.verifiedFormatted}
            </span>
            <span className="text-stone-500">
              of {campaign.targetFormatted} target
            </span>
          </div>

          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100"
            role="progressbar"
            aria-valuenow={campaign.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${campaign.name} fundraising progress`}
          >
            <div
              className="h-full rounded-full bg-amber-700 transition-all"
              style={{ width: `${campaign.progressPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>{campaign.progressPercent}% funded</span>
            <span>
              {campaign.contributorCount}{" "}
              {campaign.contributorCount === 1 ? "contributor" : "contributors"}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between gap-2">
        <span className="text-xs text-stone-500">
          {campaign.endDate ? `Ends ${campaign.endDate}` : "Ongoing"}
        </span>
        <Link
          href={`/donor?campaign=${encodeURIComponent(campaign.slug)}`}
          className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 transition-colors"
        >
          Donate Now
        </Link>
      </div>
    </article>
  );
}
