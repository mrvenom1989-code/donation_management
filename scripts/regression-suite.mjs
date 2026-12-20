/**
 * Full-Stack Regression Test Bed for SHSSA Donation Management Platform.
 *
 * Usage:
 *   npm run test:regression           # Starts temp server on :3007, runs API + UI E2E checks
 *   npm run test:regression:api       # Runs API, RBAC, IDOR & Reports checks only
 *   REGRESSION_BASE_URL=https://www.sanatanlethbridge.com npm run test:regression:api
 */

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));
const API_ONLY = args.has("--api-only");
const BASE_ARG = process.argv.find((a) => a.startsWith("--base-url="));
const EXPLICIT_BASE =
  BASE_ARG?.split("=")[1] || process.env.REGRESSION_BASE_URL || "";

const PORT = Number(process.env.REGRESSION_PORT || 3007);
const BASE_URL = EXPLICIT_BASE || `http://127.0.0.1:${PORT}`;
const CDP_PORT = Number(process.env.REGRESSION_CDP_PORT || 9231);

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const envText = fs.readFileSync(envPath, "utf8");
  for (const line of envText.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[1] && !process.env[m[1]]) {
      let val = m[2] ?? "";
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[m[1]] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

const adminSb = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

const results = [];
function record(category, name, passed, detail = "") {
  results.push({ category, name, passed, detail });
  console.log(
    `[${passed ? "PASS" : "FAIL"}] [${category}] ${name}${detail ? ` — ${detail}` : ""}`
  );
}

function hashDonorPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function makeSupabaseCookieHeader(session) {
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  const cookieName = `sb-${ref}-auth-token`;
  const val =
    "base64-" +
    Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const maxChunk = 3180;
  if (val.length <= maxChunk) {
    return `${cookieName}=${encodeURIComponent(val)}`;
  }
  const chunks = [];
  for (let i = 0; i < val.length; i += maxChunk) {
    chunks.push(
      `${cookieName}.${chunks.length}=${encodeURIComponent(val.slice(i, i + maxChunk))}`
    );
  }
  return chunks.join("; ");
}

async function api(route, { method = "GET", cookie = "", body = null } = {}) {
  const headers = {};
  if (cookie) headers["Cookie"] = cookie;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE_URL}${route}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const contentType = res.headers.get("content-type") || "";
  let json = null;
  let buf = null;
  let text = "";
  if (contentType.includes("application/json")) {
    json = await res.json().catch(() => null);
  } else if (
    contentType.includes("application/pdf") ||
    contentType.includes("spreadsheetml")
  ) {
    buf = Buffer.from(await res.arrayBuffer());
  } else {
    text = await res.text().catch(() => "");
  }
  return { status: res.status, headers: res.headers, json, buf, text, contentType };
}

async function waitForServer(url) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/f", "/t"], {
      stdio: "ignore",
    });
  } else {
    child.kill("SIGKILL");
  }
}

async function ensureStaffAccount(email, fullName, role, password) {
  const { data: existingProf } = await adminSb
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  let userId = existingProf?.id;
  if (!userId) {
    const { data: created, error } = await adminSb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error && !error.message.includes("already")) throw error;
    if (created?.user?.id) {
      userId = created.user.id;
    } else {
      const { data: list } = await adminSb.auth.admin.listUsers();
      userId = list.users.find(
        (u) => u.email?.toLowerCase() === email.toLowerCase()
      )?.id;
    }
  } else {
    await adminSb.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
    });
  }

  await adminSb.from("profiles").upsert(
    {
      id: userId,
      email: email.toLowerCase(),
      full_name: fullName,
      role,
      is_active: true,
      is_deleted: false,
    },
    { onConflict: "id" }
  );

  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data: signInData, error: signInErr } =
    await client.auth.signInWithPassword({ email, password });
  if (signInErr || !signInData.session) {
    throw new Error(`Staff sign-in failed for ${email}: ${signInErr?.message}`);
  }
  return {
    userId,
    email,
    role,
    cookie: makeSupabaseCookieHeader(signInData.session),
  };
}

async function ensureDonorAccount(email, fullName, mobile, address, password) {
  const { data: existing } = await adminSb
    .from("donors")
    .select("id")
    .ilike("email", email)
    .eq("is_deleted", false)
    .maybeSingle();

  let donorId = existing?.id;
  const pwdHash = hashDonorPassword(password);
  if (!donorId) {
    const { data: created, error } = await adminSb
      .from("donors")
      .insert({
        donor_code: "",
        full_name: fullName,
        mobile_number: mobile,
        email: email.toLowerCase(),
        postal_address: address,
        is_email_verified: true,
        password_hash: pwdHash,
      })
      .select("id")
      .single();
    if (error) throw error;
    donorId = created.id;
  } else {
    await adminSb
      .from("donors")
      .update({ password_hash: pwdHash, is_email_verified: true })
      .eq("id", donorId);
  }

  const loginRes = await api("/api/donor/auth/login", {
    method: "POST",
    body: { email, password },
  });
  if (loginRes.status !== 200) {
    throw new Error(`Donor login failed for ${email}: ${loginRes.status}`);
  }
  const setCookie = loginRes.headers.get("set-cookie") || "";
  return { donorId, email, cookie: setCookie.split(";")[0] };
}

