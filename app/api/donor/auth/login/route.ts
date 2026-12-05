import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DONOR_SESSION_COOKIE,
  createDonorSessionToken,
  getDonorCookieOptions,
  verifyDonorPassword,
} from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid email and password are required." },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const admin = createSupabaseAdminClient();

  const { data: donor } = await admin
    .from("donors")
    .select("id, email, password_hash, is_email_verified")
    .eq("is_deleted", false)
    .ilike("email", normalizedEmail)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!donor || !donor.password_hash) {
    return NextResponse.json(
      {
        error:
          "Invalid credentials, or your donor password is not set yet. Use 'Register / Verify with OTP' to set your password.",
      },
      { status: 401 }
    );
  }

  if (!verifyDonorPassword(parsed.data.password, donor.password_hash)) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const token = await createDonorSessionToken({
    donorId: donor.id,
    email: normalizedEmail,
  });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(DONOR_SESSION_COOKIE, token, getDonorCookieOptions());
  return res;
}
