import { NextResponse } from "next/server";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const { data: att, error: fetchErr } = await auth.supabase
    .from("attachments")
    .select("*")
    .eq("id", id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (fetchErr || !att) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  const { data: blob, error: dlErr } = await auth.supabase.storage
    .from(att.storage_bucket)
    .download(att.storage_path);

  if (dlErr || !blob) {
    return NextResponse.json(
      { error: dlErr?.message || "Failed to download file." },
      { status: 400 }
    );
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": att.mime_type,
      "Content-Disposition": `attachment; filename="${att.file_name}"`,
    },
  });
}
