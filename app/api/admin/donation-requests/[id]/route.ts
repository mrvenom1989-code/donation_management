import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const updateRequestSchema = z.object({
  status: z.enum(["pending", "contacted", "converted", "cancelled"]),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("donation_request:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("donation_requests")
    .select("*")
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Donation request not found." },
      { status: 404 }
    );
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("donation_requests")
    .update({
      status: parsed.data.status,
      notes: parsed.data.notes ?? existing.notes,
      updated_by: auth.actor.userId,
    })
    .eq("id", id)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "donation_request.updated",
    entity_type: "donation_request",
    entity_id: id,
    previous_values: { status: existing.status },
    new_values: { status: updated.status },
  });

  return NextResponse.json({ request: updated });
}
