"use client";

import { useState } from "react";
import type { PublicCampaignItem } from "@/modules/public/formatting";
import { CampaignCard } from "@/components/public/CampaignCard";
import { CampaignModal } from "@/components/public/CampaignModal";

interface CampaignGridProps {
  campaigns: PublicCampaignItem[];
}

type CampaignFilter = "active" | "completed" | "all";

export function CampaignGrid({ campaigns }: CampaignGridProps) {
  const [selected, setSelected] = useState<PublicCampaignItem | null>(null);
  const [filter, setFilter] = useState<CampaignFilter>("all");

  const activeCampaigns = campaigns.filter((c) => c.status === "active");
  const pastCampaigns = campaigns.filter((c) => c.status !== "active");

  if (campaigns.length === 0) {
    return (
      <div className="rounded-xl border border-amber-200/80 bg-white p-8 text-center text-sm text-stone-500 shadow-sm">
        No active or past campaigns published yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter tabs for Active vs Past Campaigns */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter campaigns">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            filter === "all"
              ? "bg-[#EA580C] text-white"
              : "bg-white border border-amber-200 text-stone-700 hover:bg-amber-50"
          }`}
        >
          All Campaigns ({campaigns.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("active")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            filter === "active"
              ? "bg-[#EA580C] text-white"
              : "bg-white border border-amber-200 text-stone-700 hover:bg-amber-50"
          }`}
        >
          Active ({activeCampaigns.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("completed")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
            filter === "completed"
              ? "bg-[#EA580C] text-white"
              : "bg-white border border-amber-200 text-stone-700 hover:bg-amber-50"
          }`}
        >
          Past &amp; Completed ({pastCampaigns.length})
        </button>
      </div>

      {/* Active Campaigns */}
      {(filter === "all" || filter === "active") && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
            <h3 className="text-base font-bold text-stone-900">
              Active Campaigns
            </h3>
          </div>
          {activeCampaigns.length === 0 ? (
            <div className="rounded-xl border border-amber-200/80 bg-white p-6 text-sm text-stone-500">
              No active campaigns right now.
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {activeCampaigns.map((campaign) => (
                <CampaignCard
                  key={campaign.id}
                  campaign={campaign}
                  onSelectDetails={setSelected}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Past / Completed Campaigns */}
      {(filter === "all" || filter === "completed") &&
        (pastCampaigns.length > 0 || filter === "completed") && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              <h3 className="text-base font-bold text-stone-900">
                Past &amp; Completed Campaigns
              </h3>
            </div>
            {pastCampaigns.length === 0 ? (
              <div className="rounded-xl border border-amber-200/80 bg-white p-6 text-sm text-stone-500">
                No past or completed campaigns yet.
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {pastCampaigns.map((campaign) => (
                  <CampaignCard
                    key={campaign.id}
                    campaign={campaign}
                    onSelectDetails={setSelected}
                  />
                ))}
              </div>
            )}
          </div>
        )}

      <CampaignModal campaign={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