async function runBackendRegression() {
  console.log(`\n--- Phase 1: Backend, Security, RBAC & Reports Regression (${BASE_URL}) ---`);
  const QA_PWD = process.env.REGRESSION_TEST_PASSWORD || "QaTestPass!2026";
  const superAdmin = await ensureStaffAccount(
    "qa.superadmin@sanatanlethbridge.test",
    "QA Super Admin",
    "super_admin",
    QA_PWD
  );
  const admin = await ensureStaffAccount(
    "qa.admin@sanatanlethbridge.test",
    "QA Administrator",
    "administrator",
    QA_PWD
  );
  const manager = await ensureStaffAccount(
    "qa.manager@sanatanlethbridge.test",
    "QA Donation Manager",
    "donation_manager",
    QA_PWD
  );
  const auditor = await ensureStaffAccount(
    "qa.auditor@sanatanlethbridge.test",
    "QA Auditor",
    "auditor",
    QA_PWD
  );
  const campaignManager = await ensureStaffAccount(
    "qa.campaignmanager@sanatanlethbridge.test",
    "QA Campaign Manager",
    "campaign_manager",
    QA_PWD
  );
  const donor1 = await ensureDonorAccount(
    "qa.donor1@sanatanlethbridge.test",
    "QA Donor One",
    "4035550101",
    "101 Temple Way, Lethbridge, AB",
    QA_PWD
  );
  const donor2 = await ensureDonorAccount(
    "qa.donor2@sanatanlethbridge.test",
    "QA Donor Two",
    "4035550102",
    "102 Temple Way, Lethbridge, AB",
    QA_PWD
  );
  record("Setup", "Provisioned QA accounts across all 5 roles", true);

  for (const [method, route] of [
    ["GET", "/api/admin/donations"],
    ["GET", "/api/admin/donors"],
    ["GET", "/api/admin/campaigns"],
    ["GET", "/api/admin/expenses"],
    ["GET", "/api/admin/users"],
    ["GET", "/api/admin/reports/export?type=donation_register&format=json"],
    ["GET", "/api/admin/dashboard"],
    ["GET", "/api/admin/notifications"],
    ["GET", "/api/donor/me"],
    ["POST", "/api/donor/requests"],
  ]) {
    const r = await api(route, { method });
    record(
      "Security-Unauth",
      `${method} ${route} denies unauthenticated access`,
      r.status === 401,
      `status=${r.status}`
    );
  }

  const { data: driveRec } = await adminSb
    .from("receipts")
    .select("pdf_storage_path")
    .like("pdf_storage_path", "gdrive:%")
    .limit(1)
    .maybeSingle();
  if (driveRec?.pdf_storage_path) {
    const fileId = driveRec.pdf_storage_path.replace("gdrive:", "");
    const r = await api(`/api/public/drive-image/${fileId}`);
    record(
      "Security-IDOR",
      "Public drive-image proxy rejects private receipt PDFs",
      r.status === 403 || r.status === 404,
      `status=${r.status}`
    );
  }

  for (const pubRoute of ["/", "/events", "/privacy", "/login", "/register"]) {
    const r = await api(pubRoute);
    record("Public-SSR", `GET ${pubRoute} returns 200`, r.status === 200, `status=${r.status}`);
  }
  const anonAdmin = await api("/admin");
  record("SSR-Security", "Anonymous /admin redirects to /login", anonAdmin.status === 307);
  const anonDonor = await api("/donor");
  record("SSR-Security", "Anonymous /donor redirects to /login", anonDonor.status === 307);
  const donorToAdmin = await api("/admin", { cookie: donor1.cookie });
  record("SSR-Security", "Donor /admin redirects away", donorToAdmin.status === 307);
  const donorPortal = await api("/donor", { cookie: donor1.cookie });
  record("SSR-Donor", "Donor /donor renders 200", donorPortal.status === 200);
  const adminPortal = await api("/admin", { cookie: admin.cookie });
  record("SSR-Admin", "Admin /admin renders 200", adminPortal.status === 200);

  // Campaign RBAC & creation
  const campSlug = `reg-camp-${Date.now()}`;
  const mgrCamp = await api("/api/admin/campaigns", {
    method: "POST",
    cookie: manager.cookie,
    body: { name: "Blocked", slug: `${campSlug}-blk`, target_amount: "100.00", status: "active" },
  });
  record("RBAC-Manager", "Donation Manager cannot create campaign", mgrCamp.status === 403);

  const adminCamp = await api("/api/admin/campaigns", {
    method: "POST",
    cookie: admin.cookie,
    body: { name: "Regression Campaign", slug: campSlug, target_amount: "5000.00", status: "active" },
  });
  record("Admin-Campaign", "Admin creates active campaign", adminCamp.status === 201);
  const campId = adminCamp.json?.campaign?.id;

  // User Management checks
  const mgrUsers = await api("/api/admin/users", { cookie: manager.cookie });
  record("RBAC-Manager", "Donation Manager blocked from /api/admin/users", mgrUsers.status === 403);
  const audUsers = await api("/api/admin/users", { cookie: auditor.cookie });
  record("RBAC-Auditor", "Auditor blocked from /api/admin/users", audUsers.status === 403);

  const adminUsers = await api("/api/admin/users", { cookie: admin.cookie });
  const adminRoles = (adminUsers.json?.users ?? []).map((u) => u.role);
  record(
    "Security-Users",
    "Admin user list hides Super Admin and Donors",
    adminUsers.status === 200 &&
      !adminRoles.includes("super_admin") &&
      !adminRoles.includes("donor")
  );
  const modSuper = await api(`/api/admin/users/${superAdmin.userId}`, {
    method: "PATCH",
    cookie: admin.cookie,
    body: { is_active: false },
  });
  record("Security-Users", "Admin cannot deactivate Super Admin", modSuper.status === 403);

  const superUsers = await api("/api/admin/users", { cookie: superAdmin.cookie });
  const superRoles = (superUsers.json?.users ?? []).map((u) => u.role);
  record(
    "Security-Users",
    "Super Admin user list sees staff and hides Donors",
    superUsers.status === 200 &&
      superRoles.includes("super_admin") &&
      !superRoles.includes("donor")
  );

  // Donor checks & IDOR
  const dupWarn = await api("/api/admin/donors", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      full_name: "Dup Donor",
      mobile_number: "4035550101",
      email: "qa.donor1@sanatanlethbridge.test",
      postal_address: "101 Temple Way, Lethbridge, AB",
      confirm_duplicate: false,
    },
  });
  record("Donor-Mgmt", "Duplicate donor triggers 409 warning", dupWarn.status === 409);

  const mgrDelDonor = await api(`/api/admin/donors/${donor2.donorId}`, {
    method: "PATCH",
    cookie: manager.cookie,
    body: { soft_delete: true, reason: "Test" },
  });
  record("RBAC-Manager", "Donation Manager cannot soft-delete donor", mgrDelDonor.status === 403);

  const d1Me = await api("/api/donor/me", { cookie: donor1.cookie });
  record(
    "Donor-Portal",
    "/api/donor/me strips password/otp hashes",
    d1Me.status === 200 &&
      !("password_hash" in (d1Me.json?.donor ?? {})) &&
      !("otp_code_hash" in (d1Me.json?.donor ?? {}))
  );
  const d1AdminApi = await api("/api/admin/donations", { cookie: donor1.cookie });
  record("Security-Donor", "Donor cookie blocked from /api/admin/donations", d1AdminApi.status === 401);

  // Donation & Financial Integrity
  const badAdv = await api("/api/admin/donations", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      donor_id: donor1.donorId,
      campaign_id: campId,
      amount: "50.00",
      advantage_amount: "60.00",
      donation_date: "2026-12-12",
      payment_method: "cash",
      is_anonymous: false,
    },
  });
  record("Validation", "Advantage > Amount rejected with 400", badAdv.status === 400);

  const cashDn = await api("/api/admin/donations", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      donor_id: donor1.donorId,
      campaign_id: campId,
      amount: "120.00",
      advantage_amount: "20.00",
      donation_date: "2026-12-12",
      payment_method: "cash",
      is_anonymous: false,
    },
  });
  record(
    "Donation-Flow",
    "Cash donation auto-verified",
    cashDn.status === 201 && cashDn.json?.donation?.payment_status === "verified"
  );
  const cashDnId = cashDn.json?.donation?.id;

  const pendingDn = await api("/api/admin/donations", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      donor_id: donor1.donorId,
      campaign_id: campId,
      amount: "180.00",
      advantage_amount: "0.00",
      donation_date: "2026-12-12",
      payment_method: "bank_transfer",
      is_anonymous: true,
    },
  });
  const pendingDnId = pendingDn.json?.donation?.id;
  const fwdVerify = await api(`/api/admin/donations/${pendingDnId}`, {
    method: "PATCH",
    cookie: manager.cookie,
    body: { payment_status: "verified" },
  });
  record("Donation-Flow", "Forward pending -> verified succeeds without override", fwdVerify.status === 200);

  const bwdPending = await api(`/api/admin/donations/${pendingDnId}`, {
    method: "PATCH",
    cookie: admin.cookie,
    body: { payment_status: "pending" },
  });
  record("Donation-Flow", "Backward verified -> pending without override rejected", bwdPending.status === 400);

  const mgrEditAdv = await api(`/api/admin/donations/${cashDnId}`, {
    method: "PATCH",
    cookie: manager.cookie,
    body: { advantage_amount: "80.00" },
  });
  record("Security-Financial", "Manager blocked from editing advantage_amount on verified donation", mgrEditAdv.status === 403);

  const mgrReverse = await api(`/api/admin/donations/${cashDnId}`, {
    method: "PATCH",
    cookie: manager.cookie,
    body: { payment_status: "reversed", reason: "Unauthorized reversal attempt" },
  });
  record("RBAC-Manager", "Manager blocked from reversing verified donation (403)", mgrReverse.status === 403);

  const smallDn = await api("/api/admin/donations", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      donor_id: donor1.donorId,
      campaign_id: null,
      amount: "50.00",
      advantage_amount: "0.00",
      donation_date: "2026-12-12",
      payment_method: "cash",
      payment_status: "verified",
    },
  });
  if (smallDn.json?.donation?.id) {
    const smallRec = await api("/api/admin/receipts", {
      method: "POST",
      cookie: manager.cookie,
      body: { donation_id: smallDn.json.donation.id },
    });
    record("Receipt-Rule", "Rejects receipt issuance for $50.00 (< $51.00)", smallRec.status === 400);
  }

  const mgrAudit = await api(`/api/admin/donations/${cashDnId}/audit`, { cookie: manager.cookie });
  record("RBAC-Manager", "Manager blocked from donation /audit", mgrAudit.status === 403);
  const audAudit = await api(`/api/admin/donations/${cashDnId}/audit`, { cookie: auditor.cookie });
  record("RBAC-Auditor", "Auditor reads donation /audit", audAudit.status === 200);

  // Receipts, PDF, IDOR, Cancel Request -> Approve, Email block
  const issueRec = await api("/api/admin/receipts", {
    method: "POST",
    cookie: manager.cookie,
    body: { donation_id: cashDnId },
  });
  const receiptId = issueRec.json?.receipt?.id;
  record("Receipt-Flow", "Issue receipt 1001+", issueRec.status === 201 && issueRec.json?.receipt?.receipt_number >= 1001);

  const pdf = await api(`/api/admin/receipts/${receiptId}/pdf`, { cookie: auditor.cookie });
  record("Receipt-PDF", "Receipt PDF valid %PDF-", pdf.status === 200 && pdf.buf?.toString("ascii", 0, 5) === "%PDF-");

  const d1Pdf = await api(`/api/donor/receipts/${receiptId}/pdf`, { cookie: donor1.cookie });
  record("Donor-Portal", "Owning donor downloads own receipt PDF", d1Pdf.status === 200);
  const d2Pdf = await api(`/api/donor/receipts/${receiptId}/pdf`, { cookie: donor2.cookie });
  record("Security-IDOR", "Other donor blocked from downloading receipt (403)", d2Pdf.status === 403);

  const mgrCancel = await api(`/api/admin/receipts/${receiptId}/cancel`, {
    method: "POST",
    cookie: manager.cookie,
    body: { cancellation_reason: "Regression cancel", also_reverse_donation: true, reversal_reason: "Regression reversal" },
  });
  const cancelReqId = mgrCancel.json?.cancellationRequest?.id;
  record("Receipt-Cancel", "Manager submits cancellation request", mgrCancel.status === 201 && mgrCancel.json?.mode === "request_submitted");

  const mgrApprove = await api(`/api/admin/receipt-cancellations/${cancelReqId}`, {
    method: "PATCH",
    cookie: manager.cookie,
    body: { decision: "approved" },
  });
  record("RBAC-Manager", "Manager cannot approve cancellation", mgrApprove.status === 403);

  const admApprove = await api(`/api/admin/receipt-cancellations/${cancelReqId}`, {
    method: "PATCH",
    cookie: admin.cookie,
    body: { decision: "approved", confirm_donation_reversal: true, reversal_reason: "Approved" },
  });
  record("Receipt-Cancel", "Admin approves cancellation & reverses donation", admApprove.status === 200);

  const emailCancelled = await api(`/api/admin/receipts/${receiptId}/email`, {
    method: "POST",
    cookie: manager.cookie,
    body: { is_duplicate: false },
  });
  record("Receipt-Email", "Cancelled receipt cannot be emailed", emailCancelled.status === 400);

  const cancelledAdminPdf = await api(`/api/admin/receipts/${receiptId}/pdf`, { cookie: admin.cookie });
  record("Receipt-PDF", "Cancelled receipt PDF blocked for admin (409)", cancelledAdminPdf.status === 409);

  const cancelledDonorPdf = await api(`/api/donor/receipts/${receiptId}/pdf`, { cookie: donor1.cookie });
  record("Receipt-PDF", "Cancelled receipt PDF blocked for donor (409)", cancelledDonorPdf.status === 409);

  // DEF-NB-002: Direct donation reversal by Admin must auto-cancel issued receipt + write audit trail
  const revCashDn = await api("/api/admin/donations", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      donor_id: donor1.donorId,
      campaign_id: null,
      amount: "65.00",
      advantage_amount: "0.00",
      donation_date: new Date().toISOString().slice(0, 10),
      payment_method: "cash",
      is_anonymous: false,
    },
  });
  const revDnId = revCashDn.json?.donation?.id;
  const revRec = revDnId
    ? await api("/api/admin/receipts", {
        method: "POST",
        cookie: manager.cookie,
        body: { donation_id: revDnId },
      })
    : { status: 0, json: null };
  const revRecId = revRec.json?.receipt?.id;
  const revRes = revDnId
    ? await api(`/api/admin/donations/${revDnId}`, {
        method: "PATCH",
        cookie: admin.cookie,
        body: { payment_status: "reversed", reason: "QA DEF-NB-002 cheque bounced" },
      })
    : { status: 0, json: null };
  const revAudit = revDnId
    ? await api(`/api/admin/donations/${revDnId}/audit`, { cookie: auditor.cookie })
    : { json: null };
  const hasAutoCancelAudit = (revAudit.json?.logs ?? []).some(
    (l) => l.action === "receipt.cancelled_on_donation_reversal"
  );
  const revPdfBlocked = revRecId
    ? (await api(`/api/admin/receipts/${revRecId}/pdf`, { cookie: admin.cookie })).status === 409
    : false;
  const revDonorPdfBlocked = revRecId
    ? (await api(`/api/donor/receipts/${revRecId}/pdf`, { cookie: donor1.cookie })).status === 409
    : false;
  record(
    "Receipt-AutoCancel",
    "Direct reversal auto-cancels issued receipt with audit log and blocks admin/donor PDF (409)",
    Boolean(revDnId) &&
      Boolean(revRecId) &&
      revRes.status === 200 &&
      (revRes.json?.cancelled_receipt_numbers?.length ?? 0) === 1 &&
      hasAutoCancelAudit &&
      revPdfBlocked &&
      revDonorPdfBlocked,
    `dn=${revCashDn.status}, rec=${revRec.status}, rev=${revRes.status}, audit=${hasAutoCancelAudit}, pdfAdminBlocked=${revPdfBlocked}, pdfDonorBlocked=${revDonorPdfBlocked}`
  );

  // Expenses & Auditor notification guard
  const mgrExp = await api("/api/admin/expenses", {
    method: "POST",
    cookie: manager.cookie,
    body: {
      expense_date: "2026-12-12",
      amount: "30.00",
      category: "Utilities",
      purpose: "Regression Expense",
      payment_method: "bank_transfer",
      campaign_id: null,
    },
  });
  const expId = mgrExp.json?.expense?.id;
  record("Expenses", "Manager creates expense", mgrExp.status === 201);

  const mgrDelExp = await api(`/api/admin/expenses/${expId}`, {
    method: "PATCH",
    cookie: manager.cookie,
    body: { action: "soft_delete", reason: "Try" },
  });
  record("RBAC-Manager", "Manager blocked from soft-deleting expense", mgrDelExp.status === 403);

  const mgrExpAudit = await api(`/api/admin/expenses/${expId}/audit`, { cookie: manager.cookie });
  record("RBAC-Manager", "Manager blocked from expense /audit", mgrExpAudit.status === 403);

  const audNotif = await api("/api/admin/notifications", {
    method: "PATCH",
    cookie: auditor.cookie,
    body: { mark_all: true },
  });
  record("RBAC-Auditor", "Auditor blocked from mutating notifications", audNotif.status === 403);

  // Batch 1-2 Defect Regression Checks
  const wsStaff = await api("/api/admin/users", {
    method: "POST",
    cookie: superAdmin.cookie,
    body: {
      full_name: "Whitespace Test",
      email: "qa.ws@sanatanlethbridge.test",
      password: "        ",
      role: "auditor",
    },
  });
  record("Security-Validation", "Staff creation rejects whitespace-only password", wsStaff.status === 400);

  const wsDonor = await api("/api/donor/auth/verify-otp", {
    method: "POST",
    body: {
      email: donor1.email,
      otp: "123456",
      password: "        ",
    },
  });
  record("Security-Validation", "Donor OTP verify rejects whitespace-only password", wsDonor.status === 400);

  const underscoreSearch = await api("/api/admin/donors?q=qa_nomatch_underscore", {
    cookie: admin.cookie,
  });
  record(
    "Donors-Search",
    "Underscore search escapes SQL LIKE wildcard",
    underscoreSearch.status === 200 && (underscoreSearch.json?.donors?.length ?? 0) === 0
  );

  const regSlug = `qa-camp-${Date.now()}`;
  const campCreate = await api("/api/admin/campaigns", {
    method: "POST",
    cookie: admin.cookie,
    body: {
      name: "QA Regression Campaign",
      slug: regSlug,
      target_amount: 1000,
      start_date: "2026-01-01",
      end_date: "2026-12-31",
      status: "active",
    },
  });
  const regCampId = campCreate.json?.campaign?.id;
  record("Campaigns-CRUD", "Creates campaign with numeric target_amount", campCreate.status === 201);

  if (regCampId) {
    const campEditNum = await api(`/api/admin/campaigns/${regCampId}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { target_amount: 2500 },
    });
    record("Campaigns-CRUD", "Updates campaign with numeric target_amount", campEditNum.status === 200);

    const campBadDates = await api(`/api/admin/campaigns/${regCampId}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { start_date: "2026-12-31", end_date: "2026-01-01" },
    });
    record("Campaigns-Validation", "Rejects campaign end_date < start_date", campBadDates.status === 400);

    const campArchive = await api(`/api/admin/campaigns/${regCampId}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { soft_delete: true, deletion_reason: "QA cleanup" },
    });
    const campRestore = await api(`/api/admin/campaigns/${regCampId}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { restore: true },
    });
    record(
      "Campaigns-Restore",
      "Archives and restores campaign cleanly",
      campArchive.status === 200 && campRestore.status === 200
    );

    // Leave archived after test
    await api(`/api/admin/campaigns/${regCampId}`, {
      method: "PATCH",
      cookie: admin.cookie,
      body: { soft_delete: true, deletion_reason: "QA test archive" },
    });
  }

  const pagedAudit = await api(
    "/api/admin/reports/export?type=audit_trail&format=json&preview=true&page=1&pageSize=10",
    { cookie: auditor.cookie }
  );
  record(
    "Reports-Pagination",
    "Audit trail preview returns pagination metadata",
    pagedAudit.status === 200 &&
      typeof pagedAudit.json?.totalPages === "number" &&
      (pagedAudit.json?.rows?.length ?? 0) <= 10
  );

  // Today's Reporting & Duplicate Donor Checks
  const badAmtRange = await api(
    "/api/admin/reports/export?type=donation_register&format=json&preview=true&minAmount=500&maxAmount=100",
    { cookie: auditor.cookie }
  );
  record("Reports-Validation", "Rejects minAmount > maxAmount with 400", badAmtRange.status === 400);

  const groupedCamp = await api(
    "/api/admin/reports/export?type=campaign_report&format=json&preview=true&groupBy=payment_method",
    { cookie: auditor.cookie }
  );
  record(
    "Reports-Grouped",
    "Campaign report supports groupBy, breakdowns, charts, and totalsRow",
    groupedCamp.status === 200 &&
      Boolean(groupedCamp.json?.totalsRow) &&
      Array.isArray(groupedCamp.json?.breakdowns) &&
      Array.isArray(groupedCamp.json?.charts) &&
      groupedCamp.json.charts.length > 0
  );

  const donorDateFilter = await api(
    "/api/admin/reports/export?type=donor_register&format=json&preview=true&startDate=2099-01-01&endDate=2099-12-31",
    { cookie: auditor.cookie }
  );
  record(
    "Reports-Donors",
    "Donor register filters by created_at date range",
    donorDateFilter.status === 200 && donorDateFilter.json?.totalRows === 0
  );

  const dupByName = await api("/api/admin/donors", {
    method: "POST",
    cookie: admin.cookie,
    body: {
      first_name: "QA",
      last_name: "Donor One",
      email: "different.email@sanatanlethbridge.test",
      mobile_number: "4035559999",
      address_line1: "999 Other St",
      city: "Lethbridge",
      province: "Alberta",
      postal_code: "T1K 0A0",
      confirm_duplicate: false,
    },
  });
  record("Donors-Duplicate", "Duplicate donor check matches First + Last Name (409)", dupByName.status === 409);

  const audCreateDonor = await api("/api/admin/donors", {
    method: "POST",
    cookie: auditor.cookie,
    body: {
      first_name: "Blocked",
      last_name: "Auditor",
      email: "blocked.aud@sanatanlethbridge.test",
      mobile_number: "4035558888",
      address_line1: "1 Blocked St",
      city: "Lethbridge",
      province: "Alberta",
      postal_code: "T1K 1A1",
    },
  });
  record("RBAC-Auditor", "Auditor blocked from creating donor (403)", audCreateDonor.status === 403);

  const audCreateCamp = await api("/api/admin/campaigns", {
    method: "POST",
    cookie: auditor.cookie,
    body: {
      name: "Blocked Campaign",
      slug: `blocked-${Date.now()}`,
      target_amount: 1000,
      status: "active",
    },
  });
  record("RBAC-Auditor", "Auditor blocked from creating campaign (403)", audCreateCamp.status === 403);

  // Campaign Manager persona regression checks (requires 0014 & 0015 applied in Supabase)
  const cmDonations = await api("/api/admin/donations", { cookie: campaignManager.cookie });
  record("RBAC-CampaignMgr", "Campaign Manager can read donations (200)", cmDonations.status === 200);
  const cmCreateDonor = await api("/api/admin/donors", {
    method: "POST",
    cookie: campaignManager.cookie,
    body: {
      first_name: "Blocked",
      last_name: "CM",
      email: "blocked.cm@sanatanlethbridge.test",
      mobile_number: "4035557777",
      address_line1: "1 Blocked Way",
      city: "Lethbridge",
      province: "Alberta",
      postal_code: "T1K 1A1",
    },
  });
  record("RBAC-CampaignMgr", "Campaign Manager blocked from creating donor (403)", cmCreateDonor.status === 403);
  const cmUsers = await api("/api/admin/users", { cookie: campaignManager.cookie });
  record("RBAC-CampaignMgr", "Campaign Manager blocked from /api/admin/users (403)", cmUsers.status === 403);
  const cmReports = await api("/api/admin/reports/export?type=donation_register&format=json&preview=true", {
    cookie: campaignManager.cookie,
  });
  record("RBAC-CampaignMgr", "Campaign Manager blocked from /api/admin/reports/export (403)", cmReports.status === 403);
  const cmAudit = await api(`/api/admin/donations/${cashDnId}/audit`, { cookie: campaignManager.cookie });
  record("RBAC-CampaignMgr", "Campaign Manager blocked from donation /audit (403)", cmAudit.status === 403);
  const cmPdf = await api(`/api/admin/receipts/${receiptId}/pdf`, { cookie: campaignManager.cookie });
  record("RBAC-CampaignMgr", "Campaign Manager blocked from receipt PDF download (403)", cmPdf.status === 403);
  const cmSigWrite = await fetch(`${BASE_URL}/api/admin/receipt-settings`, {
    method: "POST",
    headers: { Cookie: campaignManager.cookie },
    body: new FormData(),
  });
  record("RBAC-CampaignMgr", "Campaign Manager blocked from POST /api/admin/receipt-settings (403)", cmSigWrite.status === 403);
  const cmCamp = await api("/api/admin/campaigns", {
    method: "POST",
    cookie: campaignManager.cookie,
    body: {
      name: "QA CM Managed Campaign",
      slug: `qa-cm-${Date.now()}`,
      target_amount: 500,
      status: "draft",
    },
  });
  record("RBAC-CampaignMgr", "Campaign Manager can create campaign (201)", cmCamp.status === 201);
  if (cmCamp.json?.campaign?.id) {
    await api(`/api/admin/campaigns/${cmCamp.json.campaign.id}`, {
      method: "PATCH",
      cookie: campaignManager.cookie,
      body: { soft_delete: true, deletion_reason: "QA cleanup" },
    });
  }

  // All 8 Reports + Reconciliation
  const reportTypes = [
    "donation_register",
    "donor_register",
    "receipt_register",
    "campaign_report",
    "expense_register",
    "financial_summary",
    "pending_donations",
    "audit_trail",
  ];
  for (const rt of reportTypes) {
    const [j, c, x, p] = await Promise.all([
      api(`/api/admin/reports/export?type=${rt}&format=json&preview=true`, { cookie: auditor.cookie }),
      api(`/api/admin/reports/export?type=${rt}&format=csv`, { cookie: auditor.cookie }),
      api(`/api/admin/reports/export?type=${rt}&format=xlsx`, { cookie: auditor.cookie }),
      api(`/api/admin/reports/export?type=${rt}&format=pdf`, { cookie: auditor.cookie }),
    ]);
    record(
      "Reports",
      `Report "${rt}" generates JSON/CSV/XLSX/PDF`,
      j.status === 200 &&
        c.status === 200 &&
        x.status === 200 &&
        (x.buf?.length ?? 0) > 500 &&
        p.status === 200 &&
        p.buf?.toString("ascii", 0, 5) === "%PDF-"
    );
    if (rt === "donor_register") {
      record(
        "Reports-Data",
        "donor_register excludes soft-deleted Super Admin",
        !(j.json?.rows ?? []).some((r) => r.donor_code === "DNR-00001")
      );
    }
    if (rt === "receipt_register") {
      record(
        "Reports-Data",
        "receipt_register omits # prefix",
        !(j.json?.rows ?? []).some((r) => String(r.receipt_number).startsWith("#"))
      );
    }
    if (rt === "audit_trail") {
      record(
        "Reports-Data",
        "audit_trail formats expense actions cleanly",
        !(j.json?.rows ?? []).some((r) => String(r.action_label).startsWith("expense."))
      );
    }
  }

  const campSumRep = await api(
    "/api/admin/reports/export?type=campaign_report&format=json&preview=true",
    { cookie: auditor.cookie }
  );
  const finSumRep = await api(
    "/api/admin/reports/export?type=financial_summary&format=json&preview=true",
    { cookie: auditor.cookie }
  );
  const campCents = (campSumRep.json?.rows ?? []).reduce(
    (acc, r) => acc + Math.round(Number(r.verified_amount) * 100),
    0
  );
  const finVerified = (finSumRep.json?.rows ?? []).find((r) =>
    String(r.category).includes("Verified")
  );
  const finCents = Math.round(
    Number(String(finVerified?.total || "0").replace(/[$,]/g, "")) * 100
  );
  record(
    "Reports-Reconcile",
    "Campaign Collection Report reconciles 100% with Financial Summary",
    campCents === finCents,
    `campaign=$${(campCents / 100).toFixed(2)}, summary=$${(finCents / 100).toFixed(2)}`
  );

  // Cleanup temp regression expense & campaign
  await api(`/api/admin/expenses/${expId}`, {
    method: "PATCH",
    cookie: admin.cookie,
    body: { action: "soft_delete", reason: "Regression cleanup" },
  });
  await api(`/api/admin/campaigns/${campId}`, {
    method: "PATCH",
    cookie: admin.cookie,
    body: { status: "closed", soft_delete: true, deletion_reason: "Regression cleanup" },
  });
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageExceptions = [];
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.pageExceptions.push(msg.params?.exceptionDetails?.text || "Runtime exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        if (!text.includes("403") && !text.includes("401")) {
          this.consoleErrors.push(text);
        }
      }
    });
    await this.send("Page.enable");
    await this.send("Runtime.enable");
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || "Eval error");
    return res.result?.value;
  }
  async goto(urlPath) {
    await this.send("Page.navigate", { url: `${BASE_URL}${urlPath}` });
    const start = Date.now();
    while (Date.now() - start < 15000) {
      const state = await this.eval("document.readyState").catch(() => "");
      if (state === "complete") {
        await new Promise((r) => setTimeout(r, 700));
        return;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  async waitFor(fnExpr, timeoutMs = 12000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.eval(`Boolean(${fnExpr})`).catch(() => false);
      if (ok) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  }
  async setInput(selector, value) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`Missing input: ${selector}`);
  }
  async clickByText(selector, text) {
    return this.eval(`(() => {
      const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const m = els.find((el) => (el.textContent || '').trim().includes(${JSON.stringify(text)}) && !el.disabled);
      if (!m) return false;
      m.click();
      return true;
    })()`);
  }
  async signOut() {
    await this.clickByText("button", "Sign Out");
    await this.waitFor("window.location.pathname === '/login' || window.location.pathname === '/'");
    await new Promise((r) => setTimeout(r, 400));
  }
  async signIn(modeLabel, email, password, expectedPrefix) {
    await this.goto("/login");
    await this.clickByText("button", modeLabel);
    await new Promise((r) => setTimeout(r, 200));
    await this.setInput("#login-email", email);
    await this.setInput("#login-password", password);
    await this.eval("document.querySelector('form button[type=\"submit\"]').click()");
    const ok = await this.waitFor(
      `window.location.pathname.startsWith(${JSON.stringify(expectedPrefix)})`,
      15000
    );
    await new Promise((r) => setTimeout(r, 800));
    return ok;
  }
  close() {
    this.ws.close();
  }
}

