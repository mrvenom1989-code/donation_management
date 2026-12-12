import { NextResponse } from "next/server";
import { fetchDriveFileBytes } from "@/lib/integrations/google-drive";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,80}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  if (!DRIVE_ID_PATTERN.test(fileId)) {
    return NextResponse.json({ error: "Invalid file ID." }, { status: 400 });
  }

  // Only allow streaming files that are explicitly referenced by a published
  // community event or album (prevents IDOR access to private receipt PDFs).
  const expectedPath = `/api/public/drive-image/${fileId}`;
  const admin = createSupabaseAdminClient();
  const [eventMatch, albumMatch] = await Promise.all([
    admin
      .from("community_events")
      .select("id")
      .eq("is_deleted", false)
      .eq("is_published", true)
      .contains("photo_urls", [expectedPath])
      .limit(1)
      .maybeSingle(),
    admin
      .from("event_albums")
      .select("id")
      .eq("is_deleted", false)
      .eq("is_published", true)
      .contains("photo_urls", [expectedPath])
      .limit(1)
      .maybeSingle(),
  ]);

  if (!eventMatch.data && !albumMatch.data) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }

  try {
    const { bytes, contentType } = await fetchDriveFileBytes(fileId);
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ error: "Forbidden file type." }, { status: 403 });
    }
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}
