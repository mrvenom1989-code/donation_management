import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    timezone: "Asia/Kolkata",
    timestampUtc: new Date().toISOString(),
  });
}
