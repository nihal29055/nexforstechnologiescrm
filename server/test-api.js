import assert from "node:assert/strict";
import { createApp } from "./index.js";

const { app, db } = createApp({ dbPath: ":memory:" });
const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

let cookie = "";

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(options.headers || {}),
    },
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) {
    cookie = setCookie.split(";")[0];
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {}
  return { status: res.status, json, text, headers: res.headers };
}

try {
  // 1. Fresh DB starts completely empty with zero hardcoded records
  let r = await api("/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.json.leads, 0);
  assert.equal(r.json.quotes, 0);
  assert.equal(r.json.users, 0);

  // 2. Auth status reports needsSetup: true
  r = await api("/api/auth/me");
  assert.equal(r.status, 200);
  assert.equal(r.json.authenticated, false);
  assert.equal(r.json.needsSetup, true);

  // 3. Protected endpoint blocked before setup/login
  r = await api("/api/bootstrap");
  assert.equal(r.status, 401);

  // 4. First-time workspace setup creates owner account
  r = await api("/api/auth/setup", {
    method: "POST",
    body: JSON.stringify({
      name: "Admin User",
      email: "admin@example.com",
      password: "StrongPassword123!",
      brandName: "My Agency",
      brandMark: "MA",
    }),
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.user.role, "owner");

  // 5. Setup cannot be run a second time
  r = await api("/api/auth/setup", {
    method: "POST",
    body: JSON.stringify({ name: "Second", email: "second@example.com", password: "Password123!" }),
  });
  assert.equal(r.status, 409);

  // 6. Bootstrap starts empty
  r = await api("/api/bootstrap");
  assert.equal(r.status, 200);
  assert.equal(r.json.leads.length, 0);
  assert.equal(r.json.quotations.length, 0);
  assert.equal(r.json.users.length, 1);
  assert.equal(r.json.settings.brandName, "My Agency");

  // 7. Create Lead & Note
  r = await api("/api/leads", {
    method: "POST",
    body: JSON.stringify({
      name: "Test Client",
      biz: "Client Co",
      phone: "+91 90000 00000",
      email: "client@example.com",
      req: "Website Build",
      cat: "Website",
      budget: 50000,
      stage: "New",
      source: "Referral",
      followDate: "2026-12-31",
      followTime: "16:00",
      followReason: "Initial discovery call",
    }),
  });
  assert.equal(r.status, 201);
  const leadId = r.json.lead.id;
  assert.equal(r.json.lead.notes.length, 1);

  r = await api(`/api/leads/${leadId}/notes`, {
    method: "POST",
    body: JSON.stringify({ type: "call", text: "Scope confirmed." }),
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.lead.notes.length, 2);

  // 8. Complete follow-up + stage update + schedule next
  r = await api(`/api/leads/${leadId}/followups/complete`, {
    method: "POST",
    body: JSON.stringify({
      outcome: "Ready for proposal.",
      newStage: "Interested",
      scheduleNext: true,
      nextDate: "2027-01-02",
      nextTime: "11:00",
      nextReason: "Review proposal",
    }),
  });
  assert.equal(r.status, 200);
  assert.equal(r.json.lead.stage, "Interested");
  assert.equal(r.json.lead.followDate, "2027-01-02");

  // 9. Create Quotation with Discount + 18% GST -> auto-syncs stage to Quotation Sent
  r = await api("/api/quotations", {
    method: "POST",
    body: JSON.stringify({
      leadId,
      title: "Website + SEO",
      status: "Sent",
      discount: 5000,
      taxPct: 18,
      items: [
        { desc: "Website", qty: 1, rate: 55000 },
        { desc: "SEO", qty: 1, rate: 5000 },
      ],
      notes: "50% advance",
      syncStage: true,
    }),
  });
  assert.equal(r.status, 201);
  const quoteId = r.json.quotation.id;
  assert.equal(r.json.quotation.total, 64900);
  assert.equal(r.json.lead.stage, "Quotation Sent");

  // 10. Accept quote -> Won + project auto-created
  r = await api(`/api/quotations/${quoteId}/accept`, { method: "POST" });
  assert.equal(r.status, 200);
  assert.equal(r.json.lead.stage, "Won");
  assert.ok(r.json.lead.project);

  // 11. Payments ledger syncs project.amountPaid
  r = await api(`/api/clients/${leadId}/payments`, {
    method: "POST",
    body: JSON.stringify({ amount: 30000, method: "UPI", reference: "REF-1" }),
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.lead.project.amountPaid, 30000);

  const payId = r.json.lead.payments[0].id;
  r = await api(`/api/clients/${leadId}/payments/${payId}`, { method: "DELETE" });
  assert.equal(r.status, 200);
  assert.equal(r.json.lead.project.amountPaid, 0);

  // 12. CSV export escapes formula injection
  await api("/api/leads", { method: "POST", body: JSON.stringify({ name: "=CMD()", biz: "Test", req: "Site", budget: 1000 }) });
  r = await api("/api/leads/export.csv");
  assert.equal(r.status, 200);
  assert.ok(r.text.includes("'=CMD()"));

  // 13. Reports & RBAC
  r = await api("/api/reports");
  assert.equal(r.status, 200);
  assert.equal(r.json.summary.wonDeals, 1);

  r = await api("/api/users", {
    method: "POST",
    body: JSON.stringify({ name: "Member User", email: "member@example.com", password: "Password123!", role: "member" }),
  });
  assert.equal(r.status, 201);

  const ownerCookie = cookie;
  r = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: "member@example.com", password: "Password123!" }) });
  assert.equal(r.status, 200);
  r = await api("/api/settings", { method: "PATCH", body: JSON.stringify({ monthlyTarget: 999 }) });
  assert.equal(r.status, 403);

  cookie = ownerCookie;

  // 14. Backup export/import & clear-data
  const backup = (await api("/api/backup/export")).json;
  r = await api("/api/admin/clear-data", { method: "POST" });
  assert.equal(r.status, 200);
  assert.equal(r.json.leads.length, 0);

  r = await api("/api/backup/import", { method: "POST", body: JSON.stringify(backup) });
  assert.equal(r.status, 200);
  assert.equal(r.json.leads.length, backup.leads.length);
  assert.equal(r.json.quotations.length, backup.quotations.length);

  console.log("ALL 14 FRESH-START API & SQLITE TESTS PASSED!");
} finally {
  server.close();
  db.close();
}
