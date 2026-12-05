import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const ALLOWED_SIG_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_SIG_BYTES = 2 * 1024 * 1024; // 2 MB

const settingsSchema = z.object({
  signatory_name: z.string().trim().max(120).default(""),
  signatory_title: z.string().trim().max(120).default(""),
});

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
      signatory_name: "",
      signatory_title: "",
      signature_storage_path: null,
    },
  });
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

  const parsed = settingsSchema.safeParse({
    signatory_name: formData.get("signatory_name") ?? "",
    signatory_title: formData.get("signatory_title") ?? "",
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

  let signatureStoragePath: string | null =
    existing?.signature_storage_path ?? null;

  const file = formData.get("signature");
  if (file instanceof File && file.size > 0) {
    if (!ALLOWED_SIG_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Signature image must be PNG or JPEG." },
        { status: 400 }
      );
    }
    if (file.size > MAX_SIG_BYTES) {
      return NextResponse.json(
        { error: "Signature image must be 2 MB or smaller." },
        { status: 400 }
      );
    }

    const ext = file.type === "image/png" ? "png" : "jpg";
    const storagePath = `authorized-signature-${Date.now()}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: uploadErr } = await auth.supabase.storage
      .from("receipt-signatures")
      .upload(storagePath, bytes, { contentType: file.type, upsert: true });

    if (uploadErr) {
      return NextResponse.json(
        { error: `Signature upload failed: ${uploadErr.message}` },
        { status: 400 }
      );
    }
    signatureStoragePath = storagePath;
  }

  const { data: updated, error: updErr } = await auth.supabase
    .from("receipt_settings")
    .upsert(
      {
        id: "default",
        signatory_name: parsed.data.signatory_name,
        signatory_title: parsed.data.signatory_title,
        signature_storage_path: signatureStoragePath,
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
