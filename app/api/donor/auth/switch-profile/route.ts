import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DONOR_SESSION_COOKIE,
  createDonorSessionToken,
  getDonorCookieOptions,
  getDonorSession,
} from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const switchSchema = z.object({
  donorId: z.string().uuid(),
});

export async function POST(request: Request) {
  const session = await getDonorSession();
  if (!session) {
    return NextResponse.json(
      { error: "Donor session required." },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile ID." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  // Strictly scoped to the authenticated session's verified email — prevents cross-email IDOR.
  const { data: target } = await admin
    .from("donors")
    .select("id, email, donor_code, full_name")
    .eq("id", parsed.data.donorId)
    .eq("is_deleted", false)
    .ilike("email", session.email)
    .maybeSingle();

  if (!target) {
    return NextResponse.json(
      { error: "Profile not found for this verified email address." },
      { status: 403 }
    );
  }

  const token = await createDonorSessionToken({
    donorId: target.id,
    email: session.email,
  });

  const res = NextResponse.json({
    ok: true,
    activeProfile: {
      id: target.id,
      donor_code: target.donor_code,
      full_name: target.full_name,
    },
  });
  res.cookies.set(DONOR_SESSION_COOKIE, token, getDonorCookieOptions());
  return res;
}
