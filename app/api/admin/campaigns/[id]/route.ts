import { NextResponse } from "next/server";
import { revalidatePublicSite } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const updateCampaignSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens.")
    .optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  target_amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid target amount format."))
    .optional(),
  start_date: z.string().trim().optional().nullable(),
  end_date: z.string().trim().optional().nullable(),
  status: z.enum(["draft", "active", "paused", "completed", "closed"]).optional(),
  soft_delete: z.boolean().optional(),
  restore: z.boolean().optional(),
  deletion_reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("campaign:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("campaigns")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  const input = parsed.data;
  if (input.target_amount !== undefined && Number(input.target_amount) <= 0) {
    return NextResponse.json(
      { error: "Target amount must be greater than zero." },
      { status: 400 }
    );
  }
  const nextStart =
    input.start_date !== undefined ? input.start_date || null : existing.start_date;
  const nextEnd =
    input.end_date !== undefined ? input.end_date || null : existing.end_date;
  if (nextStart && nextEnd && nextEnd < nextStart) {
    return NextResponse.json(
      { error: "End date cannot be earlier than start date." },
      { status: 400 }
    );
  }
  if (input.soft_delete && (!input.deletion_reason || !input.deletion_reason.trim())) {
    return NextResponse.json(
      { error: "A deletion reason is required for soft deletion." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };
  if (input.name !== undefined) updates.name = input.name;
  if (input.slug !== undefined) updates.slug = input.slug;
  if (input.description !== undefined) updates.description = input.description;
  if (input.target_amount !== undefined) updates.target_amount = input.target_amount;
  if (input.start_date !== undefined) updates.start_date = input.start_date || null;
  if (input.end_date !== undefined) updates.end_date = input.end_date || null;
  if (input.status !== undefined) updates.status = input.status;
  if (input.soft_delete) {
    updates.is_deleted = true;
    updates.deleted_at = new Date().toISOString();
    updates.deleted_by = auth.actor.userId;
    updates.deletion_reason = input.deletion_reason;
  } else if (input.restore) {
    updates.is_deleted = false;
    updates.deleted_at = null;
    updates.deleted_by = null;
    updates.deletion_reason = null;
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("campaigns")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (updateError) {
    if (
      updateError.code === "23505" ||
      /campaigns_slug_key|duplicate key/i.test(updateError.message)
    ) {
      return NextResponse.json(
        { error: "A campaign with this URL slug already exists. Please choose a different slug." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Unable to update campaign." }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: input.soft_delete
      ? "campaign.soft_deleted"
      : input.restore
      ? "campaign.restored"
      : "campaign.updated",
    entity_type: "campaign",
    entity_id: id,
    previous_values: existing,
    new_values: updated,
    reason: input.deletion_reason ?? null,
  });

  revalidatePublicSite();
  return NextResponse.json({ campaign: updated });
}
