import { NextResponse } from "next/server";
import { getDonorSession } from "@/lib/auth/donor-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const donorSession = await getDonorSession();
  if (donorSession) {
    return NextResponse.json({ signedIn: true, isDonor: true });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ signedIn: false, isDonor: false });
  }

  const { data: prof } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  return NextResponse.json({
    signedIn: true,
    isDonor: prof?.role === "donor",
    role: prof?.role ?? null,
  });
}
