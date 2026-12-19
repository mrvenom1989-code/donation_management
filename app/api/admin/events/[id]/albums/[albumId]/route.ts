import { NextResponse } from "next/server";
import { revalidatePublicEvents } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import { trashDriveFile } from "@/lib/integrations/google-drive";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const updateAlbumSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  is_published: z.boolean().optional(),
  remove_photo_url: z.string().optional(),
  soft_delete: z.boolean().optional(),
  deletion_reason: z.string().trim().max(500).optional(),
});

function extractDriveId(url: string): string | null {
  const m = url.match(/\/api\/public\/drive-image\/([a-zA-Z0-9_-]+)/);
  return m?.[1] ?? null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; albumId: string }> }
) {
  const auth = await requireAuthenticatedPermission("campaign:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: eventId, albumId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateAlbumSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("event_albums")
    .select("*")
    .eq("id", albumId)
    .eq("event_id", eventId)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Album not found." }, { status: 404 });
  }

  const input = parsed.data;
  const updates: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };
  if (input.title !== undefined) updates.title = input.title;
  if (input.description !== undefined) updates.description = input.description;
  if (input.is_published !== undefined) updates.is_published = input.is_published;

  if (input.remove_photo_url) {
    const current: string[] = Array.isArray(existing.photo_urls)
      ? existing.photo_urls
      : [];
    updates.photo_urls = current.filter((u) => u !== input.remove_photo_url);
    const driveId = extractDriveId(input.remove_photo_url);
    if (driveId) {
      await trashDriveFile(driveId).catch(() => {});
    }
  }

  if (input.soft_delete) {
    updates.is_deleted = true;
    updates.is_published = false;
    updates.deleted_at = new Date().toISOString();
    updates.deleted_by = auth.actor.userId;
    updates.deletion_reason =
      input.deletion_reason?.trim() || "Removed by administrator";
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("event_albums")
    .update(updates)
    .eq("id", albumId)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: input.soft_delete
      ? "event_album.deleted"
      : "event_album.updated",
    entity_type: "event_album",
    entity_id: albumId,
    previous_values: existing,
    new_values: updated,
    reason: input.deletion_reason ?? null,
  });

  revalidatePublicEvents();
  return NextResponse.json({ album: updated });
}
