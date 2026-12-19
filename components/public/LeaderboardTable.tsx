import type { PublicLeaderboardItem } from "@/modules/public/formatting";

interface LeaderboardTableProps {
  entries: PublicLeaderboardItem[];
}

function getRankBadge(rank: number) {
  if (rank === 1) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-50 text-xs font-extrabold text-amber-700 shadow-sm">
        #1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-slate-300 bg-slate-100 text-xs font-extrabold text-slate-700 shadow-sm">
        #2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-orange-300 bg-orange-50 text-xs font-extrabold text-orange-800 shadow-sm">
        #3
      </span>
    );
  }
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center text-xs font-bold text-stone-500">
      #{rank}
    </span>
  );
}

function getRowAccent(rank: number): string {
  if (rank === 1) return "bg-amber-50/60 hover:bg-amber-50";
  if (rank === 2) return "bg-slate-50/80 hover:bg-slate-100/70";
  if (rank === 3) return "bg-orange-50/45 hover:bg-orange-50/80";
  return "bg-white hover:bg-stone-50/70";
}

export function LeaderboardTable({ entries }: LeaderboardTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white px-3.5 sm:px-5 py-4">
        <div>
          <h3 className="text-base font-bold text-stone-900">
            Public Contributor Leaderboard
          </h3>
        </div>
        <span className="text-xs font-medium text-stone-500">
          Showing {entries.length} contributor{entries.length === 1 ? "" : "s"}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="p-8 text-center text-sm text-stone-500">
          No verified public contributions recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto min-w-0">
          <table className="w-full divide-y divide-stone-100 text-xs sm:text-sm">
            <thead className="bg-stone-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              <tr>
                <th scope="col" className="px-2.5 sm:px-4 py-3 w-12 sm:w-20">
                  Rank
                </th>
                <th scope="col" className="px-2 sm:px-4 py-3">
                  Contributor
                </th>
                <th scope="col" className="hidden sm:table-cell px-4 py-3 text-right">
                  Donations
                </th>
                <th scope="col" className="px-2.5 sm:px-4 py-3 text-right whitespace-nowrap">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {entries.map((entry) => (
                <tr
                  key={`${entry.rank}-${entry.displayName}`}
                  className={`transition-colors ${getRowAccent(entry.rank)}`}
                >
                  <td className="px-2.5 sm:px-4 py-3 whitespace-nowrap">
                    {getRankBadge(entry.rank)}
                  </td>
                  <td className="px-2 sm:px-4 py-3 min-w-0 max-w-[160px] sm:max-w-none">
                    <div className="font-semibold text-stone-900 truncate">
                      {entry.displayName}
                    </div>
                    <div className="sm:hidden text-[11px] text-stone-500 mt-0.5">
                      {entry.publicDonationCount} gift
                      {entry.publicDonationCount === 1 ? "" : "s"}
                    </div>
                  </td>
                  <td className="hidden sm:table-cell px-4 py-3 text-right whitespace-nowrap">
                    <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                      {entry.publicDonationCount}
                    </span>
                  </td>
                  <td className="px-2.5 sm:px-4 py-3 text-right font-bold text-[#8B0000] whitespace-nowrap">
                    {entry.lifetimeFormatted}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
