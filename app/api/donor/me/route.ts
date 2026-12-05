import { NextResponse } from "next/server";
import { z } from "zod";
import { getDonorSession } from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureVerifiedDonorProfile } from "@/modules/donors/link-profile";
import type { Donor } from "@/types/domain";

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(160),
  mobile_number: z.string().trim().min(7).max(30),
  postal_address: z
    .string()
    .trim()
    .min(5, "Postal address is required for official receipts.")
    .max(500),
});

async function resolveCurrentDonor(): Promise<{
  donor: Donor | null;
  actorId: string | null;
  error: string | null;
}> {
  const donorSession = await getDonorSession();
  const admin = createSupabaseAdminClient();

  if (donorSession) {
    const { data } = await admin
      .from("donors")
      .select("*")
      .eq("id", donorSession.donorId)
      .eq("is_deleted", false)
      .maybeSingle();

    if (!data) {
      return { donor: null, actorId: null, error: "Donor profile not found." };
    }
    return { donor: data as Donor, actorId: null, error: null };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { donor: null, actorId: null, error: "Authentication required." };
  }

  const { donor, error } = await ensureVerifiedDonorProfile(user);
  return { donor, actorId: user.id, error };
}

export async function GET() {
  const { donor, error } = await resolveCurrentDonor();
  if (error || !donor) {
    return NextResponse.json(
      { error: error || "Authentication required." },
      { status: error === "Authentication required." ? 401 : 403 }
    );
  }

  const admin = createSupabaseAdminClient();
  const [requestsRes, donationsRes, campaignsRes] = await Promise.all([
    admin
      .from("donation_requests")
      .select("*, campaigns(id, name, slug)")
      .eq("donor_id", donor.id)
      .eq("is_deleted", false)
      .order("created_at", { ascending: false }),
    admin
      .from("donations")
      .select(
        "*, campaigns(id, name, slug), receipts(id, receipt_number, status, issue_date)"
      )
      .eq("donor_id", donor.id)
      .eq("is_deleted", false)
      .order("donation_date", { ascending: false }),
    admin
      .from("campaigns")
      .select("id, name, slug")
      .eq("is_deleted", false)
      .eq("status", "active")
      .order("name", { ascending: true }),
  ]);

  // Strip sensitive auth columns before returning to client
  const safeDonor = {
    id: donor.id,
    donor_code: donor.donor_code,
    full_name: donor.full_name,
    mobile_number: donor.mobile_number,
    email: donor.email,
    postal_address: donor.postal_address,
    is_email_verified: donor.is_email_verified,
  };

  return NextResponse.json({
    donor: safeDonor,
    requests: requestsRes.data ?? [],
    donations: donationsRes.data ?? [],
    campaigns: campaignsRes.data ?? [],
  });
}

export async function PATCH(request: Request) {
  const { donor, actorId, error } = await resolveCurrentDonor();
  if (error || !donor) {
    return NextResponse.json(
      { error: error || "Authentication required." },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: updated, error: updErr } = await admin
    .from("donors")
    .update({
      full_name: parsed.data.full_name,
      mobile_number: parsed.data.mobile_number.replace(/\s+/g, ""),
      postal_address: parsed.data.postal_address || null,
      updated_by: actorId,
    })
    .eq("id", donor.id)
    .select()
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    actor_id: actorId,
    actor_role: "donor",
    action: "donor.self_updated",
    entity_type: "donor",
    entity_id: donor.id,
    previous_values: {
      full_name: donor.full_name,
      mobile_number: donor.mobile_number,
      postal_address: donor.postal_address,
    },
    new_values: {
      full_name: updated.full_name,
      mobile_number: updated.mobile_number,
      postal_address: updated.postal_address,
    },
  });

  return NextResponse.json({ donor: updated });
}
