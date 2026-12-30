import { NextResponse } from "next/server";
import { z } from "zod";
import { getDonorSession } from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureVerifiedDonorProfile } from "@/modules/donors/link-profile";

const createRequestSchema = z.object({
  requested_amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid dollar amount.")),
  campaign_id: z.string().uuid().optional().nullable(),
  is_anonymous_requested: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function POST(request: Request) {
  const admin = createSupabaseAdminClient();
  let donorId: string | null = null;
  let donorName = "Donor";
  let actorId: string | null = null;

  const donorSession = await getDonorSession();
  let needsProfileCompletion = false;
  if (donorSession) {
    const { data: donor } = await admin
      .from("donors")
      .select("id, full_name, address_line1, city, province, postal_code")
      .eq("id", donorSession.donorId)
      .eq("is_deleted", false)
      .maybeSingle();
    if (donor) {
      donorId = donor.id;
      donorName = donor.full_name;
      needsProfileCompletion =
        !donor.address_line1?.trim() ||
        !donor.city?.trim() ||
        !donor.province?.trim() ||
        !donor.postal_code?.trim();
    }
  } else {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { donor } = await ensureVerifiedDonorProfile(user);
      if (donor) {
        donorId = donor.id;
        donorName = donor.full_name;
        actorId = user.id;
        needsProfileCompletion =
          !donor.address_line1?.trim() ||
          !donor.city?.trim() ||
          !donor.province?.trim() ||
          !donor.postal_code?.trim();
      }
    }
  }

  if (!donorId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (needsProfileCompletion) {
    return NextResponse.json(
      {
        error:
          "Please complete your receipt address in your donor profile before submitting a donation request.",
      },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (Number(parsed.data.requested_amount) <= 0) {
    return NextResponse.json(
      { error: "Requested amount must be greater than zero." },
      { status: 400 }
    );
  }

  const { data: created, error: insErr } = await admin
    .from("donation_requests")
    .insert({
      donor_id: donorId,
      campaign_id: parsed.data.campaign_id || null,
      requested_amount: parsed.data.requested_amount,
      is_anonymous_requested: parsed.data.is_anonymous_requested,
      status: "pending",
      notes: parsed.data.notes || null,
      created_by: actorId,
      updated_by: actorId,
    })
    .select()
    .single();

  if (insErr) {
    return NextResponse.json({ error: insErr.message }, { status: 400 });
  }

  await admin.from("notifications").insert([
    {
      recipient_role: "super_admin",
      event_type: "donation_request_submitted",
      title: `New Donation Request from ${donorName}`,
      message: `Amount: $${parsed.data.requested_amount}`,
      entity_type: "donation_request",
      entity_id: created.id,
    },
    {
      recipient_role: "donation_manager",
      event_type: "donation_request_submitted",
      title: `New Donation Request from ${donorName}`,
      message: `Amount: $${parsed.data.requested_amount}`,
      entity_type: "donation_request",
      entity_id: created.id,
    },
    {
      recipient_role: "administrator",
      event_type: "donation_request_submitted",
      title: `New Donation Request from ${donorName}`,
      message: `Amount: $${parsed.data.requested_amount}`,
      entity_type: "donation_request",
      entity_id: created.id,
    },
  ]);

  await admin.from("audit_logs").insert({
    actor_id: actorId,
    actor_role: "donor",
    action: "donation_request.submitted",
    entity_type: "donation_request",
    entity_id: created.id,
    new_values: created,
  });

  return NextResponse.json({ request: created }, { status: 201 });
}
