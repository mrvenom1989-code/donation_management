import Link from "next/link";
import type { PublicCampaignItem } from "@/modules/public/formatting";

interface CampaignCardProps {
  campaign: PublicCampaignItem;
}

export function CampaignCard({ campaign }: CampaignCardProps) {
  const isCompleted = campaign.status === "completed";

  return (
    <article className="flex flex-col justify-between rounded-xl border border-amber-200/80 bg-white p-6 shadow-sm hover:shadow-md transition-shadow border-t-4 border-t-[#EA580C]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-[#7F1D1D]">{campaign.name}</h3>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
              isCompleted
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-orange-50 text-[#EA580C] border border-orange-200"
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
            <span className="font-bold text-stone-900">
              {campaign.verifiedFormatted}
            </span>
            <span className="text-stone-500">
              of {campaign.targetFormatted} target
            </span>
          </div>

          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-amber-100"
            role="progressbar"
            aria-valuenow={campaign.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${campaign.name} fundraising progress`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#EA580C] via-[#D97706] to-[#8B0000] transition-all"
              style={{ width: `${campaign.progressPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-stone-500">
            <span className="font-medium text-[#8B0000]">
              {campaign.progressPercent}% funded
            </span>
            <span>
              {campaign.contributorCount}{" "}
              {campaign.contributorCount === 1 ? "contributor" : "contributors"}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-amber-100 flex items-center justify-between gap-2">
        <span className="text-xs text-stone-500">
          {campaign.endDate ? `Ends ${campaign.endDate}` : "Ongoing"}
        </span>
        <Link
          href={`/donor?campaign=${encodeURIComponent(campaign.slug)}`}
          className="rounded-lg bg-gradient-to-r from-[#8B0000] to-[#EA580C] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all"
        >
          Donate Now
        </Link>
      </div>
    </article>
  );
}
