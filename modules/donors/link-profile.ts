import type { User } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Donor } from "@/types/domain";

/**
 * Ensures an authenticated user with a VERIFIED email has a linked donor profile.
 * Never links to an existing offline donor profile unless email_confirmed_at is set.
 */
export async function ensureVerifiedDonorProfile(
  user: User
): Promise<{ donor: Donor | null; error: string | null }> {
  if (!user.email || !user.email_confirmed_at) {
    return {
      donor: null,
      error: "Email verification is required before linking a donor profile.",
    };
  }

  const admin = createSupabaseAdminClient();
  const normalizedEmail = user.email.toLowerCase();

  // Check existing profile role first: do NOT auto-create donor rows for staff accounts
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (existingProfile && existingProfile.role !== "donor") {
    return {
      donor: null,
      error:
        "You are signed in with a staff account. Use the Management Portal to record donations, or sign in with a Donor account for the Donor Portal.",
    };
  }

  // 1. Check if already linked
  const { data: alreadyLinked } = await admin
    .from("donors")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_deleted", false)
    .maybeSingle();

  if (alreadyLinked) {
    return { donor: alreadyLinked as Donor, error: null };
  }

  // Ensure profiles row exists
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metaName =
    typeof meta.full_name === "string" && meta.full_name.trim()
      ? meta.full_name.trim()
      : normalizedEmail;

  await admin.from("profiles").upsert(
    {
      id: user.id,
      role: "donor",
      full_name: metaName,
      email: normalizedEmail,
      is_active: true,
      is_deleted: false,
    },
    { onConflict: "id", ignoreDuplicates: true }
  );

  // 2. Check for an unlinked offline donor profile with the exact verified email
  const { data: offlineMatch } = await admin
    .from("donors")
    .select("*")
    .is("user_id", null)
    .eq("is_deleted", false)
    .ilike("email", normalizedEmail)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (offlineMatch) {
    const { data: linked, error: linkErr } = await admin
      .from("donors")
      .update({
        user_id: user.id,
        is_email_verified: true,
        updated_by: user.id,
      })
      .eq("id", offlineMatch.id)
      .select()
      .single();

    if (linkErr) {
      return { donor: null, error: linkErr.message };
    }

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      actor_role: "donor",
      action: "donor.profile_linked",
      entity_type: "donor",
      entity_id: linked.id,
      new_values: { user_id: user.id, email: normalizedEmail },
    });

    return { donor: linked as Donor, error: null };
  }

  // 3. Create a fresh donor profile
  const metaMobile =
    typeof meta.mobile_number === "string" && meta.mobile_number.trim()
      ? meta.mobile_number.trim()
      : "Pending";
  const metaAddress =
    typeof meta.postal_address === "string" && meta.postal_address.trim()
      ? meta.postal_address.trim()
      : null;

  const { data: created, error: createErr } = await admin
    .from("donors")
    .insert({
      donor_code: "",
      user_id: user.id,
      full_name: metaName,
      mobile_number: metaMobile,
      email: normalizedEmail,
      postal_address: metaAddress,
      is_email_verified: true,
      created_by: user.id,
      updated_by: user.id,
    })
    .select()
    .single();

  if (createErr) {
    return { donor: null, error: createErr.message };
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    actor_role: "donor",
    action: "donor.self_registered",
    entity_type: "donor",
    entity_id: created.id,
    new_values: { donor_code: created.donor_code, email: normalizedEmail },
  });

  return { donor: created as Donor, error: null };
}
