import { NextResponse } from "next/server";
import { revalidatePublicEvents } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import {
  trashDriveFile,
  uploadEventPhotoToDrive,
} from "@/lib/integrations/google-drive";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const updateEventSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  event_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  location: z.string().trim().max(200).nullable().optional(),
  summary: z.string().trim().max(400).nullable().optional(),
  description: z.string().trim().min(5).max(5000).optional(),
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
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("campaign:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const { data: existing, error: fetchError } = await auth.supabase
    .from("community_events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const files = formData.getAll("photos");
    const addedUrls: string[] = [];

    for (const item of files) {
      if (!(item instanceof File) || item.size === 0) continue;
      if (!ALLOWED_IMAGE_TYPES.has(item.type)) {
        return NextResponse.json(
          { error: `Unsupported image type: ${item.type}.` },
          { status: 400 }
        );
      }
      if (item.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: `Image "${item.name}" exceeds 5 MB limit.` },
          { status: 400 }
        );
      }
      const ext =
        item.type === "image/png"
          ? "png"
          : item.type === "image/webp"
          ? "webp"
          : "jpg";
      const fileName = `${existing.slug}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const bytes = new Uint8Array(await item.arrayBuffer());

      if (process.env.GOOGLE_DRIVE_EVENTS_FOLDER_ID) {
        const { proxyUrl } = await uploadEventPhotoToDrive({
          fileName,
          mimeType: item.type,
          bytes,
        });
        addedUrls.push(proxyUrl);
      } else {
        const storagePath = `${existing.slug}/${fileName}`;
        const { error: uploadError } = await auth.supabase.storage
          .from("event-photos")
          .upload(storagePath, bytes, { contentType: item.type, upsert: false });
        if (uploadError) {
          return NextResponse.json(
            { error: `Photo upload failed: ${uploadError.message}` },
            { status: 400 }
          );
        }
        const {
          data: { publicUrl },
        } = auth.supabase.storage.from("event-photos").getPublicUrl(storagePath);
        addedUrls.push(publicUrl);
      }
    }

    const nextPhotos = [...(existing.photo_urls ?? []), ...addedUrls];
    const { data: updated, error: updErr } = await auth.supabase
      .from("community_events")
      .update({ photo_urls: nextPhotos, updated_by: auth.actor.userId })
      .eq("id", id)
      .select()
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }
    revalidatePublicEvents(updated.slug);
    return NextResponse.json({ event: updated });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const updates: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };
  if (input.title !== undefined) updates.title = input.title;
  if (input.event_date !== undefined) updates.event_date = input.event_date;
  if (input.location !== undefined) updates.location = input.location;
  if (input.summary !== undefined) updates.summary = input.summary;
  if (input.description !== undefined) updates.description = input.description;
  if (input.is_published !== undefined) updates.is_published = input.is_published;

  if (input.remove_photo_url) {
    const currentPhotos: string[] = Array.isArray(existing.photo_urls)
      ? existing.photo_urls
      : [];
    updates.photo_urls = currentPhotos.filter(
      (u) => u !== input.remove_photo_url
    );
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
    .from("community_events")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: input.soft_delete
      ? "community_event.deleted"
      : "community_event.updated",
    entity_type: "community_event",
    entity_id: id,
    previous_values: existing,
    new_values: updated,
    reason: input.deletion_reason ?? null,
  });

  revalidatePublicEvents(updated.slug);
    return NextResponse.json({ event: updated });
}
