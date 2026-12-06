import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const uuidSchema = z.string().uuid();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const donationId = searchParams.get("donationId");
  const expenseId = searchParams.get("expenseId");

  const entityType = expenseId ? "expense" : "donation";
  const rawId = expenseId ?? donationId;
  const auth = await requireAuthenticatedPermission(
    entityType === "expense" ? "expense:read_all" : "donation:read_all"
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = uuidSchema.safeParse(rawId);
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Valid ${entityType}Id is required.` },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("attachments")
    .select("id, file_name, mime_type, file_size_bytes, created_at")
    .eq("entity_type", entityType)
    .eq("entity_id", parsed.data)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ attachments: data ?? [] });
}

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: "Multipart form data is required." },
      { status: 400 }
    );
  }

  const donationId = formData.get("donation_id");
  const expenseId = formData.get("expense_id");
  const entityType = expenseId ? "expense" : "donation";
  const rawId = expenseId ?? donationId;

  const auth = await requireAuthenticatedPermission(
    entityType === "expense" ? "expense:update" : "donation:update"
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsedId = uuidSchema.safeParse(rawId);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: `Valid ${entityType}_id is required.` },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "A file is required." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Unsupported file type. Allowed: PDF, JPEG, PNG, WebP." },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 10 MB limit." },
      { status: 400 }
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const folder = entityType === "expense" ? "expenses" : "donations";
  const storagePath = `${folder}/${parsedId.data}/${Date.now()}-${safeName}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  const { error: uploadErr } = await auth.supabase.storage
    .from("donation-attachments")
    .upload(storagePath, bytes, { contentType: file.type, upsert: false });

  if (uploadErr) {
    return NextResponse.json(
      { error: `Upload failed: ${uploadErr.message}` },
      { status: 400 }
    );
  }

  const { data: attachment, error: dbErr } = await auth.supabase
    .from("attachments")
    .insert({
      entity_type: entityType,
      entity_id: parsedId.data,
      storage_bucket: "donation-attachments",
      storage_path: storagePath,
      file_name: file.name,
      mime_type: file.type,
      file_size_bytes: file.size,
      uploaded_by: auth.actor.userId,
      created_by: auth.actor.userId,
      updated_by: auth.actor.userId,
    })
    .select()
    .single();

  if (dbErr) {
    return NextResponse.json({ error: dbErr.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "attachment.uploaded",
    entity_type: "attachment",
    entity_id: attachment.id,
    new_values: {
      target_type: entityType,
      target_id: parsedId.data,
      file_name: file.name,
      mime_type: file.type,
    },
  });

  return NextResponse.json({ attachment }, { status: 201 });
}
