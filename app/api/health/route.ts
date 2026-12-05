import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    timezone: process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE || "America/Edmonton",
    timestampUtc: new Date().toISOString(),
  });
}
