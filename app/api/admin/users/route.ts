import { NextResponse } from "next/server";
import { z } from "zod";
import { canCreateRole } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatFullName, splitFullNameFallback } from "@/lib/utilities/donor-fields";
import type { AppRole } from "@/types/domain";

const createUserSchema = z
  .object({
    first_name: z.string().trim().min(1).max(80).optional(),
    last_name: z.string().trim().min(1).max(80).optional(),
    full_name: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email().max(200),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128)
      .refine(
        (v) => v.trim().length >= 8 && v === v.trim(),
        "Password must be at least 8 non-space characters with no leading or trailing spaces."
      ),
    role: z.enum([
      "super_admin",
      "administrator",
      "donation_manager",
      "campaign_manager",
      "auditor",
    ]),
  })
  .refine(
    (d) =>
      Boolean(d.first_name?.trim() && d.last_name?.trim()) ||
      Boolean(d.full_name?.trim()),
    { message: "First name and last name are required." }
  );

export async function GET() {
  const auth = await requireAuthenticatedPermission("user:manage_operational");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let query = auth.supabase
    .from("profiles")
    .select("id, first_name, last_name, full_name, email, role, is_active, is_deleted, created_at")
    .eq("is_deleted", false)
    .neq("role", "donor")
    .order("created_at", { ascending: false });

  if (auth.actor.role !== "super_admin") {
    query = query.neq("role", "super_admin");
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    users: data ?? [],
    actorRole: auth.actor.role,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("user:manage_operational");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const targetRole = input.role as AppRole;

  if (!canCreateRole(auth.actor.role, targetRole)) {
    return NextResponse.json(
      {
        error: `Forbidden: role "${auth.actor.role}" cannot create "${targetRole}" accounts.`,
      },
      { status: 403 }
    );
  }

  const adminClient = createSupabaseAdminClient();
  const normalizedEmail = input.email.toLowerCase();

  const fallback = splitFullNameFallback(input.full_name);
  const firstName = (input.first_name ?? fallback.firstName).trim();
  const lastName = (input.last_name ?? fallback.lastName).trim();
  const fullName = formatFullName(firstName, lastName) || (input.full_name ?? "").trim();

  const { data: createdAuth, error: authErr } =
    await adminClient.auth.admin.createUser({
      email: normalizedEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
      },
    });

  if (authErr || !createdAuth.user) {
    return NextResponse.json(
      { error: authErr?.message || "Failed to create auth user." },
      { status: 400 }
    );
  }

  const { data: profile, error: profErr } = await adminClient
    .from("profiles")
    .upsert(
      {
        id: createdAuth.user.id,
        role: targetRole,
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
        email: normalizedEmail,
        is_active: true,
        is_deleted: false,
        created_by: auth.actor.userId,
        updated_by: auth.actor.userId,
      },
      { onConflict: "id" }
    )
    .select("id, first_name, last_name, full_name, email, role, is_active, is_deleted, created_at")
    .single();

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "user.created",
    entity_type: "profile",
    entity_id: profile.id,
    new_values: {
      email: profile.email,
      full_name: profile.full_name,
      role: profile.role,
    },
  });

  return NextResponse.json({ user: profile }, { status: 201 });
}
