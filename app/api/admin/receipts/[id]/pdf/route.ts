import { NextResponse } from "next/server";
import { assertPermission } from "@/lib/permissions/rbac";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import {
  buildReceiptPdfBytes,
  loadReceiptContext,
} from "@/modules/receipts/load-receipt-pdf";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedPermission("receipt:download_pdf");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const isDuplicate = searchParams.get("duplicate") === "true";

  if (isDuplicate) {
    try {
      assertPermission(auth.actor.role, "receipt:issue_duplicate");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Forbidden." },
        { status: 403 }
      );
    }
  }

  const ctx = await loadReceiptContext(auth.supabase, id);
  if (!ctx) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  if (ctx.receiptStatus === "cancelled" || ctx.paymentStatus === "reversed") {
    return NextResponse.json(
      {
        error:
          "This receipt is cancelled or its donation has been reversed and can no longer be downloaded.",
      },
      { status: 409 }
    );
  }

  if (isDuplicate) {
    const { data: current } = await auth.supabase
      .from("receipts")
      .select("duplicate_copy_count")
      .eq("id", id)
      .single();

    await auth.supabase
      .from("receipts")
      .update({
        duplicate_copy_count: Number(current?.duplicate_copy_count ?? 0) + 1,
        last_duplicate_issued_at: new Date().toISOString(),
        updated_by: auth.actor.userId,
      })
      .eq("id", id);

    await auth.supabase.from("audit_logs").insert({
      actor_id: auth.actor.userId,
      actor_role: auth.actor.role,
      action: "receipt.duplicate_issued",
      entity_type: "receipt",
      entity_id: id,
      new_values: { receipt_number: ctx.receiptNumber },
    });
  }

  const pdfBytes = await buildReceiptPdfBytes(ctx, isDuplicate);
  const fileName = `Receipt-${ctx.receiptNumber}${isDuplicate ? "-DUPLICATE" : ""}.pdf`;

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
