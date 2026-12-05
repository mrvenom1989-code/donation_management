import { NextResponse } from "next/server";
import {
  DONOR_SESSION_COOKIE,
  getDonorCookieOptions,
} from "@/lib/auth/donor-session";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DONOR_SESSION_COOKIE, "", getDonorCookieOptions(0));
  return res;
}
