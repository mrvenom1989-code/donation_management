import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedPermission } from "@/lib/permissions/server-auth";
import {
  formatDateTimeMountain,
  mountainDateEndToUtcIso,
  mountainDateStartToUtcIso,
} from "@/lib/utilities/datetime";
import { formatCadFromCents, parseAmountToCents } from "@/lib/utilities/money";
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
  campaignId: z.string().optional(),
  minAmount: z.string().optional(),
  maxAmount: z.string().optional(),
  groupBy: z
    .enum([
      "campaign",
      "payment_method",
      "campaign_method",
      "amount_tier",
      "status",
    ])
    .default("campaign"),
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
    campaignId: searchParams.get("campaignId") || undefined,
    minAmount: searchParams.get("minAmount") || undefined,
    maxAmount: searchParams.get("maxAmount") || undefined,
    groupBy: searchParams.get("groupBy") || undefined,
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
    campaignId,
    minAmount,
    maxAmount,
    groupBy,
    page,
    pageSize,
  } = parsed.data;

  let minCents: number | null = null;
  let maxCents: number | null = null;
  try {
    if (minAmount && minAmount.trim() !== "") {
      minCents = parseAmountToCents(minAmount.trim());
    }
    if (maxAmount && maxAmount.trim() !== "") {
      maxCents = parseAmountToCents(maxAmount.trim());
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid minimum or maximum amount." },
      { status: 400 }
    );
  }
  if (minCents !== null && maxCents !== null && minCents > maxCents) {
    return NextResponse.json(
      { error: "Minimum amount cannot be greater than maximum amount." },
      { status: 400 }
    );
  }
  const minAmountStr = minCents !== null ? (minCents / 100).toFixed(2) : null;
  const maxAmountStr = maxCents !== null ? (maxCents / 100).toFixed(2) : null;

  const formatDollars = (cents: number) => formatCadFromCents(cents);

  let title = "SHSSA Report";
  let columns: ExportColumn[] = [];
  let rows: Record<string, unknown>[] = [];
  let totalsRow: Record<string, unknown> | null = null;
  let summary: {
    recordCount: number;
    totalLabel: string;
    totalAmount: string;
    secondaryLabel?: string;
    secondaryValue?: string;
    numericColumnKey?: string;
  } | null = null;
  let breakdowns: Array<{
    key: string;
    title: string;
    subtitle: string;
    items: Array<{
      label: string;
      count: number;
      totalFormatted: string;
      sharePct: number;
    }>;
  }> | null = null;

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
    if (campaignId === "general") {
      q = q.is("campaign_id", null);
    } else if (campaignId) {
      q = q.eq("campaign_id", campaignId);
    }
    if (minAmountStr !== null) q = q.gte("amount", minAmountStr);
    if (maxAmountStr !== null) q = q.lte("amount", maxAmountStr);
    if (startDate) q = q.gte("donation_date", startDate);
    if (endDate) q = q.lte("donation_date", endDate);

    const { data } = await q;
    let totalCents = 0;
    let verifiedCents = 0;
    rows = (data ?? []).map((d) => {
      const donor = Array.isArray(d.donors) ? d.donors[0] : d.donors;
      const camp = Array.isArray(d.campaigns) ? d.campaigns[0] : d.campaigns;
      const cents = parseAmountToCents(String(d.amount));
      totalCents += cents;
      if (d.payment_status === "verified") verifiedCents += cents;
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
    totalsRow = {
      ref: "TOTAL",
      donation_date: "",
      donor_code: "",
      donor_name: `${rows.length} donation(s)`,
      campaign: "",
      payment_method: "",
      payment_status: "",
      amount: (totalCents / 100).toFixed(2),
      created_mt: "",
      updated_mt: "",
    };
    summary = {
      recordCount: rows.length,
      totalLabel:
        type === "pending_donations" ? "Total Pending" : "Total Filtered Amount",
      totalAmount: formatDollars(totalCents),
      secondaryLabel:
        type === "pending_donations" ? "Status" : "Verified Portion",
      secondaryValue:
        type === "pending_donations"
          ? "Not Yet Collected"
          : formatDollars(verifiedCents),
      numericColumnKey: "amount",
    };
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
    let dq = auth.supabase
      .from("donors")
      .select(
        "donor_code, full_name, mobile_number, email, postal_address, created_at, updated_at"
      )
      .eq("is_deleted", false)
      .order("donor_code", { ascending: true });
    if (startDate) dq = dq.gte("created_at", mountainDateStartToUtcIso(startDate));
    if (endDate) dq = dq.lte("created_at", mountainDateEndToUtcIso(endDate));
    const { data } = await dq;
    rows = (data ?? []).map((d) => ({
      donor_code: d.donor_code,
      full_name: d.full_name,
      mobile_number: d.mobile_number,
      email: d.email,
      postal_address: d.postal_address ?? "",
      created_mt: formatDateTimeMountain(String(d.created_at)),
      updated_mt: formatDateTimeMountain(String(d.updated_at)),
    }));
    totalsRow = {
      donor_code: "TOTAL",
      full_name: `${rows.length} active donor(s)`,
      mobile_number: "",
      email: "",
      postal_address: "",
      created_mt: "",
      updated_mt: "",
    };
    summary = {
      recordCount: rows.length,
      totalLabel: "Active Donors",
      totalAmount: String(rows.length),
    };
  } else if (type === "receipt_register") {
    title = "Receipt Register (Preserves Cancelled Receipts)";
    columns = [
      { key: "receipt_number", header: "Receipt #", width: 12 },
      { key: "issue_date", header: "Issue Date", width: 14 },
      { key: "status", header: "Receipt Status", width: 14 },
      { key: "donor_code", header: "Donor ID", width: 14 },
      { key: "donor_name", header: "Donor Name", width: 24 },
      { key: "campaign", header: "Campaign", width: 22 },
      { key: "amount", header: "Amount ($)", width: 14 },
      { key: "cancellation_reason", header: "Cancellation Reason", width: 28 },
    ];
    let rq = auth.supabase
      .from("receipts")
      .select(
        "receipt_number, issue_date, status, cancellation_reason, donations(amount, payment_status, payment_method, campaign_id, campaigns(name), donors(donor_code, full_name))"
      )
      .order("receipt_number", { ascending: true });
    if (startDate) rq = rq.gte("issue_date", startDate);
    if (endDate) rq = rq.lte("issue_date", endDate);
    const { data } = await rq;
    let issuedTotalCents = 0;
    let activeIssuedCount = 0;
    let cancelledCount = 0;
    let pendingCancelCount = 0;
    const mapped = (data ?? [])
      .filter((r) => {
        const dn = Array.isArray(r.donations) ? r.donations[0] : r.donations;
        if (!dn) return false;
        if (paymentStatus && dn.payment_status !== paymentStatus) return false;
        if (paymentMethod && dn.payment_method !== paymentMethod) return false;
        if (campaignId === "general" && dn.campaign_id !== null) return false;
        if (campaignId && campaignId !== "general" && dn.campaign_id !== campaignId) {
          return false;
        }
        const amtCents = parseAmountToCents(String(dn.amount ?? "0"));
        if (minCents !== null && amtCents < minCents) return false;
        if (maxCents !== null && amtCents > maxCents) return false;
        return true;
      })
      .map((r) => {
        const dn = Array.isArray(r.donations) ? r.donations[0] : r.donations;
        const donor = dn?.donors
          ? Array.isArray(dn.donors)
            ? dn.donors[0]
            : dn.donors
          : null;
        const camp = dn?.campaigns
          ? Array.isArray(dn.campaigns)
            ? dn.campaigns[0]
            : dn.campaigns
          : null;
        const isReversedWithActiveReceipt =
          r.status === "issued" && dn?.payment_status === "reversed";
        if (r.status === "issued" && !isReversedWithActiveReceipt && dn?.amount != null) {
          issuedTotalCents += parseAmountToCents(String(dn.amount));
          activeIssuedCount += 1;
        } else if (r.status === "cancelled") {
          cancelledCount += 1;
        } else if (isReversedWithActiveReceipt) {
          pendingCancelCount += 1;
        }
        return {
          receipt_number: String(r.receipt_number),
          issue_date: r.issue_date,
          status: r.status,
          donor_code: donor?.donor_code ?? "",
          donor_name: donor?.full_name ?? "",
          campaign: camp?.name ?? "General Donation",
          amount: dn?.amount ?? "",
          cancellation_reason:
            r.cancellation_reason ??
            (isReversedWithActiveReceipt
              ? "Donation reversed — cancellation required"
              : ""),
        };
      });
    rows = mapped;
    const excludedNotes: string[] = [];
    if (cancelledCount > 0) {
      excludedNotes.push(`${cancelledCount} cancelled`);
    }
    if (pendingCancelCount > 0) {
      excludedNotes.push(`${pendingCancelCount} reversed pending cancellation`);
    }
    totalsRow = {
      receipt_number: "TOTAL",
      issue_date: "",
      status: `${activeIssuedCount} issued`,
      donor_code: "",
      donor_name: `${rows.length} receipt(s)`,
      campaign: "",
      amount: (issuedTotalCents / 100).toFixed(2),
      cancellation_reason:
        excludedNotes.length > 0
          ? `${excludedNotes.join(", ")} (excluded from total)`
          : "",
    };
    summary = {
      recordCount: rows.length,
      totalLabel: "Issued Receipts Total",
      totalAmount: formatDollars(issuedTotalCents),
      secondaryLabel: "Cancelled",
      secondaryValue: String(cancelledCount),
      numericColumnKey: "amount",
    };
  } else if (type === "campaign_report") {
    let allDonationsQuery = auth.supabase
      .from("donations")
      .select("campaign_id, donor_id, amount, payment_method, payment_status")
      .eq("is_deleted", false);
    if (startDate) allDonationsQuery = allDonationsQuery.gte("donation_date", startDate);
    if (endDate) allDonationsQuery = allDonationsQuery.lte("donation_date", endDate);
    if (paymentMethod) allDonationsQuery = allDonationsQuery.eq("payment_method", paymentMethod);
    if (campaignId === "general") {
      allDonationsQuery = allDonationsQuery.is("campaign_id", null);
    } else if (campaignId) {
      allDonationsQuery = allDonationsQuery.eq("campaign_id", campaignId);
    }
    if (minAmountStr !== null) allDonationsQuery = allDonationsQuery.gte("amount", minAmountStr);
    if (maxAmountStr !== null) allDonationsQuery = allDonationsQuery.lte("amount", maxAmountStr);

    const [{ data: camps }, { data: matchingDonations }] = await Promise.all([
      auth.supabase
        .from("campaigns")
        .select("id, slug, name, status, target_amount, is_deleted")
        .order("name", { ascending: true }),
      allDonationsQuery,
    ]);

    const campNameMap = new Map<string, string>();
    for (const c of camps ?? []) {
      campNameMap.set(
        String(c.id),
        c.is_deleted ? `${c.name} (Archived)` : c.name
      );
    }

    const formatMethodLabel = (m: string) => {
      const map: Record<string, string> = {
        cash: "Cash",
        bank_transfer: "E-Transfer / Bank",
        cheque: "Cheque",
        card: "Card",
        upi: "UPI",
        gateway: "Online Gateway",
        other: "Other",
      };
      return map[m] ?? m;
    };

    const getAmountTier = (cents: number) => {
      if (cents < 5100) return "Under $51";
      if (cents <= 25000) return "$51 – $250";
      if (cents <= 100000) return "$251 – $1,000";
      return "$1,001+";
    };

    const allMatched = matchingDonations ?? [];
    const verifiedDonations = allMatched.filter(
      (d) => d.payment_status === "verified"
    );

    const allVerifiedCents = verifiedDonations.reduce(
      (acc, d) => acc + parseAmountToCents(String(d.amount)),
      0
    );
    const pct = (cents: number) =>
      allVerifiedCents > 0
        ? Math.round((cents / allVerifiedCents) * 1000) / 10
        : 0;

    // Build reusable breakdown cards (returned in JSON preview)
    const methodAgg = new Map<string, { cents: number; count: number; donors: Set<string> }>();
    const tierOrder = ["Under $51", "$51 – $250", "$251 – $1,000", "$1,001+"];
    const tierAgg = new Map<string, { cents: number; count: number; donors: Set<string> }>();
    for (const t of tierOrder) {
      tierAgg.set(t, { cents: 0, count: 0, donors: new Set<string>() });
    }
    const statusOrder = ["verified", "pending", "failed", "reversed"];
    const statusAgg = new Map<string, { cents: number; count: number; donors: Set<string> }>();
    for (const s of statusOrder) {
      statusAgg.set(s, { cents: 0, count: 0, donors: new Set<string>() });
    }

    for (const d of allMatched) {
      const cents = parseAmountToCents(String(d.amount));
      const st = statusAgg.get(String(d.payment_status)) ?? {
        cents: 0,
        count: 0,
        donors: new Set<string>(),
      };
      st.cents += cents;
      st.count += 1;
      if (d.donor_id) st.donors.add(String(d.donor_id));
      statusAgg.set(String(d.payment_status), st);

      if (d.payment_status === "verified") {
        const mKey = String(d.payment_method);
        const me = methodAgg.get(mKey) ?? {
          cents: 0,
          count: 0,
          donors: new Set<string>(),
        };
        me.cents += cents;
        me.count += 1;
        if (d.donor_id) me.donors.add(String(d.donor_id));
        methodAgg.set(mKey, me);

        const tKey = getAmountTier(cents);
        const te = tierAgg.get(tKey) ?? {
          cents: 0,
          count: 0,
          donors: new Set<string>(),
        };
        te.cents += cents;
        te.count += 1;
        if (d.donor_id) te.donors.add(String(d.donor_id));
        tierAgg.set(tKey, te);
      }
    }

    const totalAllStatusCents = allMatched.reduce(
      (acc, d) => acc + parseAmountToCents(String(d.amount)),
      0
    );

    breakdowns = [
      {
        key: "payment_method",
        title: "By Mode of Payment",
        subtitle: "Verified donations",
        items: Array.from(methodAgg.entries())
          .sort((a, b) => b[1].cents - a[1].cents)
          .map(([m, stats]) => ({
            label: formatMethodLabel(m),
            count: stats.count,
            totalFormatted: formatDollars(stats.cents),
            sharePct: pct(stats.cents),
          })),
      },
      {
        key: "amount_tier",
        title: "By Gift Size Group",
        subtitle: "Verified donations",
        items: tierOrder.map((t) => {
          const stats = tierAgg.get(t)!;
          return {
            label: t,
            count: stats.count,
            totalFormatted: formatDollars(stats.cents),
            sharePct: pct(stats.cents),
          };
        }),
      },
      {
        key: "status",
        title: "By Payment Status",
        subtitle: "All matching records",
        items: statusOrder.map((s) => {
          const stats = statusAgg.get(s)!;
          const share =
            totalAllStatusCents > 0
              ? Math.round((stats.cents / totalAllStatusCents) * 1000) / 10
              : 0;
          return {
            label: s.charAt(0).toUpperCase() + s.slice(1),
            count: stats.count,
            totalFormatted: formatDollars(stats.cents),
            sharePct: share,
          };
        }),
      },
    ];

    const allDonors = new Set<string>(
      verifiedDonations.map((d) => String(d.donor_id)).filter(Boolean)
    );

    if (groupBy === "payment_method") {
      title = "Campaign Report — Grouped by Mode of Payment (Verified Only)";
      columns = [
        { key: "method", header: "Payment Mode", width: 24 },
        { key: "count", header: "Donations", width: 14 },
        { key: "contributors", header: "Contributors", width: 14 },
        { key: "verified_amount", header: "Verified ($)", width: 18 },
        { key: "share_pct", header: "Share (%)", width: 14 },
      ];
      rows = Array.from(methodAgg.entries())
        .sort((a, b) => b[1].cents - a[1].cents)
        .map(([m, stats]) => ({
          method: formatMethodLabel(m),
          count: stats.count,
          contributors: stats.donors.size,
          verified_amount: (stats.cents / 100).toFixed(2),
          share_pct: `${pct(stats.cents).toFixed(1)}%`,
        }));
      totalsRow = {
        method: "TOTAL",
        count: verifiedDonations.length,
        contributors: allDonors.size,
        verified_amount: (allVerifiedCents / 100).toFixed(2),
        share_pct: allVerifiedCents > 0 ? "100.0%" : "0.0%",
      };
      summary = {
        recordCount: rows.length,
        totalLabel: "Total Verified Raised",
        totalAmount: formatDollars(allVerifiedCents),
        secondaryLabel: "Payment Modes",
        secondaryValue: String(rows.length),
        numericColumnKey: "verified_amount",
      };
    } else if (groupBy === "campaign_method") {
      title = "Campaign Report — Campaign × Mode of Payment (Verified Only)";
      columns = [
        { key: "campaign", header: "Campaign / Fund", width: 28 },
        { key: "method", header: "Payment Mode", width: 22 },
        { key: "count", header: "Donations", width: 12 },
        { key: "contributors", header: "Contributors", width: 14 },
        { key: "verified_amount", header: "Verified ($)", width: 16 },
        { key: "share_pct", header: "Share (%)", width: 12 },
      ];
      const cmAgg = new Map<
        string,
        { campLabel: string; methodLabel: string; cents: number; count: number; donors: Set<string> }
      >();
      for (const d of verifiedDonations) {
        const campLabel = d.campaign_id
          ? campNameMap.get(String(d.campaign_id)) ?? "Campaign"
          : "General / Unassigned Donations";
        const methodLabel = formatMethodLabel(String(d.payment_method));
        const key = `${campLabel}|||${methodLabel}`;
        const entry = cmAgg.get(key) ?? {
          campLabel,
          methodLabel,
          cents: 0,
          count: 0,
          donors: new Set<string>(),
        };
        entry.cents += parseAmountToCents(String(d.amount));
        entry.count += 1;
        if (d.donor_id) entry.donors.add(String(d.donor_id));
        cmAgg.set(key, entry);
      }
      rows = Array.from(cmAgg.values())
        .sort(
          (a, b) =>
            a.campLabel.localeCompare(b.campLabel) || b.cents - a.cents
        )
        .map((entry) => ({
          campaign: entry.campLabel,
          method: entry.methodLabel,
          count: entry.count,
          contributors: entry.donors.size,
          verified_amount: (entry.cents / 100).toFixed(2),
          share_pct: `${pct(entry.cents).toFixed(1)}%`,
        }));
      totalsRow = {
        campaign: "TOTAL",
        method: `${rows.length} group(s)`,
        count: verifiedDonations.length,
        contributors: allDonors.size,
        verified_amount: (allVerifiedCents / 100).toFixed(2),
        share_pct: allVerifiedCents > 0 ? "100.0%" : "0.0%",
      };
      summary = {
        recordCount: rows.length,
        totalLabel: "Total Verified Raised",
        totalAmount: formatDollars(allVerifiedCents),
        secondaryLabel: "Campaign × Mode Groups",
        secondaryValue: String(rows.length),
        numericColumnKey: "verified_amount",
      };
    } else if (groupBy === "amount_tier") {
      title = "Campaign Report — Grouped by Gift Size (Verified Only)";
      columns = [
        { key: "tier", header: "Gift Size Group", width: 24 },
        { key: "count", header: "Donations", width: 14 },
        { key: "contributors", header: "Contributors", width: 14 },
        { key: "verified_amount", header: "Verified ($)", width: 18 },
        { key: "share_pct", header: "Share (%)", width: 14 },
      ];
      rows = tierOrder.map((t) => {
        const stats = tierAgg.get(t)!;
        return {
          tier: t,
          count: stats.count,
          contributors: stats.donors.size,
          verified_amount: (stats.cents / 100).toFixed(2),
          share_pct: `${pct(stats.cents).toFixed(1)}%`,
        };
      });
      totalsRow = {
        tier: "TOTAL",
        count: verifiedDonations.length,
        contributors: allDonors.size,
        verified_amount: (allVerifiedCents / 100).toFixed(2),
        share_pct: allVerifiedCents > 0 ? "100.0%" : "0.0%",
      };
      summary = {
        recordCount: verifiedDonations.length,
        totalLabel: "Total Verified Raised",
        totalAmount: formatDollars(allVerifiedCents),
        secondaryLabel: "Unique Contributors",
        secondaryValue: String(allDonors.size),
        numericColumnKey: "verified_amount",
      };
    } else if (groupBy === "status") {
      title = "Campaign Report — Grouped by Payment Status";
      columns = [
        { key: "status", header: "Payment Status", width: 22 },
        { key: "count", header: "Donations", width: 14 },
        { key: "contributors", header: "Contributors", width: 14 },
        { key: "total_amount", header: "Amount ($)", width: 18 },
        { key: "note", header: "Counting Rule", width: 28 },
      ];
      const allMatchedDonors = new Set(
        allMatched.map((d) => String(d.donor_id)).filter(Boolean)
      );
      rows = statusOrder.map((s) => {
        const stats = statusAgg.get(s)!;
        return {
          status: s.charAt(0).toUpperCase() + s.slice(1),
          count: stats.count,
          contributors: stats.donors.size,
          total_amount: (stats.cents / 100).toFixed(2),
          note:
            s === "verified"
              ? "Counted as collected"
              : s === "pending"
              ? "Awaiting confirmation"
              : "Excluded from totals",
        };
      });
      totalsRow = {
        status: "TOTAL (All)",
        count: allMatched.length,
        contributors: allMatchedDonors.size,
        total_amount: `Verified: ${formatDollars(allVerifiedCents)}`,
        note: "Only Verified counts as collected",
      };
      summary = {
        recordCount: allMatched.length,
        totalLabel: "Verified Collected",
        totalAmount: formatDollars(allVerifiedCents),
        secondaryLabel: "Pending",
        secondaryValue: formatDollars(statusAgg.get("pending")!.cents),
      };
    } else {
      title = "Campaign Collection Report (Verified Only)";
      columns = [
        { key: "slug", header: "Campaign Slug", width: 24 },
        { key: "name", header: "Campaign", width: 28 },
        { key: "status", header: "Status", width: 14 },
        { key: "target_amount", header: "Target ($)", width: 16 },
        { key: "verified_amount", header: "Verified ($)", width: 16 },
        { key: "contributor_count", header: "Contributors", width: 14 },
      ];

      const agg = new Map<string, { cents: number; donors: Set<string> }>();
      for (const d of verifiedDonations) {
        const key = d.campaign_id ? String(d.campaign_id) : "__general__";
        const entry = agg.get(key) ?? { cents: 0, donors: new Set<string>() };
        entry.cents += parseAmountToCents(String(d.amount));
        if (d.donor_id) entry.donors.add(String(d.donor_id));
        agg.set(key, entry);
      }

      rows = (camps ?? [])
        .filter((c) => {
          if (campaignId === "general") return false;
          if (campaignId && String(c.id) !== campaignId) return false;
          return !c.is_deleted || (agg.get(String(c.id))?.cents ?? 0) > 0;
        })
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
      if (
        genStats &&
        genStats.cents > 0 &&
        (!campaignId || campaignId === "general")
      ) {
        rows.push({
          slug: "general-donation",
          name: "General / Unassigned Donations",
          status: "active",
          target_amount: "—",
          verified_amount: (genStats.cents / 100).toFixed(2),
          contributor_count: genStats.donors.size,
        });
      }

      let totalTargetCents = 0;
      let totalVerifiedCents = 0;
      for (const r of rows) {
        if (r.target_amount && r.target_amount !== "—") {
          try {
            totalTargetCents += parseAmountToCents(String(r.target_amount));
          } catch {
            // ignore non-numeric target
          }
        }
        totalVerifiedCents += parseAmountToCents(String(r.verified_amount ?? "0"));
      }
      totalsRow = {
        slug: "TOTAL",
        name: `${rows.length} campaign(s)`,
        status: "",
        target_amount: (totalTargetCents / 100).toFixed(2),
        verified_amount: (totalVerifiedCents / 100).toFixed(2),
        contributor_count: allDonors.size,
      };
      summary = {
        recordCount: rows.length,
        totalLabel: "Total Verified Raised",
        totalAmount: formatDollars(totalVerifiedCents),
        secondaryLabel: "Unique Contributors",
        secondaryValue: String(allDonors.size),
        numericColumnKey: "verified_amount",
      };
    }
  } else if (type === "financial_summary") {
    title = "Financial Summary (Explicit Status Breakdown)";
    columns = [
      { key: "category", header: "Status Category", width: 28 },
      { key: "count", header: "Record Count", width: 16 },
      { key: "total", header: "Total Amount ($)", width: 20 },
    ];
    let fq = auth.supabase
      .from("donations")
      .select("amount, payment_status, is_deleted")
      .eq("is_deleted", false);
    if (startDate) fq = fq.gte("donation_date", startDate);
    if (endDate) fq = fq.lte("donation_date", endDate);
    if (paymentMethod) fq = fq.eq("payment_method", paymentMethod);
    if (campaignId === "general") {
      fq = fq.is("campaign_id", null);
    } else if (campaignId) {
      fq = fq.eq("campaign_id", campaignId);
    }
    if (minAmountStr !== null) fq = fq.gte("amount", minAmountStr);
    if (maxAmountStr !== null) fq = fq.lte("amount", maxAmountStr);

    const { data } = await fq;
    const s = summarizeDonations(data ?? []);
    const totalCount =
      s.verifiedCount + s.pendingCount + s.failedCount + s.reversedCount;
    rows = [
      {
        category: "Verified (Collected Funds)",
        count: s.verifiedCount,
        total: s.verifiedTotalFormatted,
      },
      {
        category: "Pending (Not Yet Collected)",
        count: s.pendingCount,
        total: formatCadFromCents(s.pendingTotalPaise),
      },
      { category: "Failed", count: s.failedCount, total: "Excluded" },
      { category: "Reversed", count: s.reversedCount, total: "Excluded" },
    ];
    totalsRow = {
      category: "TOTAL (All Recorded)",
      count: totalCount,
      total: `Verified: ${s.verifiedTotalFormatted}`,
    };
    summary = {
      recordCount: totalCount,
      totalLabel: "Verified Collected",
      totalAmount: s.verifiedTotalFormatted,
      secondaryLabel: "Pending (Uncollected)",
      secondaryValue: formatCadFromCents(s.pendingTotalPaise),
    };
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
    if (campaignId === "general") {
      q = q.is("campaign_id", null);
    } else if (campaignId) {
      q = q.eq("campaign_id", campaignId);
    }
    if (minAmountStr !== null) q = q.gte("amount", minAmountStr);
    if (maxAmountStr !== null) q = q.lte("amount", maxAmountStr);

    const { data } = await q;
    let totalExpenseCents = 0;
    rows = (data ?? []).map((e) => {
      const camp = Array.isArray(e.campaigns) ? e.campaigns[0] : e.campaigns;
      totalExpenseCents += parseAmountToCents(String(e.amount));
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
    totalsRow = {
      expense_code: "TOTAL",
      expense_date: "",
      category: "",
      purpose: `${rows.length} expense(s)`,
      vendor_name: "",
      campaign: "",
      amount: (totalExpenseCents / 100).toFixed(2),
      payment_method: "",
      created_mt: "",
      updated_mt: "",
    };
    summary = {
      recordCount: rows.length,
      totalLabel: "Total Recorded Expenses",
      totalAmount: formatDollars(totalExpenseCents),
      numericColumnKey: "amount",
    };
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
    if (startDate) q = q.gte("created_at", mountainDateStartToUtcIso(startDate));
    if (endDate) q = q.lte("created_at", mountainDateEndToUtcIso(endDate));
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
    totalsRow = {
      timestamp_mt: "TOTAL",
      actor: `${rows.length} audit event(s)`,
      action_label: "",
      entity: "",
      details: "",
      reason: "",
    };
    summary = {
      recordCount: rows.length,
      totalLabel: "Audit Events",
      totalAmount: String(rows.length),
    };
  }

  if (preview === "true" || format === "json") {
    const includeCampaigns = searchParams.get("includeCampaigns") === "true";
    const campaignsPromise = includeCampaigns
      ? auth.supabase
          .from("campaigns")
          .select("id, name, slug, status, is_deleted")
          .order("name", { ascending: true })
      : Promise.resolve({ data: null, error: null });
    const campaignsRes = await campaignsPromise;
    const buildMoneyChart = (
      items: Record<string, unknown>[],
      labelKey: string,
      valueKey: string,
      filterFn?: (r: Record<string, unknown>) => boolean
    ) => {
      const map = new Map<string, number>();
      for (const r of items) {
        if (filterFn && !filterFn(r)) continue;
        const label = String(r[labelKey] || "Unassigned").slice(0, 24);
        const raw = String(r[valueKey] ?? "0").replace(/[^0-9.-]/g, "");
        const cents = (() => {
          try {
            return parseAmountToCents(raw || "0");
          } catch {
            return 0;
          }
        })();
        map.set(label, (map.get(label) ?? 0) + cents);
      }
      return Array.from(map.entries())
        .map(([label, cents]) => ({
          label,
          value: Number((cents / 100).toFixed(2)),
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10);
    };

    const buildCountChart = (
      items: Record<string, unknown>[],
      labelFn: (r: Record<string, unknown>) => string
    ) => {
      const map = new Map<string, number>();
      for (const r of items) {
        const label = labelFn(r);
        map.set(label, (map.get(label) ?? 0) + 1);
      }
      return Array.from(map.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10);
    };

    const charts: Array<{
      title: string;
      unit: "currency" | "count";
      color: string;
      data: Array<{ label: string; value: number }>;
    }> = [];

    if (type === "donation_register" || type === "pending_donations") {
      charts.push(
        {
          title:
            type === "pending_donations"
              ? "Pending Amount by Campaign ($)"
              : "Collection by Campaign ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "campaign", "amount"),
        },
        {
          title:
            type === "pending_donations"
              ? "Pending Amount by Payment Mode ($)"
              : "Collection by Payment Mode ($)",
          unit: "currency",
          color: "#EA580C",
          data: buildMoneyChart(rows, "payment_method", "amount"),
        }
      );
    } else if (type === "campaign_report") {
      if (groupBy === "campaign") {
        charts.push({
          title: "Verified Collection by Campaign ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "name", "verified_amount"),
        });
      } else if (groupBy === "payment_method") {
        charts.push({
          title: "Verified Collection by Payment Mode ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "method", "verified_amount"),
        });
      } else if (groupBy === "campaign_method") {
        charts.push({
          title: "Verified Collection by Campaign ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "campaign", "verified_amount"),
        });
      } else if (groupBy === "amount_tier") {
        charts.push({
          title: "Verified Collection by Gift Size ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "tier", "verified_amount"),
        });
      } else {
        charts.push({
          title: "Donations by Payment Status ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "status", "total_amount"),
        });
      }

      const modeBreakdown = breakdowns?.find((b) => b.key === "payment_method");
      if (modeBreakdown) {
        charts.push({
          title: "Verified Collection by Payment Mode ($)",
          unit: "currency",
          color: "#EA580C",
          data: modeBreakdown.items.map((it) => ({
            label: it.label,
            value: Number(it.totalFormatted.replace(/[^0-9.-]/g, "")) || 0,
          })),
        });
      }
    } else if (type === "receipt_register") {
      charts.push(
        {
          title: "Issued Receipts by Campaign ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(
            rows,
            "campaign",
            "amount",
            (r) =>
              r.status === "issued" &&
              !String(r.cancellation_reason ?? "").startsWith("Donation reversed")
          ),
        },
        {
          title: "Receipts by Status (Count)",
          unit: "count",
          color: "#EA580C",
          data: buildCountChart(rows, (r) =>
            String(r.status || "unknown").toUpperCase()
          ),
        }
      );
    } else if (type === "expense_register") {
      charts.push(
        {
          title: "Expenses by Category ($)",
          unit: "currency",
          color: "#8B0000",
          data: buildMoneyChart(rows, "category", "amount"),
        },
        {
          title: "Expenses by Campaign / Fund ($)",
          unit: "currency",
          color: "#EA580C",
          data: buildMoneyChart(rows, "campaign", "amount"),
        }
      );
    } else if (type === "financial_summary") {
      charts.push({
        title: "Status Breakdown ($)",
        unit: "currency",
        color: "#059669",
        data: rows
          .filter((r) => String(r.total ?? "").startsWith("$"))
          .map((r) => ({
            label: String(r.category).replace(/ \(.*\)$/, ""),
            value: Number(String(r.total).replace(/[^0-9.-]/g, "")) || 0,
          })),
      });
    } else if (type === "donor_register") {
      charts.push({
        title: "New Donors Added (by Month/Year)",
        unit: "count",
        color: "#EA580C",
        data: buildCountChart(rows, (r) => {
          const raw = String(r.created_mt ?? "");
          // formatDateTimeMountain produces "Dec 19, 2026, ..."
          const parts = raw.split(",");
          if (parts.length >= 2) {
            const month = (parts[0] ?? "").trim().split(" ")[0] ?? "";
            const year = (parts[1] ?? "").trim();
            if (month && year) return `${month} ${year}`;
          }
          return "Unknown";
        }),
      });
    } else if (type === "audit_trail") {
      charts.push({
        title: "Audit Events by Record Type (Count)",
        unit: "count",
        color: "#475569",
        data: buildCountChart(rows, (r) => String(r.entity || "other")),
      });
    }

    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return NextResponse.json({
      title,
      columns,
      rows: rows.slice(start, start + pageSize),
      totalsRow,
      summary,
      breakdowns,
      charts,
      ...(searchParams.get("includeCampaigns") === "true"
        ? { campaigns: campaignsRes.error ? [] : campaignsRes.data ?? [] }
        : {}),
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
      filters: {
        startDate,
        endDate,
        paymentStatus,
        paymentMethod,
        campaignId,
        minAmount,
        maxAmount,
        groupBy,
      },
      rowCount: rows.length,
    },
  });

  const subtitle = `Generated ${formatDateTimeMountain(new Date())} MT | Rows: ${rows.length}`;
  const fileBase = `shssa-${type}-${new Date().toISOString().slice(0, 10)}`;

  if (format === "xlsx") {
    const buf = await toXlsxBuffer(type, title, columns, rows, totalsRow);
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
    const buf = await toPdfBuffer(title, subtitle, columns, rows, totalsRow);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileBase}.pdf"`,
      },
    });
  }

  const buf = toCsvBuffer(columns, rows, totalsRow);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileBase}.csv"`,
    },
  });
}
