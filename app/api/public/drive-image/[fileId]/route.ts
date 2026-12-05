import { NextResponse } from "next/server";
import { fetchDriveFileBytes } from "@/lib/integrations/google-drive";

const DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,80}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await context.params;
  if (!DRIVE_ID_PATTERN.test(fileId)) {
    return NextResponse.json({ error: "Invalid file ID." }, { status: 400 });
  }

  try {
    const { bytes, contentType } = await fetchDriveFileBytes(fileId);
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
