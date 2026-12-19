import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const ALLOWED_SIG_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_SIG_BYTES = 2 * 1024 * 1024; // 2 MB

const settingsSchema = z.object({
  secretary_name: z.string().trim().max(120).default(""),
  secretary_title: z.string().trim().max(120).default("President"),
  treasurer_name: z.string().trim().max(120).default(""),
  treasurer_title: z.string().trim().max(120).default("Treasurer"),
});

async function uploadSignatureFile(
  supabase: Parameters<typeof requireAuthenticatedPermission>[0] extends never
    ? never
    : // eslint-disable-next-line @typescript-eslint/no-explicit-any
      any,
  file: FormDataEntryValue | null,
  prefix: string
): Promise<{ path?: string; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return {};
  if (!ALLOWED_SIG_TYPES.has(file.type)) {
    return { error: "Signature image must be PNG or JPEG." };
  }
  if (file.size > MAX_SIG_BYTES) {
    return { error: "Signature image must be 2 MB or smaller." };
  }
  const ext = file.type === "image/png" ? "png" : "jpg";
  const storagePath = `${prefix}-${Date.now()}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadErr } = await supabase.storage
    .from("receipt-signatures")
    .upload(storagePath, bytes, { contentType: file.type, upsert: true });
  if (uploadErr) {
    return { error: `Signature upload failed: ${uploadErr.message}` };
  }
  return { path: storagePath };
}

export async function GET() {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from("receipt_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    settings: data ?? {
      id: "default",
      secretary_name: "",
      secretary_title: "President",
      secretary_signature_path: null,
      treasurer_name: "",
      treasurer_title: "Treasurer",
      treasurer_signature_path: null,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("receipt:approve_cancellation");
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

  const parsed = settingsSchema.safeParse({
    secretary_name: formData.get("secretary_name") ?? "",
    secretary_title: formData.get("secretary_title") ?? "President",
    treasurer_name: formData.get("treasurer_name") ?? "",
    treasurer_title: formData.get("treasurer_title") ?? "Treasurer",
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing } = await auth.supabase
    .from("receipt_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  const secUpload = await uploadSignatureFile(
    auth.supabase,
    formData.get("secretary_signature"),
    "secretary-signature"
  );
  if (secUpload.error) {
    return NextResponse.json({ error: secUpload.error }, { status: 400 });
  }

  const tresUpload = await uploadSignatureFile(
    auth.supabase,
    formData.get("treasurer_signature"),
    "treasurer-signature"
  );
  if (tresUpload.error) {
    return NextResponse.json({ error: tresUpload.error }, { status: 400 });
  }

  const secretarySignaturePath: string | null =
    secUpload.path ?? existing?.secretary_signature_path ?? null;
  const treasurerSignaturePath: string | null =
    tresUpload.path ?? existing?.treasurer_signature_path ?? null;

  const { data: updated, error: updErr } = await auth.supabase
    .from("receipt_settings")
    .upsert(
      {
        id: "default",
        secretary_name: parsed.data.secretary_name,
        secretary_title: parsed.data.secretary_title || "President",
        secretary_signature_path: secretarySignaturePath,
        treasurer_name: parsed.data.treasurer_name,
        treasurer_title: parsed.data.treasurer_title || "Treasurer",
        treasurer_signature_path: treasurerSignaturePath,
        updated_by: auth.actor.userId,
      },
      { onConflict: "id" }
    )
    .select()
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "receipt_settings.updated",
    entity_type: "receipt_settings",
    entity_id: null,
    previous_values: existing,
    new_values: updated,
  });

  return NextResponse.json({ settings: updated });
}
