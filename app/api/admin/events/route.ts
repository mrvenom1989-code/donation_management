import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePublicEvents } from "@/lib/cache/revalidate-public";
import { uploadEventPhotoToDrive } from "@/lib/integrations/google-drive";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const eventMetaSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
  event_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  location: z.string().trim().max(200).optional().nullable(),
  summary: z.string().trim().max(400).optional().nullable(),
  description: z.string().trim().min(5).max(5000),
  is_published: z.boolean().default(true),
});

export async function GET() {
  const auth = await requireAuthenticatedPermission("campaign:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from("community_events")
    .select("*")
    .eq("is_deleted", false)
    .order("event_date", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ events: data ?? [], role: auth.actor.role });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("campaign:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: "Multipart form data is required." },
      { status: 400 }
    );
  }

  const parsed = eventMetaSchema.safeParse({
    title: formData.get("title"),
    slug: formData.get("slug"),
    event_date: formData.get("event_date"),
    location: formData.get("location") || null,
    summary: formData.get("summary") || null,
    description: formData.get("description"),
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
    const fileName = `${parsed.data.slug}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const bytes = new Uint8Array(await item.arrayBuffer());

    if (process.env.GOOGLE_DRIVE_EVENTS_FOLDER_ID) {
      const { proxyUrl } = await uploadEventPhotoToDrive({
        fileName,
        mimeType: item.type,
        bytes,
      });
      uploadedUrls.push(proxyUrl);
    } else {
      const storagePath = `${parsed.data.slug}/${fileName}`;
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
    .from("community_events")
    .insert({
      title: parsed.data.title,
      slug: parsed.data.slug,
      event_date: parsed.data.event_date,
      location: parsed.data.location ?? null,
      summary: parsed.data.summary ?? null,
      description: parsed.data.description,
      photo_urls: uploadedUrls,
      is_published: parsed.data.is_published,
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
    action: "community_event.created",
    entity_type: "community_event",
    entity_id: data.id,
    new_values: data,
  });

  revalidatePublicEvents(data.slug);
  return NextResponse.json({ event: data }, { status: 201 });
}
