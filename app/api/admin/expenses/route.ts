import { NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { parseAmountToCents } from "@/lib/utilities/money";
import {
  computeUtilizationSummary,
  summarizeExpenses,
} from "@/modules/expenses/rules";

const createExpenseSchema = z.object({
  expense_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid dollar amount.")),
  category: z.string().trim().min(2).max(100),
  purpose: z.string().trim().min(2).max(500),
  vendor_name: z.string().trim().max(150).optional().nullable(),
  payment_method: z
    .enum(["cash", "upi", "bank_transfer", "cheque", "card", "other", "gateway"])
    .default("bank_transfer"),
  payment_reference: z.string().trim().max(150).optional().nullable(),
  campaign_id: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(request: Request) {
  const auth = await requireAuthenticatedPermission("expense:read_all");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const categoryFilter = searchParams.get("category");
  const campaignFilter = searchParams.get("campaignId");
  const methodFilter = searchParams.get("method");
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const includeDeleted =
    searchParams.get("includeDeleted") === "true" &&
    hasPermission(auth.actor.role, "audit:read");

  let expQuery = auth.supabase
    .from("expenses")
    .select("*, campaigns(id, name, slug)")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (!includeDeleted) {
    expQuery = expQuery.eq("is_deleted", false);
  }
  if (categoryFilter) {
    expQuery = expQuery.eq("category", categoryFilter);
  }
  if (campaignFilter === "general") {
    expQuery = expQuery.is("campaign_id", null);
  } else if (campaignFilter) {
    expQuery = expQuery.eq("campaign_id", campaignFilter);
  }
  if (methodFilter) {
    expQuery = expQuery.eq("payment_method", methodFilter);
  }
  if (startDate) {
    expQuery = expQuery.gte("expense_date", startDate);
  }
  if (endDate) {
    expQuery = expQuery.lte("expense_date", endDate);
  }

  const [expensesRes, allExpensesRes, verifiedDonationsRes] = await Promise.all([
    expQuery,
    auth.supabase
      .from("expenses")
      .select("amount, category, campaign_id, is_deleted, campaigns(name, slug, is_deleted)")
      .eq("is_deleted", false),
    auth.supabase
      .from("donations")
      .select("amount, payment_status, campaign_id, is_deleted, campaigns(name, slug, is_deleted)")
      .eq("is_deleted", false)
      .eq("payment_status", "verified"),
  ]);

  if (expensesRes.error) {
    return NextResponse.json({ error: expensesRes.error.message }, { status: 400 });
  }

  const allExpenses = (allExpensesRes.data ?? []).map((e) => {
    const camp = Array.isArray(e.campaigns) ? e.campaigns[0] : e.campaigns;
    return {
      amount: String(e.amount),
      category: String(e.category),
      campaign_id: e.campaign_id ? String(e.campaign_id) : null,
      campaign_name: camp?.name ? String(camp.name) : null,
      campaign_slug: camp?.slug ? String(camp.slug) : null,
      campaign_is_deleted: Boolean(camp?.is_deleted),
      is_deleted: Boolean(e.is_deleted),
    };
  });

  const verifiedDonations = (verifiedDonationsRes.data ?? []).map((d) => {
    const camp = Array.isArray(d.campaigns) ? d.campaigns[0] : d.campaigns;
    return {
      amount: String(d.amount),
      payment_status: String(d.payment_status),
      campaign_id: d.campaign_id ? String(d.campaign_id) : null,
      campaign_name: camp?.name ? String(camp.name) : null,
      campaign_slug: camp?.slug ? String(camp.slug) : null,
      campaign_is_deleted: Boolean(camp?.is_deleted),
      is_deleted: Boolean(d.is_deleted),
    };
  });

  return NextResponse.json({
    expenses: expensesRes.data ?? [],
    summary: summarizeExpenses(allExpenses),
    utilization: computeUtilizationSummary(verifiedDonations, allExpenses),
    role: auth.actor.role,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedPermission("expense:create");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (parseAmountToCents(input.amount) <= 0) {
    return NextResponse.json(
      { error: "Expense amount must be greater than zero." },
      { status: 400 }
    );
  }

  const { data: expense, error } = await auth.supabase
    .from("expenses")
    .insert({
      expense_code: "",
      expense_date: input.expense_date,
      amount: input.amount,
      category: input.category,
      purpose: input.purpose,
      vendor_name: input.vendor_name || null,
      payment_method: input.payment_method,
      payment_reference: input.payment_reference || null,
      campaign_id: input.campaign_id || null,
      notes: input.notes || null,
      created_by: auth.actor.userId,
      updated_by: auth.actor.userId,
    })
    .select("*, campaigns(id, name, slug)")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "expense.created",
    entity_type: "expense",
    entity_id: expense.id,
    new_values: expense,
  });

  return NextResponse.json({ expense }, { status: 201 });
}
