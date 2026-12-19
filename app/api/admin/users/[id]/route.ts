import { NextResponse } from "next/server";
import { z } from "zod";
import { canCreateRole } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import type { AppRole } from "@/types/domain";

const updateUserSchema = z.object({
  role: z
    .enum([
      "super_admin",
      "administrator",
      "donation_manager",
      "campaign_manager",
      "auditor",
      "donor",
    ])
    .optional(),
  is_active: z.boolean().optional(),
  soft_delete: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("user:manage_operational");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const existingRole = existing.role as AppRole;
  if (existingRole === "super_admin" && auth.actor.role !== "super_admin") {
    return NextResponse.json(
      { error: "Forbidden: Administrators cannot modify Super Admin accounts." },
      { status: 403 }
    );
  }

  const input = parsed.data;
  if (input.role && !canCreateRole(auth.actor.role, input.role as AppRole)) {
    return NextResponse.json(
      {
        error: `Forbidden: role "${auth.actor.role}" cannot assign "${input.role}".`,
      },
      { status: 403 }
    );
  }

  if (input.soft_delete && (!input.reason || !input.reason.trim())) {
    return NextResponse.json(
      { error: "A reason is required to deactivate/soft-delete a user." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };
  if (input.role !== undefined) updates.role = input.role;
  if (input.is_active !== undefined) updates.is_active = input.is_active;
  if (input.soft_delete) {
    updates.is_deleted = true;
    updates.is_active = false;
    updates.deleted_at = new Date().toISOString();
    updates.deleted_by = auth.actor.userId;
    updates.deletion_reason = input.reason;
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("profiles")
    .update(updates)
    .eq("id", id)
    .select("id, first_name, last_name, full_name, email, role, is_active, is_deleted, created_at")
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: input.soft_delete ? "user.soft_deleted" : "user.updated",
    entity_type: "profile",
    entity_id: id,
    previous_values: { role: existing.role, is_active: existing.is_active },
    new_values: { role: updated.role, is_active: updated.is_active },
    reason: input.reason ?? null,
  });

  return NextResponse.json({ user: updated });
}
