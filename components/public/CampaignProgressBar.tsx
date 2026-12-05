interface CampaignProgressBarProps {
  campaignName: string;
  verifiedFormatted: string;
  targetFormatted: string;
  remainingFormatted: string;
  progressPercent: number;
  showMilestones?: boolean;
}

const MILESTONES = [25, 50, 75, 100];

export function CampaignProgressBar({
  campaignName,
  verifiedFormatted,
  targetFormatted,
  remainingFormatted,
  progressPercent,
  showMilestones = true,
}: CampaignProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, progressPercent));

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <div>
          <span className="font-bold text-stone-900 text-base">
            {verifiedFormatted}
          </span>{" "}
          <span className="text-xs text-stone-500">raised</span>
        </div>
        <span className="inline-flex items-center rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-[#EA580C] border border-orange-200">
          {clamped}% Funded
        </span>
      </div>

      {/* Segmented milestone progress track */}
      <div className="relative pt-1">
        <div
          className="relative h-3.5 w-full overflow-hidden rounded-full bg-amber-100/90 ring-1 ring-amber-200/70"
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${campaignName} fundraising progress`}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#EA580C] via-[#D97706] to-[#8B0000] transition-all duration-500"
            style={{ width: `${clamped}%` }}
          />
          {showMilestones &&
            MILESTONES.slice(0, 3).map((m) => (
              <span
                key={m}
                aria-hidden="true"
                className="absolute top-0 bottom-0 w-px bg-white/70"
                style={{ left: `${m}%` }}
              />
            ))}
        </div>

        {showMilestones && (
          <div className="mt-1 flex justify-between text-[10px] font-medium text-stone-400">
            <span>0%</span>
            <span className={clamped >= 25 ? "text-[#EA580C]" : ""}>25%</span>
            <span className={clamped >= 50 ? "text-[#D97706]" : ""}>50%</span>
            <span className={clamped >= 75 ? "text-[#8B0000]" : ""}>75%</span>
            <span className={clamped >= 100 ? "text-emerald-700 font-bold" : ""}>
              Goal
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-stone-500">
        <span>Target: {targetFormatted}</span>
        <span>
          {clamped >= 100
            ? "Target reached"
            : `${remainingFormatted} remaining`}
        </span>
      </div>
    </div>
  );
}
