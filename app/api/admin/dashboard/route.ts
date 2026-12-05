import { NextResponse } from "next/server";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { computeDashboardAnalytics } from "@/modules/reports/analytics";

export async function GET() {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from("donations")
    .select(
      "donor_id, amount, donation_date, payment_method, payment_status, is_deleted, campaigns(name)"
    )
    .eq("is_deleted", false);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rows = (data ?? []).map((d) => {
    const camp = Array.isArray(d.campaigns) ? d.campaigns[0] : d.campaigns;
    return {
      donor_id: String(d.donor_id),
      amount: String(d.amount),
      donation_date: String(d.donation_date),
      payment_method: String(d.payment_method),
      payment_status: String(d.payment_status),
      is_deleted: Boolean(d.is_deleted),
      campaign_name: camp?.name ? String(camp.name) : null,
    };
  });

  return NextResponse.json({ analytics: computeDashboardAnalytics(rows) });
}
