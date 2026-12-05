"use client";

import Link from "next/link";
import { useEffect } from "react";
import { X, Calendar, Users, Target } from "lucide-react";
import type { PublicCampaignItem } from "@/modules/public/formatting";
import { CampaignProgressBar } from "@/components/public/CampaignProgressBar";

interface CampaignModalProps {
  campaign: PublicCampaignItem | null;
  onClose: () => void;
}

export function CampaignModal({ campaign, onClose }: CampaignModalProps) {
  useEffect(() => {
    if (!campaign) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [campaign, onClose]);

  if (!campaign) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-5 sm:p-8 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-[#EA580C] border border-orange-200">
              {campaign.status} Campaign
            </span>
            <h3
              id="campaign-modal-title"
              className="mt-2 text-2xl font-bold text-stone-900"
            >
              {campaign.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close campaign details"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm text-stone-600 leading-relaxed whitespace-pre-line">
          {campaign.description ||
            "Community fundraising initiative supporting our society's shared mission and programs."}
        </p>

        <div className="rounded-xl border border-amber-200/80 bg-[#FFFBF5] p-4">
          <CampaignProgressBar
            campaignName={campaign.name}
            verifiedFormatted={campaign.verifiedFormatted}
            targetFormatted={campaign.targetFormatted}
            remainingFormatted={campaign.remainingFormatted}
            progressPercent={campaign.progressPercent}
            showMilestones
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-stone-600">
          <div className="rounded-lg border border-stone-200 p-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-[#EA580C] shrink-0" />
            <div>
              <p className="font-semibold text-stone-900">
                {campaign.contributorCount}
              </p>
              <p>Contributors</p>
            </div>
          </div>
          <div className="rounded-lg border border-stone-200 p-3 flex items-center gap-2">
            <Target className="h-4 w-4 text-[#8B0000] shrink-0" />
            <div>
              <p className="font-semibold text-stone-900">
                {campaign.targetFormatted}
              </p>
              <p>Goal</p>
            </div>
          </div>
          <div className="rounded-lg border border-stone-200 p-3 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#1E3A8A] shrink-0" />
            <div>
              <p className="font-semibold text-stone-900">
                {campaign.endDate ?? "Ongoing"}
              </p>
              <p>{campaign.startDate ? `From ${campaign.startDate}` : "Timeline"}</p>
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap justify-end gap-3 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Close
          </button>
          <Link
            href={`/donor?campaign=${encodeURIComponent(campaign.slug)}`}
            className="rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#C2410C] transition-colors"
          >
            Donate to This Campaign
          </Link>
        </div>
      </div>
    </div>
  );
}
