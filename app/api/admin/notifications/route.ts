import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const markReadSchema = z.object({
  notification_id: z.string().uuid().optional(),
  mark_all: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rows = data ?? [];
  const unreadCount = rows.filter((n) => !n.is_read).length;

  return NextResponse.json({ notifications: rows, unreadCount });
}

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedPermission("donation_request:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const now = new Date().toISOString();
  if (parsed.data.mark_all) {
    await auth.supabase
      .from("notifications")
      .update({ is_read: true, read_at: now })
      .eq("is_read", false);
  } else if (parsed.data.notification_id) {
    await auth.supabase
      .from("notifications")
      .update({ is_read: true, read_at: now })
      .eq("id", parsed.data.notification_id);
  }

  return NextResponse.json({ ok: true });
}