async function runFrontendRegression() {
  const chromePath = findChromeExecutable();
  if (!chromePath) {
    console.log("\n--- Phase 2: Headless Browser E2E skipped (Chrome executable not found) ---");
    return;
  }
  console.log(`\n--- Phase 2: Headless Chrome Frontend E2E Regression (${BASE_URL}) ---`);
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "shssa-reg-chrome-"));
  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      `${BASE_URL}/`,
    ],
    { stdio: "ignore" }
  );

  try {
    let wsUrl = "";
    for (let i = 0; i < 30; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`).then((r) => r.json());
        const page = list.find((t) => t.type === "page");
        if (page?.webSocketDebuggerUrl) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // Chrome starting
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    if (!wsUrl) throw new Error("Could not connect to headless Chrome CDP.");

    const cdp = new CdpClient(wsUrl);
    await cdp.connect();

    const QA_PWD = process.env.REGRESSION_TEST_PASSWORD || "QaTestPass!2026";

    // Public
    await cdp.goto("/");
    const pub = await cdp.eval(`(() => ({
      bg: getComputedStyle(document.querySelector('div.min-h-screen')).backgroundColor,
      hasLeaderboard: document.body.innerText.includes('Public Contributor Leaderboard'),
      hasRecent: document.body.innerText.includes('Recent Donors'),
      noTop3Hint: !document.body.innerText.includes('Top 3 Contributors Highlighted')
    }))()`);
    record("UI-Public", "White background theme active", pub.bg === "rgb(255, 255, 255)");
    record("UI-Public", "Leaderboard + Recent Donors visible without Top 3 subtitle", pub.hasLeaderboard && pub.hasRecent && pub.noTop3Hint);

    // Donor
    record("UI-Donor", "Donor login redirects to /donor", await cdp.signIn("Donor Sign In", "qa.donor1@sanatanlethbridge.test", QA_PWD, "/donor"));
    await cdp.waitFor("document.body.innerText.includes('QA Donor One')", 8000);
    await cdp.signOut();

    // Donation Manager
    record("UI-Manager", "Manager login redirects to /admin", await cdp.signIn("Staff / Admin", "qa.manager@sanatanlethbridge.test", QA_PWD, "/admin"));
    await cdp.goto("/admin/donations");
    await cdp.waitFor("document.querySelector('table')", 10000);
    const dnFirstCol = await cdp.eval("document.querySelector('table thead th')?.textContent?.trim()");
    record("UI-Manager", "Donations first column is Receipt #", Boolean(dnFirstCol?.startsWith("Receipt #")));

    await cdp.clickByText("tbody tr td button", "View");
    await cdp.waitFor("Boolean(document.querySelector('[role=\"dialog\"]'))", 3000);
    const mgrModalTxt = (await cdp.eval("document.querySelector('[role=\"dialog\"]')?.textContent || ''")).toLowerCase();
    record("UI-Manager", "View modal shows Proof and hides Audit Trail from Manager", mgrModalTxt.includes("proof & supporting documents") && !mgrModalTxt.includes("audit trail"));
    await cdp.clickByText("button", "Close");
    await cdp.waitFor("!document.querySelector('[role=\"dialog\"]')", 3000);

    await cdp.goto("/admin/users");
    await cdp.waitFor("document.body.innerText.includes('Forbidden') || document.body.innerText.includes('User & Role')", 8000);
    record("UI-Manager", "Manager cannot see Create Staff Login form", !(await cdp.eval("document.body.innerText.includes('Create Staff Login')")));
    await cdp.signOut();

    // Auditor
    record("UI-Auditor", "Auditor login redirects to /admin", await cdp.signIn("Staff / Admin", "qa.auditor@sanatanlethbridge.test", QA_PWD, "/admin"));
    await cdp.goto("/admin/donations");
    await cdp.waitFor("document.querySelector('table')", 10000);
    await cdp.clickByText("tbody tr td button", "View");
    await cdp.waitFor("Boolean(document.querySelector('[role=\"dialog\"]'))", 3000);
    const audModalTxt = (await cdp.eval("document.querySelector('[role=\"dialog\"]')?.textContent || ''")).toLowerCase();
    record("UI-Auditor", "Auditor sees Audit Trail in View modal without Edit button", audModalTxt.includes("audit trail") && !audModalTxt.includes("edit donation"));
    await cdp.clickByText("button", "Close");
    await cdp.goto("/admin/reports");
    await cdp.waitFor("Boolean(document.querySelector('table tbody tr'))", 10000);
    record("UI-Auditor", "Reporting Hub preview renders rows", await cdp.eval("document.querySelectorAll('table tbody tr').length > 0"));
    await cdp.signOut();

    // Admin
    record("UI-Admin", "Admin login redirects to /admin", await cdp.signIn("Staff / Admin", "qa.admin@sanatanlethbridge.test", QA_PWD, "/admin"));
    await cdp.goto("/admin/users");
    await cdp.waitFor("document.body.innerText.includes('Create Staff Login')", 8000);
    await cdp.waitFor("Boolean(document.querySelector('table tbody tr'))", 8000);
    const admUsers = await cdp.eval(`(() => ({
      emailEmpty: document.querySelector('input[name="new_staff_email"]')?.value === '',
      pwdEmpty: document.querySelector('input[name="new_staff_temp_password"]')?.value === '',
      noSuperAdmin: !(document.querySelector('table')?.innerText || '').includes('super_admin'),
      noDonor: !(document.querySelector('table')?.innerText || '').includes('qa.donor1')
    }))()`);
    record("UI-Admin", "Create Staff Login has no autofill & hides Super Admin/Donors", admUsers.emailEmpty && admUsers.pwdEmpty && admUsers.noSuperAdmin && admUsers.noDonor);

    await cdp.goto("/admin/donations");
    await cdp.waitFor("document.body.innerText.includes('Signatory Settings')", 8000);
    await cdp.clickByText("button", "Signatory Settings");
    await cdp.waitFor("(document.body.textContent || '').toLowerCase().includes('president signatory')", 4000);
    const sigTxt = (await cdp.eval("document.body.textContent || ''")).toLowerCase();
    record("UI-Admin", "President & Treasurer Signatory cards visible", sigTxt.includes("president signatory") && sigTxt.includes("treasurer signatory"));

    record("UI-Stability", "Zero uncaught JS runtime exceptions", cdp.pageExceptions.length === 0, cdp.pageExceptions.join("; "));
    record("UI-Stability", "Zero unexpected console errors", cdp.consoleErrors.length === 0, cdp.consoleErrors.join("; "));

    cdp.close();
  } finally {
    killProcessTree(chrome);
    await new Promise((r) => setTimeout(r, 600));
    try {
      fs.rmSync(profileDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200,
      });
    } catch {
      // Ignore transient Windows temp lock during Chrome teardown
    }
  }
}

async function main() {
  let devServer = null;
  try {
    if (!EXPLICIT_BASE) {
      console.log(`Starting temporary Next.js server on port ${PORT}...`);
      const nextBin = path.join(
        process.cwd(),
        "node_modules",
        "next",
        "dist",
        "bin",
        "next"
      );
      devServer = spawn(process.execPath, [nextBin, "dev", "-p", String(PORT)], {
        stdio: "ignore",
      });
      await waitForServer(BASE_URL);
    } else {
      await waitForServer(BASE_URL);
    }

    await runBackendRegression();
    if (!API_ONLY) {
      await runFrontendRegression();
    }
  } finally {
    if (devServer) killProcessTree(devServer);
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed);
  console.log(`\n=== REGRESSION SUITE SUMMARY: ${passed}/${results.length} passed, ${failed.length} failed ===`);
  if (failed.length > 0) {
    for (const f of failed) {
      console.error(`FAILED: [${f.category}] ${f.name} — ${f.detail}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("REGRESSION SUITE ERROR:", err);
  process.exit(1);
});
