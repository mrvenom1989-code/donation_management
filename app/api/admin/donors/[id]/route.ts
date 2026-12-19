import { NextResponse } from "next/server";
import { revalidatePublicSite } from "@/lib/cache/revalidate-public";
import { z } from "zod";
import { assertPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { formatFullName, formatPostalAddress } from "@/lib/utilities/donor-fields";

const updateDonorSchema = z.object({
  first_name: z.string().trim().min(1).max(80).optional(),
  last_name: z.string().trim().min(1).max(80).optional(),
  full_name: z.string().trim().min(2).max(160).optional(),
  mobile_number: z.string().trim().min(7).max(30).optional(),
  email: z.string().trim().email().max(200).optional(),
  address_line1: z.string().trim().min(1).max(200).optional(),
  address_line2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(1).max(100).optional(),
  province: z.string().trim().min(1).max(100).optional(),
  postal_code: z.string().trim().min(3).max(20).optional(),
  postal_address: z
    .string()
    .trim()
    .min(5, "Postal address is required for official receipts.")
    .max(500)
    .optional(),
  soft_delete: z.boolean().optional(),
  restore: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("donor:update");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateDonorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;

  try {
    if (input.soft_delete) {
      assertPermission(auth.actor.role, "donor:soft_delete");
    }
    if (input.restore) {
      assertPermission(auth.actor.role, "donor:restore");
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Forbidden." },
      { status: 403 }
    );
  }

  if (input.soft_delete && (!input.reason || !input.reason.trim())) {
    return NextResponse.json(
      { error: "A deletion reason is required for soft deletion." },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("donors")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Donor not found." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };
  if (input.first_name !== undefined || input.last_name !== undefined) {
    const nextFirst = (input.first_name ?? existing.first_name ?? "").trim();
    const nextLast = (input.last_name ?? existing.last_name ?? "").trim();
    updates.first_name = nextFirst;
    updates.last_name = nextLast;
    updates.full_name = formatFullName(nextFirst, nextLast);
  } else if (input.full_name !== undefined) {
    updates.full_name = input.full_name;
  }
  if (input.mobile_number !== undefined) {
    updates.mobile_number = input.mobile_number.replace(/\s+/g, "");
  }
  if (input.email !== undefined) updates.email = input.email.toLowerCase();
  if (
    input.address_line1 !== undefined ||
    input.address_line2 !== undefined ||
    input.city !== undefined ||
    input.province !== undefined ||
    input.postal_code !== undefined
  ) {
    const line1 = (input.address_line1 ?? existing.address_line1 ?? "").trim();
    const line2 =
      input.address_line2 !== undefined
        ? input.address_line2?.trim() || null
        : existing.address_line2 ?? null;
    const city = (input.city ?? existing.city ?? "").trim();
    const province = (input.province ?? existing.province ?? "").trim();
    const postalCode = (input.postal_code ?? existing.postal_code ?? "")
      .trim()
      .toUpperCase();
    updates.address_line1 = line1 || null;
    updates.address_line2 = line2;
    updates.city = city || null;
    updates.province = province || null;
    updates.postal_code = postalCode || null;
    updates.postal_address =
      line1 && city && province && postalCode
        ? formatPostalAddress({
            address_line1: line1,
            address_line2: line2,
            city,
            province,
            postal_code: postalCode,
          })
        : input.postal_address || existing.postal_address || null;
  } else if (input.postal_address !== undefined) {
    updates.postal_address = input.postal_address || null;
  }

  let action = "donor.updated";
  if (input.soft_delete) {
    action = "donor.soft_deleted";
    updates.is_deleted = true;
    updates.deleted_at = new Date().toISOString();
    updates.deleted_by = auth.actor.userId;
    updates.deletion_reason = input.reason;
  } else if (input.restore) {
    action = "donor.restored";
    updates.is_deleted = false;
    updates.deleted_at = null;
    updates.deleted_by = null;
    updates.deletion_reason = null;
  }

  const { data: updated, error: updateError } = await auth.supabase
    .from("donors")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action,
    entity_type: "donor",
    entity_id: id,
    previous_values: existing,
    new_values: updated,
    reason: input.reason ?? null,
  });

  revalidatePublicSite();
  return NextResponse.json({ donor: updated });
}
