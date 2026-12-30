import { NextResponse } from "next/server";
import { z } from "zod";
import { getDonorSession } from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  formatFullName,
  formatPostalAddress,
  splitFullNameFallback,
} from "@/lib/utilities/donor-fields";
import { ensureVerifiedDonorProfile } from "@/modules/donors/link-profile";
import type { Donor } from "@/types/domain";

const structuredProfileSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required.").max(80),
  last_name: z.string().trim().min(1, "Last name is required.").max(80),
  mobile_number: z.string().trim().min(7, "Enter a valid mobile number.").max(30),
  address_line1: z.string().trim().min(2, "Address Line 1 is required.").max(160),
  address_line2: z.string().trim().max(160).optional().nullable(),
  city: z.string().trim().min(2, "City is required.").max(100),
  province: z.string().trim().min(2, "Province is required.").max(100),
  postal_code: z.string().trim().min(3, "Postal code is required.").max(20),
});

const legacyProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(160),
  mobile_number: z.string().trim().min(7).max(30),
  postal_address: z
    .string()
    .trim()
    .min(5, "Postal address is required for official receipts.")
    .max(500),
});

function toSafeDonor(donor: Donor) {
  const fallback = splitFullNameFallback(donor.full_name);
  const firstName = (donor.first_name ?? "").trim() || fallback.firstName;
  const lastName = (donor.last_name ?? "").trim() || fallback.lastName;
  const addressLine1 = (donor.address_line1 ?? "").trim();
  const addressLine2 = (donor.address_line2 ?? "").trim();
  const city = (donor.city ?? "").trim();
  const province = (donor.province ?? "").trim();
  const postalCode = (donor.postal_code ?? "").trim();
  const needsProfileCompletion =
    !addressLine1 || !city || !province || !postalCode;

  return {
    id: donor.id,
    donor_code: donor.donor_code,
    first_name: firstName,
    last_name: lastName,
    full_name: donor.full_name,
    mobile_number: donor.mobile_number,
    email: donor.email,
    address_line1: addressLine1,
    address_line2: addressLine2,
    city,
    province,
    postal_code: postalCode,
    postal_address: donor.postal_address,
    is_email_verified: donor.is_email_verified,
    needs_profile_completion: needsProfileCompletion,
  };
}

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
  const [requestsRes, donationsRes, campaignsRes, familyRes] = await Promise.all([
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
    admin
      .from("donors")
      .select("id, donor_code, full_name, first_name, last_name")
      .eq("is_deleted", false)
      .ilike("email", donor.email.toLowerCase())
      .order("created_at", { ascending: true }),
  ]);

  return NextResponse.json({
    donor: toSafeDonor(donor),
    familyProfiles: (familyRes.data ?? []).map((p) => ({
      id: p.id,
      donor_code: p.donor_code,
      full_name: p.full_name,
    })),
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
  const structuredParsed = structuredProfileSchema.safeParse(body);
  let updatePayload: Record<string, unknown>;

  if (structuredParsed.success) {
    const d = structuredParsed.data;
    const postalCode = d.postal_code.toUpperCase();
    updatePayload = {
      first_name: d.first_name,
      last_name: d.last_name,
      full_name: formatFullName(d.first_name, d.last_name),
      mobile_number: d.mobile_number.replace(/\s+/g, ""),
      address_line1: d.address_line1,
      address_line2: d.address_line2?.trim() || null,
      city: d.city,
      province: d.province,
      postal_code: postalCode,
      postal_address: formatPostalAddress({
        address_line1: d.address_line1,
        address_line2: d.address_line2,
        city: d.city,
        province: d.province,
        postal_code: postalCode,
      }),
      updated_by: actorId,
    };
  } else {
    const legacyParsed = legacyProfileSchema.safeParse(body);
    if (!legacyParsed.success) {
      return NextResponse.json(
        {
          error:
            structuredParsed.error.issues[0]?.message ||
            "Please complete all required profile and address fields.",
          details: structuredParsed.error.flatten(),
        },
        { status: 400 }
      );
    }
    const split = splitFullNameFallback(legacyParsed.data.full_name);
    updatePayload = {
      first_name: split.firstName,
      last_name: split.lastName,
      full_name: legacyParsed.data.full_name,
      mobile_number: legacyParsed.data.mobile_number.replace(/\s+/g, ""),
      postal_address: legacyParsed.data.postal_address || null,
      updated_by: actorId,
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: updated, error: updErr } = await admin
    .from("donors")
    .update(updatePayload)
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

  return NextResponse.json({ donor: toSafeDonor(updated as Donor) });
}
