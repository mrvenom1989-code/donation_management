import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { parseAmountToCents } from "@/lib/utilities/money";

const patchExpenseSchema = z.object({
  action: z.enum(["update", "soft_delete", "restore"]).default("update"),
  expense_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d+(\.\d{1,2})?$/))
    .optional(),
  category: z.string().trim().min(2).max(100).optional(),
  purpose: z.string().trim().min(2).max(500).optional(),
  vendor_name: z.string().trim().max(150).optional().nullable(),
  payment_method: z
    .enum(["cash", "upi", "bank_transfer", "cheque", "card", "other", "gateway"])
    .optional(),
  payment_reference: z.string().trim().max(150).optional().nullable(),
  campaign_id: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("expense:update");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const { data: existing, error: fetchErr } = await auth.supabase
    .from("expenses")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Expense not found." }, { status: 404 });
  }

  if (input.action === "soft_delete") {
    try {
      assertPermission(auth.actor.role, "expense:soft_delete");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Forbidden." },
        { status: 403 }
      );
    }
    if (!input.reason || input.reason.length < 3) {
      return NextResponse.json(
        { error: "A deletion reason (at least 3 characters) is required." },
        { status: 400 }
      );
    }

    const { data: updated, error } = await auth.supabase
      .from("expenses")
      .update({
        is_deleted: true,
        deleted_at: new Date().toISOString(),
        deleted_by: auth.actor.userId,
        deletion_reason: input.reason,
        updated_by: auth.actor.userId,
      })
      .eq("id", id)
      .select("*, campaigns(id, name, slug)")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await auth.supabase.from("audit_logs").insert({
      actor_id: auth.actor.userId,
      actor_role: auth.actor.role,
      action: "expense.soft_deleted",
      entity_type: "expense",
      entity_id: id,
      reason: input.reason,
      previous_values: existing,
      new_values: updated,
    });

    return NextResponse.json({ expense: updated });
  }

  if (input.action === "restore") {
    try {
      assertPermission(auth.actor.role, "expense:restore");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Forbidden." },
        { status: 403 }
      );
    }

    const { data: updated, error } = await auth.supabase
      .from("expenses")
      .update({
        is_deleted: false,
        deleted_at: null,
        deleted_by: null,
        deletion_reason: null,
        updated_by: auth.actor.userId,
      })
      .eq("id", id)
      .select("*, campaigns(id, name, slug)")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await auth.supabase.from("audit_logs").insert({
      actor_id: auth.actor.userId,
      actor_role: auth.actor.role,
      action: "expense.restored",
      entity_type: "expense",
      entity_id: id,
      reason: input.reason ?? "Expense restored",
      previous_values: existing,
      new_values: updated,
    });

    return NextResponse.json({ expense: updated });
  }

  if (existing.is_deleted) {
    return NextResponse.json(
      { error: "Cannot edit a soft-deleted expense. Restore it first." },
      { status: 400 }
    );
  }

  if (input.amount !== undefined && parseAmountToCents(input.amount) <= 0) {
    return NextResponse.json(
      { error: "Expense amount must be greater than zero." },
      { status: 400 }
    );
  }

  const updateFields: Record<string, unknown> = {
    updated_by: auth.actor.userId,
  };
  if (input.expense_date !== undefined) updateFields.expense_date = input.expense_date;
  if (input.amount !== undefined) updateFields.amount = input.amount;
  if (input.category !== undefined) updateFields.category = input.category;
  if (input.purpose !== undefined) updateFields.purpose = input.purpose;
  if (input.vendor_name !== undefined) updateFields.vendor_name = input.vendor_name || null;
  if (input.payment_method !== undefined) updateFields.payment_method = input.payment_method;
  if (input.payment_reference !== undefined) {
    updateFields.payment_reference = input.payment_reference || null;
  }
  if (input.campaign_id !== undefined) updateFields.campaign_id = input.campaign_id || null;
  if (input.notes !== undefined) updateFields.notes = input.notes || null;

  const { data: updated, error } = await auth.supabase
    .from("expenses")
    .update(updateFields)
    .eq("id", id)
    .select("*, campaigns(id, name, slug)")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "expense.updated",
    entity_type: "expense",
    entity_id: id,
    reason: input.reason ?? null,
    previous_values: existing,
    new_values: updated,
  });

  return NextResponse.json({ expense: updated });
}
