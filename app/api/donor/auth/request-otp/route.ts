import { NextResponse } from "next/server";
import { z } from "zod";
import { generateNumericOtp, hashOtpCode } from "@/lib/auth/donor-session";
import { sendDonorOtpEmailViaGmail } from "@/lib/integrations/gmail";
import { getInstitutionDetails } from "@/lib/institution";
import { formatFullName, splitFullNameFallback } from "@/lib/utilities/donor-fields";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const requestOtpSchema = z.object({
  email: z.string().trim().email().max(200),
  first_name: z.string().trim().min(1).max(80).optional(),
  last_name: z.string().trim().min(1).max(80).optional(),
  full_name: z.string().trim().min(2).max(160).optional(),
  mobile_number: z.string().trim().min(7).max(30).optional(),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = requestOtpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid email address and details." },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const admin = createSupabaseAdminClient();

  const { data: existing } = await admin
    .from("donors")
    .select("id, full_name, email")
    .eq("is_deleted", false)
    .ilike("email", normalizedEmail)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const otp = generateNumericOtp();
  const otpHash = hashOtpCode(normalizedEmail, otp);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  let targetName = existing?.full_name ?? parsed.data.full_name ?? "";

  if (existing) {
    const { error: updErr } = await admin
      .from("donors")
      .update({
        otp_code_hash: otpHash,
        otp_expires_at: expiresAt,
        otp_attempts: 0,
      })
      .eq("id", existing.id);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }
  } else {
    let firstName = parsed.data.first_name?.trim() ?? "";
    let lastName = parsed.data.last_name?.trim() ?? "";
    if ((!firstName || !lastName) && parsed.data.full_name) {
      const split = splitFullNameFallback(parsed.data.full_name);
      firstName = firstName || split.firstName;
      lastName = lastName || split.lastName;
    }

    if (!firstName || !lastName || !parsed.data.mobile_number) {
      return NextResponse.json(
        {
          error:
            "First name, last name, and mobile number are required for new donor registration.",
          requiresDetails: true,
        },
        { status: 400 }
      );
    }

    const fullName = formatFullName(firstName, lastName);
    targetName = fullName;
    const { error: insErr } = await admin.from("donors").insert({
      donor_code: "",
      first_name: firstName,
      last_name: lastName,
      full_name: fullName,
      mobile_number: parsed.data.mobile_number.replace(/\s+/g, ""),
      email: normalizedEmail,
      address_line1: null,
      address_line2: null,
      city: null,
      province: null,
      postal_code: null,
      postal_address: null,
      is_email_verified: false,
      otp_code_hash: otpHash,
      otp_expires_at: expiresAt,
      otp_attempts: 0,
    });

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 400 });
    }
  }

  try {
    const institution = getInstitutionDetails();
    await sendDonorOtpEmailViaGmail({
      to: normalizedEmail,
      fullName: targetName || "Valued Donor",
      otp,
      institutionName: institution.name,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to send OTP email.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: `Verification code sent to ${normalizedEmail}.`,
  });
}
