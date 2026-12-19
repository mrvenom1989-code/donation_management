import { NextResponse } from "next/server";
import { revalidatePublicEvents } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import { uploadEventPhotoToDrive } from "@/lib/integrations/google-drive";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const createAlbumSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  display_order: z.coerce.number().int().min(0).default(0),
  is_published: z.boolean().default(true),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("campaign:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const [eventRes, albumsRes] = await Promise.all([
    auth.supabase
      .from("community_events")
      .select("id, title, slug, event_date")
      .eq("id", id)
      .eq("is_deleted", false)
      .maybeSingle(),
    auth.supabase
      .from("event_albums")
      .select("*")
      .eq("event_id", id)
      .eq("is_deleted", false)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (eventRes.error || !eventRes.data) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  if (albumsRes.error) {
    return NextResponse.json({ error: albumsRes.error.message }, { status: 400 });
  }

  return NextResponse.json({
    event: eventRes.data,
    albums: albumsRes.data ?? [],
    role: auth.actor.role,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("campaign:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id: eventId } = await context.params;
  const { data: eventRow, error: eventErr } = await auth.supabase
    .from("community_events")
    .select("id, slug")
    .eq("id", eventId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (eventErr || !eventRow) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: "Multipart form data is required." },
      { status: 400 }
    );
  }

  const parsed = createAlbumSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || null,
    display_order: formData.get("display_order") ?? 0,
    is_published: formData.get("is_published") !== "false",
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const uploadedUrls: string[] = [];
  const files = formData.getAll("photos");

  for (const item of files) {
    if (!(item instanceof File) || item.size === 0) continue;
    if (!ALLOWED_IMAGE_TYPES.has(item.type)) {
      return NextResponse.json(
        { error: `Unsupported image type: ${item.type}. Use JPEG, PNG, or WebP.` },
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
    const fileName = `${eventRow.slug}-album-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const bytes = new Uint8Array(await item.arrayBuffer());

    if (process.env.GOOGLE_DRIVE_EVENTS_FOLDER_ID) {
      const { proxyUrl } = await uploadEventPhotoToDrive({
        fileName,
        mimeType: item.type,
        bytes,
      });
      uploadedUrls.push(proxyUrl);
    } else {
      const storagePath = `${eventRow.slug}/albums/${fileName}`;
      const { error: uploadError } = await auth.supabase.storage
        .from("event-photos")
        .upload(storagePath, bytes, { contentType: item.type, upsert: false });

      if (uploadError) {
        return NextResponse.json(
          { error: `Photo upload failed: ${uploadError.message}` },
          { status: 400 }
        );
      }

      const { data: publicUrlData } = auth.supabase.storage
        .from("event-photos")
        .getPublicUrl(storagePath);
      uploadedUrls.push(publicUrlData.publicUrl);
    }
  }

  const { data, error } = await auth.supabase
    .from("event_albums")
    .insert({
      event_id: eventId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      display_order: parsed.data.display_order,
      is_published: parsed.data.is_published,
      photo_urls: uploadedUrls,
      created_by: auth.actor.userId,
      updated_by: auth.actor.userId,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "event_album.created",
    entity_type: "event_album",
    entity_id: data.id,
    new_values: data,
  });

  revalidatePublicEvents(eventRow.slug);
  return NextResponse.json({ album: data }, { status: 201 });
}
