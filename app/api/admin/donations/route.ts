import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { parseAmountToCents } from "@/lib/utilities/money";
import { summarizeDonations } from "@/modules/donations/rules";

const createDonationSchema = z.object({
  donor_id: z.string().uuid(),
  campaign_id: z.string().uuid().optional().nullable(),
  donation_request_id: z.string().uuid().optional().nullable(),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid dollar amount.")),
  advantage_amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid advantage amount."))
    .default("0.00"),
  donation_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  payment_method: z.enum([
    "cash",
    "upi",
    "bank_transfer",
    "cheque",
    "card",
    "other",
    "gateway",
  ]),
  payment_status: z
    .enum(["pending", "verified", "failed", "reversed"])
    .optional(),
  transaction_reference: z.string().trim().max(150).optional().nullable(),
  is_anonymous: z.boolean().default(false),
});

export async function GET(request: Request) {
  const auth = await requireAuthenticatedPermission("donation:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status");
  const methodFilter = searchParams.get("method");
  const donorFilter = searchParams.get("donorId");
  const campaignFilter = searchParams.get("campaignId");
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  let donationsQuery = auth.supabase
    .from("donations")
    .select(
      "*, donors(id, donor_code, full_name, email), campaigns(id, name), receipts(id, receipt_number, status, issue_date, duplicate_copy_count, cancellation_reason)"
    )
    .eq("is_deleted", false)
    .order("donation_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (
    statusFilter &&
    ["pending", "verified", "failed", "reversed"].includes(statusFilter)
  ) {
    donationsQuery = donationsQuery.eq("payment_status", statusFilter);
  }
  if (methodFilter) {
    donationsQuery = donationsQuery.eq("payment_method", methodFilter);
  }
  if (donorFilter) {
    donationsQuery = donationsQuery.eq("donor_id", donorFilter);
  }
  if (campaignFilter) {
    donationsQuery = donationsQuery.eq("campaign_id", campaignFilter);
  }
  if (startDate) {
    donationsQuery = donationsQuery.gte("donation_date", startDate);
  }
  if (endDate) {
    donationsQuery = donationsQuery.lte("donation_date", endDate);
  }

  const [donationsRes, requestsRes, allForSummaryRes, cancelReqsRes] =
    await Promise.all([
      donationsQuery,
      auth.supabase
        .from("donation_requests")
        .select(
          "*, donors(id, donor_code, full_name, email), campaigns(id, name)"
        )
        .eq("is_deleted", false)
        .in("status", ["pending", "contacted"])
        .order("created_at", { ascending: false })
        .limit(50),
      auth.supabase
        .from("donations")
        .select("amount, payment_status, is_deleted")
        .eq("is_deleted", false),
      auth.supabase
        .from("receipt_cancellation_requests")
        .select("*, receipts(receipt_number, status, donation_id)")
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  if (donationsRes.error) {
    return NextResponse.json(
      { error: donationsRes.error.message },
      { status: 400 }
    );
  }

  const summary = summarizeDonations(allForSummaryRes.data ?? []);

  return NextResponse.json({
    donations: donationsRes.data ?? [],
    requests: requestsRes.data ?? [],
    cancellationRequests: cancelReqsRes.data ?? [],
    summary,
    role: auth.actor.role,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("donation:create");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createDonationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const amountCents = parseAmountToCents(input.amount);
  const advantageCents = parseAmountToCents(input.advantage_amount);
  if (amountCents <= 0) {
    return NextResponse.json(
      { error: "Donation amount must be greater than zero." },
      { status: 400 }
    );
  }
  if (advantageCents > amountCents) {
    return NextResponse.json(
      { error: "Advantage received cannot exceed the gift amount." },
      { status: 400 }
    );
  }

  const initialStatus =
    input.payment_status ??
    (input.payment_method === "cash" ? "verified" : "pending");

  if (initialStatus === "verified") {
    try {
      assertPermission(auth.actor.role, "donation:verify");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Forbidden." },
        { status: 403 }
      );
    }
  }

  const isVerified = initialStatus === "verified";

  const { data, error } = await auth.supabase
    .from("donations")
    .insert({
      donor_id: input.donor_id,
      campaign_id: input.campaign_id || null,
      donation_request_id: input.donation_request_id || null,
      amount: input.amount,
      advantage_amount: input.advantage_amount,
      donation_date: input.donation_date,
      payment_method: input.payment_method,
      transaction_reference: input.transaction_reference || null,
      payment_status: initialStatus,
      verified_by: isVerified ? auth.actor.userId : null,
      verified_at: isVerified ? new Date().toISOString() : null,
      is_anonymous: input.is_anonymous,
      recorded_by: auth.actor.userId,
      created_by: auth.actor.userId,
      updated_by: auth.actor.userId,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (input.donation_request_id) {
    await auth.supabase
      .from("donation_requests")
      .update({ status: "converted", updated_by: auth.actor.userId })
      .eq("id", input.donation_request_id);
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: isVerified ? "donation.created_verified" : "donation.created",
    entity_type: "donation",
    entity_id: data.id,
    new_values: data,
  });

  return NextResponse.json({ donation: data }, { status: 201 });
}
