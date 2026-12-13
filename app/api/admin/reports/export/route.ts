import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import { formatDateTimeMountain } from "@/lib/utilities/datetime";
import { parseAmountToCents } from "@/lib/utilities/money";
import { summarizeDonations } from "@/modules/donations/rules";
import {
  toCsvBuffer,
  toPdfBuffer,
  toXlsxBuffer,
  type ExportColumn,
} from "@/modules/reports/export-formats";

const querySchema = z.object({
  type: z.enum([
    "donation_register",
    "donor_register",
    "receipt_register",
    "campaign_report",
    "expense_register",
    "financial_summary",
    "audit_trail",
    "pending_donations",
  ]),
  format: z.enum(["csv", "xlsx", "pdf", "json"]).default("csv"),
  preview: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  paymentStatus: z.string().optional(),
  paymentMethod: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});

function formatActionLabel(action: string): string {
  const map: Record<string, string> = {
    "donation.created": "Donation Recorded (Pending)",
    "donation.created_verified": "Donation Recorded (Verified)",
    "donation.created_cash_verified": "Cash Donation Recorded (Verified)",
    "donation.updated": "Donation Updated",
    "donation.financial_override_edited": "Verified Donation Edited (Override)",
    "donation.status_verified": "Payment Verified",
    "donation.status_pending": "Payment Moved to Pending",
    "donation.status_failed": "Payment Marked Failed",
    "donation.status_reversed": "Payment Reversed",
    "receipt.issued": "Official Receipt Issued",
    "receipt.duplicate_issued": "Duplicate Receipt Issued",
    "receipt.email_sent": "Receipt Emailed",
    "receipt.cancelled_direct": "Receipt Cancelled",
    "receipt.cancelled_by_approval": "Receipt Cancelled (Approved)",
    "receipt.cancellation_requested": "Receipt Cancellation Requested",
    "receipt_cancellation_request.approved": "Cancellation Request Approved",
    "receipt_cancellation_request.rejected": "Cancellation Request Rejected",
    "receipt_settings.updated": "Receipt Signatories Updated",
    "donation_request.submitted": "Donor Request Submitted",
    "donation_request.updated": "Donor Request Updated",
    "donor.created": "Donor Profile Created",
    "donor.updated": "Donor Profile Updated",
    "donor.soft_deleted": "Donor Profile Deactivated",
    "donor.restored": "Donor Profile Restored",
    "donor.otp_verified": "Donor Verified Email via OTP",
    "campaign.created": "Campaign Created",
    "campaign.updated": "Campaign Updated",
    "campaign.soft_deleted": "Campaign Archived",
    "expense.created": "Expense Recorded",
    "expense.updated": "Expense Updated",
    "expense.soft_deleted": "Expense Archived",
    "expense.restored": "Expense Restored",
    "attachment.uploaded": "Proof Document Uploaded",
    "report.exported": "Report Exported",
    "user.created": "Staff Account Created",
    "user.updated": "Staff Account Updated",
  };
  return map[action] ?? action;
}

function summarizeAuditChange(
  prev: Record<string, unknown> | null,
  next: Record<string, unknown> | null
): string {
  if (!next) return "";
  if (prev && prev.payment_status && next.payment_status && prev.payment_status !== next.payment_status) {
    return `Status: ${prev.payment_status} -> ${next.payment_status}`;
  }
  if (next.expense_code) {
    return `${next.expense_code}${next.amount ? ` ($${next.amount})` : ""}`;
  }
  if (next.receipt_number) {
    return `Receipt ${next.receipt_number}`;
  }
  if (next.donor_code) {
    return `Donor ${next.donor_code}`;
  }
  if (next.amount) {
    return `Amount: $${next.amount}`;
  }
  if (next.type && next.format) {
    return `${next.type} (${String(next.format).toUpperCase()})`;
  }
  return "";
}

