import type { PublicLeaderboardItem } from "@/modules/public/formatting";

interface LeaderboardTableProps {
  entries: PublicLeaderboardItem[];
}

export function LeaderboardTable({ entries }: LeaderboardTableProps) {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
        No verified public contributions recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left text-xs font-semibold uppercase tracking-wide text-stone-500">
            <tr>
              <th scope="col" className="px-4 py-3 w-16">
                Rank
              </th>
              <th scope="col" className="px-4 py-3">
                Contributor
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Public Donations
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Lifetime Verified Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 bg-white">
            {entries.map((entry) => (
              <tr key={`${entry.rank}-${entry.displayName}`}>
                <td className="px-4 py-3 font-semibold text-amber-800">
                  #{entry.rank}
                </td>
                <td className="px-4 py-3 font-medium text-stone-900">
                  {entry.displayName}
                </td>
                <td className="px-4 py-3 text-right text-stone-600">
                  {entry.publicDonationCount}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-stone-900">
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
