import { NextResponse } from "next/server";
import { getDonorSession } from "@/lib/auth/donor-session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildReceiptPdfBytes,
  loadReceiptContext,
} from "@/modules/receipts/load-receipt-pdf";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  const donorSession = await getDonorSession();

  let authorized = false;
  if (donorSession) {
    const { data: ownership } = await admin
      .from("receipts")
      .select("id, donations!inner(donor_id)")
      .eq("id", id)
      .maybeSingle();

    const dn = ownership?.donations
      ? Array.isArray(ownership.donations)
        ? ownership.donations[0]
        : ownership.donations
      : null;
    authorized = dn?.donor_id === donorSession.donorId;
  } else {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: ownershipCheck } = await supabase
        .from("receipts")
        .select("id, donations!inner(donor_id, donors!inner(user_id))")
        .eq("id", id)
        .maybeSingle();
      const dn = ownershipCheck?.donations
        ? Array.isArray(ownershipCheck.donations)
          ? ownershipCheck.donations[0]
          : ownershipCheck.donations
        : null;
      const donorObj = dn?.donors
        ? Array.isArray(dn.donors)
          ? dn.donors[0]
          : dn.donors
        : null;
      authorized = donorObj?.user_id === user.id;
    }
  }

  if (!authorized) {
    return NextResponse.json(
      { error: "Receipt not found or access denied." },
      { status: 403 }
    );
  }

  const ctx = await loadReceiptContext(admin, id);
  if (!ctx) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }
  if (ctx.receiptStatus === "cancelled" || ctx.paymentStatus === "reversed") {
    return NextResponse.json(
      {
        error:
          "This receipt has been cancelled or its donation was reversed and is no longer available for download.",
      },
      { status: 409 }
    );
  }

  const pdfBytes = await buildReceiptPdfBytes(ctx, false);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Receipt-${ctx.receiptNumber}.pdf"`,
    },
  });
}
