import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePublicSite } from "@/lib/cache/revalidate-public";
import { hasPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";

const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(150),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens."),
  description: z.string().trim().max(2000).optional().nullable(),
  target_amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid target amount format.")),
  start_date: z.string().trim().optional().nullable(),
  end_date: z.string().trim().optional().nullable(),
  status: z.enum(["draft", "active", "paused", "completed", "closed"]).default("draft"),
});

export async function GET(request: Request) {
  const auth = await requireAuthenticatedPermission("campaign:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const includeDeleted =
    searchParams.get("includeDeleted") === "true" &&
    (hasPermission(auth.actor.role, "audit:read") ||
      hasPermission(auth.actor.role, "campaign:manage"));

  let dbQuery = auth.supabase
    .from("campaigns")
    .select("*")
    .order("created_at", { ascending: false });

  if (!includeDeleted) {
    dbQuery = dbQuery.eq("is_deleted", false);
  }

  const { data, error } = await dbQuery;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ campaigns: data ?? [], role: auth.actor.role });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("campaign:manage");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  if (Number(payload.target_amount) <= 0) {
    return NextResponse.json(
      { error: "Target amount must be greater than zero." },
      { status: 400 }
    );
  }
  if (payload.start_date && payload.end_date && payload.end_date < payload.start_date) {
    return NextResponse.json(
      { error: "End date cannot be earlier than start date." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("campaigns")
    .insert({
      name: payload.name,
      slug: payload.slug,
      description: payload.description ?? null,
      target_amount: payload.target_amount,
      start_date: payload.start_date || null,
      end_date: payload.end_date || null,
      status: payload.status,
      created_by: auth.actor.userId,
      updated_by: auth.actor.userId,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505" || /campaigns_slug_key|duplicate key/i.test(error.message)) {
      return NextResponse.json(
        { error: "A campaign with this URL slug already exists. Please choose a different slug." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Unable to create campaign." }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "campaign.created",
    entity_type: "campaign",
    entity_id: data.id,
    new_values: data,
  });

  revalidatePublicSite();
  return NextResponse.json({ campaign: data }, { status: 201 });
}
