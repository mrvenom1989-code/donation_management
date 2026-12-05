"use client";

import Link from "next/link";
import type { PublicCampaignItem } from "@/modules/public/formatting";
import { CampaignProgressBar } from "@/components/public/CampaignProgressBar";

interface CampaignCardProps {
  campaign: PublicCampaignItem;
  onSelectDetails?: (campaign: PublicCampaignItem) => void;
}

export function CampaignCard({ campaign, onSelectDetails }: CampaignCardProps) {
  const isCompleted = campaign.status === "completed";

  return (
    <article className="flex flex-col justify-between rounded-xl border border-amber-200/80 bg-white p-6 shadow-sm hover:shadow-md transition-shadow border-t-2 border-t-[#EA580C]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-stone-900">{campaign.name}</h3>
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
          <p className="mt-2 text-sm text-stone-600 line-clamp-2">
            {campaign.description}
          </p>
        )}

        <div className="mt-5">
          <CampaignProgressBar
            campaignName={campaign.name}
            verifiedFormatted={campaign.verifiedFormatted}
            targetFormatted={campaign.targetFormatted}
            remainingFormatted={campaign.remainingFormatted}
            progressPercent={campaign.progressPercent}
          />
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-amber-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectDetails?.(campaign)}
          className="text-xs font-semibold text-[#8B0000] hover:underline"
        >
          View Details &rarr;
        </button>
        <div className="flex items-center gap-3">
          <span className="text-xs text-stone-500">
            {campaign.contributorCount}{" "}
            {campaign.contributorCount === 1 ? "donor" : "donors"}
          </span>
          <Link
            href={`/donor?campaign=${encodeURIComponent(campaign.slug)}`}
            className="rounded-lg bg-[#EA580C] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#C2410C] transition-colors"
          >
            Donate
          </Link>
        </div>
      </div>
    </article>
  );
}
