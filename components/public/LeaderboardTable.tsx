import type { PublicLeaderboardItem } from "@/modules/public/formatting";

interface LeaderboardTableProps {
  entries: PublicLeaderboardItem[];
}

export function LeaderboardTable({ entries }: LeaderboardTableProps) {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-amber-200/80 bg-white p-8 text-center text-sm text-stone-500 shadow-sm">
        No verified public contributions recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-amber-100 text-sm">
          <thead className="bg-amber-50/70 text-left text-xs font-semibold uppercase tracking-wide text-stone-700 border-b border-amber-200/80">
            <tr>
              <th scope="col" className="px-4 py-3.5 w-16">
                Rank
              </th>
              <th scope="col" className="px-4 py-3.5">
                Contributor
              </th>
              <th scope="col" className="px-4 py-3.5 text-right">
                Public Donations
              </th>
              <th scope="col" className="px-4 py-3.5 text-right">
                Lifetime Verified Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-amber-50 bg-white">
            {entries.map((entry) => (
              <tr
                key={`${entry.rank}-${entry.displayName}`}
                className="hover:bg-amber-50/40 transition-colors"
              >
                <td className="px-3 sm:px-4 py-3.5 font-bold text-[#EA580C] whitespace-nowrap">
                  #{entry.rank}
                </td>
                <td className="px-3 sm:px-4 py-3.5 font-semibold text-stone-900">
                  {entry.displayName}
                </td>
                <td className="px-3 sm:px-4 py-3.5 text-right text-stone-600 whitespace-nowrap">
                  {entry.publicDonationCount}
                </td>
                <td className="px-3 sm:px-4 py-3.5 text-right font-bold text-[#7F1D1D] whitespace-nowrap">
                  {entry.lifetimeFormatted}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
