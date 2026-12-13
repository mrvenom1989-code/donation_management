import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DONOR_SESSION_COOKIE,
  createDonorSessionToken,
  getDonorCookieOptions,
  hashDonorPassword,
  hashOtpCode,
} from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const verifySchema = z.object({
  email: z.string().trim().email(),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128)
    .refine(
      (v) => v.trim().length >= 8 && v === v.trim(),
      "Password must be at least 8 non-space characters with no leading or trailing spaces."
    ),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const admin = createSupabaseAdminClient();

  const { data: donor } = await admin
    .from("donors")
    .select("id, email, donor_code, otp_code_hash, otp_expires_at, otp_attempts")
    .eq("is_deleted", false)
    .ilike("email", normalizedEmail)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!donor || !donor.otp_code_hash || !donor.otp_expires_at) {
    return NextResponse.json(
      { error: "No active verification code found. Please request a new OTP." },
      { status: 400 }
    );
  }

  if (Number(donor.otp_attempts ?? 0) >= 5) {
    return NextResponse.json(
      { error: "Too many failed attempts. Please request a new OTP." },
      { status: 429 }
    );
  }

  if (new Date(donor.otp_expires_at).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "Verification code expired. Please request a new OTP." },
      { status: 400 }
    );
  }

  const expectedHash = hashOtpCode(normalizedEmail, parsed.data.otp);
  if (expectedHash !== donor.otp_code_hash) {
    await admin
      .from("donors")
      .update({ otp_attempts: Number(donor.otp_attempts ?? 0) + 1 })
      .eq("id", donor.id);

    return NextResponse.json(
      { error: "Invalid verification code." },
      { status: 400 }
    );
  }

  const passwordHash = hashDonorPassword(parsed.data.password);
  const { error: updErr } = await admin
    .from("donors")
    .update({
      password_hash: passwordHash,
      is_email_verified: true,
      otp_code_hash: null,
      otp_expires_at: null,
      otp_attempts: 0,
    })
    .eq("id", donor.id);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    actor_role: "donor",
    action: "donor.otp_verified",
    entity_type: "donor",
    entity_id: donor.id,
    new_values: { donor_code: donor.donor_code, email: normalizedEmail },
  });

  const token = await createDonorSessionToken({
    donorId: donor.id,
    email: normalizedEmail,
  });

  const res = NextResponse.json({ ok: true, donorId: donor.id });
  res.cookies.set(DONOR_SESSION_COOKIE, token, getDonorCookieOptions());
  return res;
}
