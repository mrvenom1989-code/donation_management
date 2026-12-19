import { NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import {
  formatFullName,
  formatPostalAddress,
  splitFullNameFallback,
} from "@/lib/utilities/donor-fields";

const createDonorSchema = z
  .object({
    first_name: z.string().trim().min(1).max(80).optional(),
    last_name: z.string().trim().min(1).max(80).optional(),
    full_name: z.string().trim().min(2).max(160).optional(),
    mobile_number: z.string().trim().min(7).max(30),
    email: z.string().trim().email().max(200),
    address_line1: z.string().trim().min(1).max(200).optional(),
    address_line2: z.string().trim().max(200).optional().nullable(),
    city: z.string().trim().min(1).max(100).optional(),
    province: z.string().trim().min(1).max(100).optional(),
    postal_code: z.string().trim().min(3).max(20).optional(),
    postal_address: z.string().trim().min(5).max(500).optional(),
    confirm_duplicate: z.boolean().default(false),
  })
  .refine(
    (d) =>
      Boolean(d.first_name?.trim() && d.last_name?.trim()) ||
      Boolean(d.full_name?.trim()),
    { message: "First name and last name are required." }
  )
  .refine(
    (d) =>
      Boolean(
        d.address_line1?.trim() &&
          d.city?.trim() &&
          d.province?.trim() &&
          d.postal_code?.trim()
      ) || Boolean(d.postal_address?.trim()),
    {
      message:
        "Address Line 1, City, Province, and Postal Code are required for official receipts.",
    }
  );

export async function GET(request: Request) {
  const auth = await requireAuthenticatedPermission("donor:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  const includeDeleted =
    searchParams.get("includeDeleted") === "true" &&
    hasPermission(auth.actor.role, "audit:read");

  let dbQuery = auth.supabase
    .from("donors")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (!includeDeleted) {
    dbQuery = dbQuery.eq("is_deleted", false);
  }

  if (query) {
    const escaped = query.replace(/[,()]/g, "").replace(/[%_\\]/g, "\\$&");
    dbQuery = dbQuery.or(
      `full_name.ilike.%${escaped}%,first_name.ilike.%${escaped}%,last_name.ilike.%${escaped}%,mobile_number.ilike.%${escaped}%,email.ilike.%${escaped}%,donor_code.ilike.%${escaped}%`
    );
  }

  const { data, error } = await dbQuery;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ donors: data ?? [], role: auth.actor.role });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("donor:create");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createDonorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const fallback = splitFullNameFallback(input.full_name);
  const firstName = (input.first_name ?? fallback.firstName).trim();
  const lastName = (input.last_name ?? fallback.lastName).trim();
  const fullName = formatFullName(firstName, lastName) || (input.full_name ?? "").trim();

  const normalizedEmail = input.email.toLowerCase();
  const normalizedMobile = input.mobile_number.replace(/\s+/g, "");
  const normalizedDigits = normalizedMobile.replace(/\D/g, "");

  const hasStructuredAddress = Boolean(
    input.address_line1?.trim() &&
      input.city?.trim() &&
      input.province?.trim() &&
      input.postal_code?.trim()
  );
  const postalAddress = hasStructuredAddress
    ? formatPostalAddress({
        address_line1: input.address_line1!,
        address_line2: input.address_line2 || null,
        city: input.city!,
        province: input.province!,
        postal_code: input.postal_code!,
      })
    : (input.postal_address ?? "").trim();

  if (!input.confirm_duplicate) {
    const safeEmail = normalizedEmail.replace(/[,()]/g, "").replace(/[%_\\]/g, "\\$&");
    const safeMobile = normalizedMobile.replace(/[,()]/g, "");
    const safeFirst = firstName.replace(/[,()]/g, "").replace(/[%_\\]/g, "\\$&");
    const safeLast = lastName.replace(/[,()]/g, "").replace(/[%_\\]/g, "\\$&");
    const safeFull = fullName.replace(/[,()]/g, "").replace(/[%_\\]/g, "\\$&");

    const orClauses = [
      `email.ilike.${safeEmail}`,
      `mobile_number.eq.${safeMobile}`,
      `full_name.ilike.${safeFull}`,
    ];
    if (safeFirst && safeLast) {
      orClauses.push(
        `and(first_name.ilike.${safeFirst},last_name.ilike.${safeLast})`
      );
    }

    const { data: candidates } = await auth.supabase
      .from("donors")
      .select(
        "id, donor_code, first_name, last_name, full_name, email, mobile_number"
      )
      .eq("is_deleted", false)
      .or(orClauses.join(","))
      .limit(10);

    // Also match normalized phone digits (ignoring +, -, spaces, parentheses)
    let matches = candidates ?? [];
    if (matches.length === 0 && normalizedDigits.length >= 7) {
      const tail = normalizedDigits.slice(-7);
      const { data: phoneCandidates } = await auth.supabase
        .from("donors")
        .select(
          "id, donor_code, first_name, last_name, full_name, email, mobile_number"
        )
        .eq("is_deleted", false)
        .ilike("mobile_number", `%${tail}%`)
        .limit(10);
      matches = (phoneCandidates ?? []).filter(
        (d) => d.mobile_number.replace(/\D/g, "") === normalizedDigits
      );
    }

    if (matches.length > 0) {
      return NextResponse.json(
        {
          error:
            "Likely duplicate donor profile(s) found (matching First Name, Last Name, Email, or Phone).",
          duplicateWarning: true,
          matches: matches.slice(0, 5),
        },
        { status: 409 }
      );
    }
  }

  const { data, error } = await auth.supabase
    .from("donors")
    .insert({
      donor_code: "", // Generated by trg_donors_code sequence
      first_name: firstName,
      last_name: lastName,
      full_name: fullName,
      mobile_number: normalizedMobile,
      email: normalizedEmail,
      address_line1: input.address_line1?.trim() || postalAddress || null,
      address_line2: input.address_line2?.trim() || null,
      city: input.city?.trim() || null,
      province: input.province?.trim() || null,
      postal_code: input.postal_code?.trim().toUpperCase() || null,
      postal_address: postalAddress || null,
      created_by: auth.actor.userId,
      updated_by: auth.actor.userId,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "donor.created",
    entity_type: "donor",
    entity_id: data.id,
    new_values: data,
  });

  return NextResponse.json({ donor: data }, { status: 201 });
}
