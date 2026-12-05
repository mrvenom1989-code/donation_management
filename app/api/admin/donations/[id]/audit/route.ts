import { NextResponse } from "next/server";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  // Fetch audit logs for this donation AND any receipts linked to this donation
  const { data: receipts } = await auth.supabase
    .from("receipts")
    .select("id")
    .eq("donation_id", id);

  const entityIds = [id, ...(receipts ?? []).map((r) => String(r.id))];

  const { data: logs, error } = await auth.supabase
    .from("audit_logs")
    .select("id, actor_id, actor_role, action, entity_type, entity_id, previous_values, new_values, reason, created_at")
    .in("entity_id", entityIds)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const actorIds = Array.from(
    new Set((logs ?? []).map((l) => l.actor_id).filter(Boolean))
  ) as string[];

  const actorMap = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profiles } = await auth.supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", actorIds);
    for (const p of profiles ?? []) {
      actorMap.set(String(p.id), `${p.full_name} (${p.email})`);
    }
  }

  const enriched = (logs ?? []).map((l) => ({
    ...l,
    actor_display: l.actor_id
      ? actorMap.get(String(l.actor_id)) ?? l.actor_role ?? "System"
      : l.actor_role ?? "System",
  }));

  return NextResponse.json({ logs: enriched });
}