export async function GET(request: Request) {
  const auth = await requireAuthenticatedPermission("report:export");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    type: searchParams.get("type"),
    format: searchParams.get("format") || "csv",
    preview: searchParams.get("preview") || undefined,
    startDate: searchParams.get("startDate") || undefined,
    endDate: searchParams.get("endDate") || undefined,
    paymentStatus: searchParams.get("paymentStatus") || undefined,
    paymentMethod: searchParams.get("paymentMethod") || undefined,
    page: searchParams.get("page") || undefined,
    pageSize: searchParams.get("pageSize") || undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid export parameters.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const {
    type,
    format,
    preview,
    startDate,
    endDate,
    paymentStatus,
    paymentMethod,
    page,
    pageSize,
  } = parsed.data;

  let title = "SHSSA Report";
  let columns: ExportColumn[] = [];
  let rows: Record<string, unknown>[] = [];

  if (type === "donation_register" || type === "pending_donations") {
    title =
      type === "pending_donations"
        ? "Pending Donations Register"
        : "Donation Register";
    columns = [
      { key: "ref", header: "Ref ID", width: 12 },
      { key: "donation_date", header: "Gift Date", width: 13 },
      { key: "donor_code", header: "Donor ID", width: 13 },
      { key: "donor_name", header: "Donor Name", width: 22 },
      { key: "campaign", header: "Campaign", width: 22 },
      { key: "payment_method", header: "Method", width: 15 },
      { key: "payment_status", header: "Status", width: 12 },
      { key: "amount", header: "Amount ($)", width: 13 },
      { key: "created_mt", header: "Created (MT)", width: 20 },
      { key: "updated_mt", header: "Updated (MT)", width: 20 },
    ];

    let q = auth.supabase
      .from("donations")
      .select(
        "id, donation_date, payment_method, payment_status, amount, created_at, updated_at, donors(donor_code, full_name), campaigns(name)"
      )
      .eq("is_deleted", false)
      .order("donation_date", { ascending: false });

    if (type === "pending_donations") {
      q = q.eq("payment_status", "pending");
    } else if (paymentStatus) {
      q = q.eq("payment_status", paymentStatus);
    }
    if (paymentMethod) q = q.eq("payment_method", paymentMethod);
    if (startDate) q = q.gte("donation_date", startDate);
    if (endDate) q = q.lte("donation_date", endDate);

    const { data } = await q;
    rows = (data ?? []).map((d) => {
      const donor = Array.isArray(d.donors) ? d.donors[0] : d.donors;
      const camp = Array.isArray(d.campaigns) ? d.campaigns[0] : d.campaigns;
      return {
        ref: `DN-${String(d.id).slice(0, 8).toUpperCase()}`,
        donation_date: d.donation_date,
        donor_code: donor?.donor_code ?? "",
        donor_name: donor?.full_name ?? "",
        campaign: camp?.name ?? "General Donation",
        payment_method: d.payment_method,
        payment_status: d.payment_status,
        amount: d.amount,
        created_mt: formatDateTimeMountain(String(d.created_at)),
        updated_mt: formatDateTimeMountain(String(d.updated_at)),
      };
    });
  } else if (type === "donor_register") {
    title = "Donor Register (Active Donors)";
    columns = [
      { key: "donor_code", header: "Donor ID", width: 14 },
      { key: "full_name", header: "Full Name", width: 24 },
      { key: "mobile_number", header: "Mobile", width: 18 },
      { key: "email", header: "Email", width: 28 },
      { key: "postal_address", header: "Address", width: 30 },
      { key: "created_mt", header: "Created (MT)", width: 20 },
      { key: "updated_mt", header: "Updated (MT)", width: 20 },
    ];
    const { data } = await auth.supabase
      .from("donors")
      .select(
        "donor_code, full_name, mobile_number, email, postal_address, created_at, updated_at"
      )
      .eq("is_deleted", false)
      .order("donor_code", { ascending: true });
    rows = (data ?? []).map((d) => ({
      donor_code: d.donor_code,
      full_name: d.full_name,
      mobile_number: d.mobile_number,
      email: d.email,
      postal_address: d.postal_address ?? "",
      created_mt: formatDateTimeMountain(String(d.created_at)),
      updated_mt: formatDateTimeMountain(String(d.updated_at)),
    }));
  } else if (type === "receipt_register") {
    title = "Receipt Register (Preserves Cancelled Receipts)";
    columns = [
      { key: "receipt_number", header: "Receipt #", width: 12 },
      { key: "issue_date", header: "Issue Date", width: 14 },
      { key: "status", header: "Receipt Status", width: 14 },
      { key: "donor_code", header: "Donor ID", width: 14 },
      { key: "donor_name", header: "Donor Name", width: 24 },
      { key: "amount", header: "Amount ($)", width: 14 },
      { key: "cancellation_reason", header: "Cancellation Reason", width: 28 },
    ];
    let rq = auth.supabase
      .from("receipts")
      .select(
        "receipt_number, issue_date, status, cancellation_reason, donations(amount, donors(donor_code, full_name))"
      )
      .order("receipt_number", { ascending: true });
    if (startDate) rq = rq.gte("issue_date", startDate);
    if (endDate) rq = rq.lte("issue_date", endDate);
    const { data } = await rq;
    rows = (data ?? []).map((r) => {
      const dn = Array.isArray(r.donations) ? r.donations[0] : r.donations;
      const donor = dn?.donors
        ? Array.isArray(dn.donors)
          ? dn.donors[0]
          : dn.donors
        : null;
      return {
        receipt_number: String(r.receipt_number),
        issue_date: r.issue_date,
        status: r.status,
        donor_code: donor?.donor_code ?? "",
        donor_name: donor?.full_name ?? "",
        amount: dn?.amount ?? "",
        cancellation_reason: r.cancellation_reason ?? "",
      };
    });
  } else if (type === "campaign_report") {
    title = "Campaign Collection Report (Verified Only)";
    columns = [
      { key: "slug", header: "Campaign Slug", width: 24 },
      { key: "name", header: "Campaign", width: 28 },
      { key: "status", header: "Status", width: 14 },
      { key: "target_amount", header: "Target ($)", width: 16 },
      { key: "verified_amount", header: "Verified ($)", width: 16 },
      { key: "contributor_count", header: "Contributors", width: 14 },
    ];
    const [{ data: camps }, { data: verifiedDonations }] = await Promise.all([
      auth.supabase
        .from("campaigns")
        .select("id, slug, name, status, target_amount, is_deleted")
        .order("name", { ascending: true }),
      auth.supabase
        .from("donations")
        .select("campaign_id, donor_id, amount")
        .eq("is_deleted", false)
        .eq("payment_status", "verified"),
    ]);

    const agg = new Map<string, { cents: number; donors: Set<string> }>();
    for (const d of verifiedDonations ?? []) {
      const key = d.campaign_id ? String(d.campaign_id) : "__general__";
      const entry = agg.get(key) ?? { cents: 0, donors: new Set<string>() };
      entry.cents += parseAmountToCents(String(d.amount));
      if (d.donor_id) entry.donors.add(String(d.donor_id));
      agg.set(key, entry);
    }

    rows = (camps ?? [])
      .filter((c) => !c.is_deleted || (agg.get(String(c.id))?.cents ?? 0) > 0)
      .map((c) => {
        const stats = agg.get(String(c.id));
        return {
          slug: c.slug,
          name: c.is_deleted ? `${c.name} (Archived)` : c.name,
          status: c.is_deleted ? "archived" : c.status,
          target_amount: c.target_amount,
          verified_amount: ((stats?.cents ?? 0) / 100).toFixed(2),
          contributor_count: stats?.donors.size ?? 0,
        };
      });

    const genStats = agg.get("__general__");
    if (genStats && genStats.cents > 0) {
      rows.push({
        slug: "general-donation",
        name: "General / Unassigned Donations",
        status: "active",
        target_amount: "—",
        verified_amount: (genStats.cents / 100).toFixed(2),
        contributor_count: genStats.donors.size,
      });
    }
  } else if (type === "financial_summary") {
    title = "Financial Summary (Explicit Status Breakdown)";
    columns = [
      { key: "category", header: "Status Category", width: 28 },
      { key: "count", header: "Record Count", width: 16 },
      { key: "total", header: "Total Amount ($)", width: 20 },
    ];
    const { data } = await auth.supabase
      .from("donations")
      .select("amount, payment_status, is_deleted")
      .eq("is_deleted", false);
    const s = summarizeDonations(data ?? []);
    rows = [
      {
        category: "Verified (Collected Funds)",
        count: s.verifiedCount,
        total: s.verifiedTotalFormatted,
      },
      {
        category: "Pending (Not Yet Collected)",
        count: s.pendingCount,
        total: `$${(s.pendingTotalPaise / 100).toFixed(2)}`,
      },
      { category: "Failed", count: s.failedCount, total: "Excluded" },
      { category: "Reversed", count: s.reversedCount, total: "Excluded" },
    ];
  } else if (type === "expense_register") {
    title = "Expense & Utilization Register";
    columns = [
      { key: "expense_code", header: "Expense Code", width: 14 },
      { key: "expense_date", header: "Expense Date", width: 14 },
      { key: "category", header: "Category", width: 22 },
      { key: "purpose", header: "Purpose", width: 32 },
      { key: "vendor_name", header: "Vendor / Payee", width: 20 },
      { key: "campaign", header: "Campaign / Fund", width: 22 },
      { key: "amount", header: "Amount ($)", width: 14 },
      { key: "payment_method", header: "Method", width: 16 },
      { key: "created_mt", header: "Created (MT)", width: 22 },
      { key: "updated_mt", header: "Updated (MT)", width: 22 },
    ];
    let q = auth.supabase
      .from("expenses")
      .select(
        "expense_code, expense_date, category, purpose, vendor_name, amount, payment_method, created_at, updated_at, campaigns(name)"
      )
      .eq("is_deleted", false)
      .order("expense_date", { ascending: false });
    if (startDate) q = q.gte("expense_date", startDate);
    if (endDate) q = q.lte("expense_date", endDate);
    if (paymentMethod) q = q.eq("payment_method", paymentMethod);
    const { data } = await q;
    rows = (data ?? []).map((e) => {
      const camp = Array.isArray(e.campaigns) ? e.campaigns[0] : e.campaigns;
      return {
        expense_code: e.expense_code,
        expense_date: e.expense_date,
        category: e.category,
        purpose: e.purpose,
        vendor_name: e.vendor_name ?? "",
        campaign: camp?.name ?? "General / Unassigned",
        amount: e.amount,
        payment_method: e.payment_method,
        created_mt: formatDateTimeMountain(e.created_at),
        updated_mt: formatDateTimeMountain(e.updated_at),
      };
    });
  } else if (type === "audit_trail") {
    title = "Audit Trail";
    columns = [
      { key: "timestamp_mt", header: "When (MT)", width: 22 },
      { key: "actor", header: "Performed By", width: 26 },
      { key: "action_label", header: "Action", width: 28 },
      { key: "entity", header: "Record Type", width: 16 },
      { key: "details", header: "Details / Changes", width: 28 },
      { key: "reason", header: "Justification / Reason", width: 26 },
    ];
    let q = auth.supabase
      .from("audit_logs")
      .select(
        "id, created_at, actor_id, actor_role, action, entity_type, previous_values, new_values, reason"
      )
      .order("created_at", { ascending: false })
      .limit(1000);
    if (startDate) q = q.gte("created_at", `${startDate}T00:00:00Z`);
    if (endDate) q = q.lte("created_at", `${endDate}T23:59:59Z`);
    const { data } = await q;

    const actorIds = Array.from(
      new Set((data ?? []).map((a) => a.actor_id).filter(Boolean))
    ) as string[];
    const actorNames = new Map<string, string>();
    if (actorIds.length > 0) {
      const { data: profs } = await auth.supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", actorIds);
      for (const p of profs ?? []) {
        actorNames.set(String(p.id), `${p.full_name} (${p.email})`);
      }
    }

    rows = (data ?? []).map((a) => ({
      timestamp_mt: formatDateTimeMountain(String(a.created_at)),
      actor: a.actor_id
        ? actorNames.get(String(a.actor_id)) ?? String(a.actor_role ?? "System")
        : String(a.actor_role ?? "System"),
      action_label: formatActionLabel(String(a.action)),
      entity: String(a.entity_type).replace("_", " "),
      details: summarizeAuditChange(
        (a.previous_values as Record<string, unknown> | null) ?? null,
        (a.new_values as Record<string, unknown> | null) ?? null
      ),
      reason: a.reason ?? "",
    }));
  }

  if (preview === "true" || format === "json") {
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return NextResponse.json({
      title,
      columns,
      rows: rows.slice(start, start + pageSize),
      totalRows: rows.length,
      page: safePage,
      pageSize,
      totalPages,
    });
  }

  await auth.supabase.from("audit_logs").insert({
    actor_id: auth.actor.userId,
    actor_role: auth.actor.role,
    action: "report.exported",
    entity_type: "report",
    new_values: {
      type,
      format,
      filters: { startDate, endDate, paymentStatus, paymentMethod },
      rowCount: rows.length,
    },
  });

  const subtitle = `Generated ${formatDateTimeMountain(new Date())} MT | Rows: ${rows.length}`;
  const fileBase = `shssa-${type}-${new Date().toISOString().slice(0, 10)}`;

  if (format === "xlsx") {
    const buf = await toXlsxBuffer(type, title, columns, rows);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileBase}.xlsx"`,
      },
    });
  }

  if (format === "pdf") {
    const buf = await toPdfBuffer(title, subtitle, columns, rows);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileBase}.pdf"`,
      },
    });
  }

  const buf = toCsvBuffer(columns, rows);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileBase}.csv"`,
    },
  });
}
