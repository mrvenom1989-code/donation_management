import type { PublicRecentDonationItem } from "@/modules/public/formatting";

interface RecentDonorsListProps {
  entries: PublicRecentDonationItem[];
}

export function RecentDonorsList({ entries }: RecentDonorsListProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm h-full flex flex-col">
      <div className="border-b border-stone-200 bg-white px-3.5 sm:px-5 py-4">
        <h3 className="text-base font-bold text-stone-900">Recent Donors</h3>
        <p className="text-xs text-stone-500 mt-0.5">
          Latest {entries.length} verified community gift
          {entries.length === 1 ? "" : "s"}
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="p-6 text-center text-xs text-stone-500">
          No recent verified donations yet.
        </div>
      ) : (
        <ul className="divide-y divide-stone-100 flex-1">
          {entries.map((item) => (
            <li
              key={item.id}
              className="px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2.5 hover:bg-stone-50/70 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-900 truncate">
                  {item.displayName}
                </p>
                <p className="text-[11px] text-stone-500 truncate">
                  {item.campaignName} &middot; {item.donationDate}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 sm:px-2.5 py-0.5 text-xs font-bold text-emerald-800 whitespace-nowrap">
                {item.amountFormatted}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
