import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { z } from "zod";
import { createDatabase, defaultDbPath, withTransaction } from "./db.js";
import {
  ALL_STAGES,
  AV_COLORS,
  CATEGORIES,
  NOTE_TYPES,
  PAYMENT_METHODS,
  PROJECT_STATUSES,
  QUOTE_STATUSES,
  SESSION_COOKIE_NAME,
  SESSION_TTL_DAYS,
  addDaysStr,
  calcQuoteTotals,
  clearSessionCookie,
  csvCell,
  generateSessionToken,
  hashPassword,
  hashToken,
  inr,
  nowStamp,
  parseCookies,
  setSessionCookie,
  todayStr,
  verifyPassword,
} from "./helpers.js";
import {
  buildBootstrapPayload,
  buildReportsPayload,
  loadFullLeads,
  loadFullQuotations,
  serializeLead,
  serializeNote,
  serializePayment,
  serializeProject,
  serializeQuotation,
  serializeSettings,
  serializeUser,
} from "./serializers.js";

/* ---------------- Zod schemas ---------------- */
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const setupSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  brandName: z.string().trim().min(1).max(80).optional(),
  brandMark: z.string().trim().min(1).max(3).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(128),
});

const createUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  role: z.enum(["admin", "member"]).default("member"),
  title: z.string().trim().max(80).optional(),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().max(80).optional(),
  role: z.enum(["owner", "admin", "member"]).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

const leadCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  biz: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(60).optional().default(""),
  email: z.string().trim().max(160).optional().default(""),
  req: z.string().trim().min(1).max(200),
  cat: z.enum(CATEGORIES).optional().default("Website"),
  budget: z.coerce.number().min(0).max(1000000000).optional().default(0),
  stage: z.enum(ALL_STAGES).optional().default("New"),
  source: z.string().trim().max(100).optional().default("Manual entry"),
  assignedTo: z.coerce.number().int().positive().nullable().optional(),
  followDate: z.string().trim().max(20).optional().default(""),
  followTime: z.string().trim().max(20).optional().default(""),
  followReason: z.string().trim().max(500).optional().default(""),
});

const leadPatchSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  biz: z.string().trim().min(1).max(160).optional(),
  phone: z.string().trim().max(60).optional(),
  email: z.string().trim().max(160).optional(),
  req: z.string().trim().min(1).max(200).optional(),
  cat: z.enum(CATEGORIES).optional(),
  budget: z.coerce.number().min(0).max(1000000000).optional(),
  stage: z.enum(ALL_STAGES).optional(),
  source: z.string().trim().max(100).optional(),
  assignedTo: z.coerce.number().int().positive().nullable().optional(),
  followDate: z.string().trim().max(20).optional(),
  followTime: z.string().trim().max(20).optional(),
  followDone: z.boolean().optional(),
  followReason: z.string().trim().max(500).optional(),
  lostReason: z.string().trim().max(500).optional(),
  stageNote: z.string().trim().max(500).optional(),
});

const noteCreateSchema = z.object({
  type: z.enum(NOTE_TYPES).optional().default("note"),
  text: z.string().trim().min(1).max(4000),
});

const followCompleteSchema = z.object({
  outcome: z.string().trim().max(2000).optional().default(""),
  newStage: z.enum(ALL_STAGES).optional(),
  scheduleNext: z.boolean().optional().default(false),
  nextDate: z.string().trim().max(20).optional().default(""),
  nextTime: z.string().trim().max(20).optional().default(""),
  nextReason: z.string().trim().max(500).optional().default(""),
});

const followScheduleSchema = z.object({
  followDate: z.string().trim().min(1).max(20),
  followTime: z.string().trim().max(20).optional().default(""),
  followReason: z.string().trim().max(500).optional().default(""),
});

const quoteItemSchema = z.object({
  desc: z.string().trim().min(1).max(400),
  qty: z.coerce.number().min(0.5).max(100000),
  rate: z.coerce.number().min(0).max(1000000000),
});

const quoteCreateSchema = z.object({
  leadId: z.coerce.number().int().positive(),
  qNo: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(200),
  status: z.enum(QUOTE_STATUSES).optional().default("Sent"),
  sentDate: z.string().trim().max(20).optional(),
  validTill: z.string().trim().max(20).optional(),
  discount: z.coerce.number().min(0).max(1000000000).optional().default(0),
  taxPct: z.coerce.number().min(0).max(100).optional().default(0),
  notes: z.string().trim().max(4000).optional().default(""),
  items: z.array(quoteItemSchema).min(1),
  syncStage: z.boolean().optional().default(true),
});

const quotePatchSchema = z.object({
  leadId: z.coerce.number().int().positive().optional(),
  qNo: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  status: z.enum(QUOTE_STATUSES).optional(),
  sentDate: z.string().trim().max(20).optional(),
  validTill: z.string().trim().max(20).optional(),
  discount: z.coerce.number().min(0).max(1000000000).optional(),
  taxPct: z.coerce.number().min(0).max(100).optional(),
  notes: z.string().trim().max(4000).optional(),
  items: z.array(quoteItemSchema).min(1).optional(),
  syncStage: z.boolean().optional().default(false),
});

const projectPatchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  progress: z.coerce.number().int().min(0).max(100).optional(),
  kickoffDate: z.string().trim().max(20).optional(),
  dueDate: z.string().trim().max(20).optional(),
  amountPaid: z.coerce.number().min(0).max(1000000000).optional(),
  summary: z.string().trim().max(2000).optional(),
});

const paymentCreateSchema = z.object({
  amount: z.coerce.number().int().positive().max(1000000000),
  method: z.enum(PAYMENT_METHODS).optional().default("UPI"),
  reference: z.string().trim().max(120).optional().default(""),
  paidDate: z.string().trim().max(20).optional(),
  note: z.string().trim().max(500).optional().default(""),
});

const settingsPatchSchema = z.object({
  brandName: z.string().trim().min(1).max(80).optional(),
  brandMark: z.string().trim().min(1).max(3).optional(),
  targetLabel: z.string().trim().min(1).max(80).optional(),
  monthlyTarget: z.coerce.number().min(0).max(10000000000).optional(),
  defaultTaxPct: z.coerce.number().min(0).max(100).optional(),
  defaultTerms: z.string().trim().max(2000).optional(),
});

/* ---------------- domain mutation helpers ---------------- */
function parseId(val) {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function addLeadNote(db, leadId, user, type, text) {
  db.prepare(
    `INSERT INTO lead_notes (lead_id, author_id, author_name, type, text, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(leadId, user ? user.id : null, user ? user.name : "System", type, text, nowStamp());
  db.prepare("UPDATE leads SET updated_at = ? WHERE id = ?").run(nowStamp(), leadId);
}

function ensureProjectRow(db, leadRow) {
  const existing = db.prepare("SELECT * FROM projects WHERE lead_id = ?").get(leadRow.id);
  if (existing) return existing;
  db.prepare(
    `INSERT INTO projects (lead_id, name, status, progress, kickoff_date, due_date, amount_paid, summary, updated_at)
     VALUES (?, ?, 'Onboarding', 10, ?, '', 0, 'Project kicked off from Won deal.', ?)`
  ).run(leadRow.id, leadRow.req || "Client project", addDaysStr(2), nowStamp());
  return db.prepare("SELECT * FROM projects WHERE lead_id = ?").get(leadRow.id);
}

function getFullLeadById(db, leadId) {
  const row = db.prepare("SELECT * FROM leads WHERE id = ?").get(leadId);
  if (!row) return null;
  const notes = db.prepare("SELECT * FROM lead_notes WHERE lead_id = ? ORDER BY created_at DESC, id DESC").all(leadId).map(serializeNote);
  const projRow = db.prepare("SELECT * FROM projects WHERE lead_id = ?").get(leadId);
  const payments = db.prepare("SELECT * FROM payments WHERE lead_id = ? ORDER BY paid_date DESC, id DESC").all(leadId).map(serializePayment);
  return serializeLead(row, { notes, project: serializeProject(projRow), payments });
}

function getFullQuoteById(db, quoteId) {
  const row = db.prepare("SELECT * FROM quotations WHERE id = ?").get(quoteId);
  if (!row) return null;
  const items = db.prepare("SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order ASC, id ASC").all(quoteId);
  return serializeQuotation(row, items);
}

function applyStageChange(db, leadRow, newStage, user, extraNote = "") {
  if (leadRow.stage === newStage) return leadRow;
  const oldStage = leadRow.stage;
  let wonAt = leadRow.won_at || "";
  let followDone = leadRow.follow_done;
  let lostReason = leadRow.lost_reason || "";

  if (newStage === "Won") {
    if (!wonAt) wonAt = todayStr();
    followDone = 1;
    lostReason = "";
  } else if (newStage === "Lost") {
    followDone = 1;
    wonAt = "";
    if (extraNote) lostReason = extraNote;
  } else if (oldStage === "Won" || oldStage === "Lost") {
    wonAt = "";
    lostReason = "";
    if (leadRow.follow_date) followDone = 0;
  }

  db.prepare(
    `UPDATE leads SET stage = ?, won_at = ?, follow_done = ?, lost_reason = ?, updated_at = ? WHERE id = ?`
  ).run(newStage, wonAt, followDone, lostReason, nowStamp(), leadRow.id);

  const updated = db.prepare("SELECT * FROM leads WHERE id = ?").get(leadRow.id);
  if (newStage === "Won") ensureProjectRow(db, updated);
  addLeadNote(db, leadRow.id, user, "stage", `Stage changed: ${oldStage} → ${newStage}${extraNote ? ` (${extraNote})` : ""}`);
  return updated;
}

function syncLeadFromQuote(db, leadRow, qNo, status, total, user) {
  if (!leadRow) return;
  if (status === "Accepted") {
    applyStageChange(db, leadRow, "Won", user, `Quotation ${qNo} accepted`);
  } else if (status === "Negotiating" && ["New", "Called", "Interested", "Quotation Sent"].includes(leadRow.stage)) {
    applyStageChange(db, leadRow, "Negotiation", user, `Quotation ${qNo}`);
  } else if ((status === "Sent" || status === "Viewed") && ["New", "Called", "Interested"].includes(leadRow.stage)) {
    applyStageChange(db, leadRow, "Quotation Sent", user, `Quotation ${qNo} · ${inr(total)}`);
  }
}

function recalculateProjectPaidFromPayments(db, leadId) {
  const row = db.prepare("SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payments WHERE lead_id = ?").get(leadId);
  const sum = Number(row.total_paid) || 0;
  db.prepare("UPDATE projects SET amount_paid = ?, updated_at = ? WHERE lead_id = ?").run(sum, nowStamp(), leadId);
  return sum;
}

/* ---------------- app factory ---------------- */
export function createApp({ dbPath = defaultDbPath() } = {}) {
  const db = createDatabase(dbPath);
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "5mb" }));

  // Basic security headers
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });

  function createSession(userId, req, res) {
    const token = generateSessionToken();
    const tokenHash = hashToken(token);
    const expires = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
    db.prepare("INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
      userId, tokenHash, expires, nowStamp()
    );
    setSessionCookie(res, token, req);
  }

  function getAuthUser(req) {
    const cookies = parseCookies(req.headers.cookie || "");
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const row = db
      .prepare(
        `SELECT u.*, s.id AS session_id, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash);
    if (!row) return null;
    if (row.expires_at < new Date().toISOString() || !row.is_active) {
      db.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
      return null;
    }
    return { user: row, tokenHash };
  }

  function requireAuth(req, res, next) {
    const auth = getAuthUser(req);
    if (!auth) return res.status(401).json({ error: "Authentication required" });
    req.user = auth.user;
    req.tokenHash = auth.tokenHash;
    next();
  }

  function requireAdmin(req, res, next) {
    if (!req.user || !["owner", "admin"].includes(req.user.role)) {
      return res.status(403).json({ error: "Admin or owner permission required" });
    }
    next();
  }

  function parseBody(schema, req, res) {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: "Invalid request data", details: result.error.flatten() });
      return null;
    }
    return result.data;
  }

  /* ---- Health ---- */
  app.get("/api/health", (_req, res) => {
    const counts = db.prepare("SELECT (SELECT COUNT(*) FROM leads) AS leads, (SELECT COUNT(*) FROM quotations) AS quotes, (SELECT COUNT(*) FROM users) AS users").get();
    res.json({ status: "ok", database: "sqlite", ...counts });
  });

  /* ---- Auth ---- */
  app.get("/api/auth/me", (req, res) => {
    const settingsRow = db.prepare("SELECT brand_name, brand_mark FROM settings WHERE id = 1").get();
    const userCount = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
    const auth = getAuthUser(req);
    res.json({
      authenticated: Boolean(auth),
      user: auth ? serializeUser(auth.user) : null,
      needsSetup: userCount === 0,
      workspace: { brandName: settingsRow?.brand_name || "Nexford Technologies", brandMark: settingsRow?.brand_mark || "NF" },
    });
  });

  app.post("/api/auth/setup", (req, res) => {
    const userCount = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
    if (userCount > 0) return res.status(409).json({ error: "Workspace already initialized" });
    const data = parseBody(setupSchema, req, res);
    if (!data) return;
    const result = db
      .prepare(
        `INSERT INTO users (name, email, role, title, password_hash, avatar_color, is_active, created_at)
         VALUES (?, ?, 'owner', 'Sales · Owner', ?, ?, 1, ?)`
      )
      .run(data.name, data.email.toLowerCase(), hashPassword(data.password), AV_COLORS[0], nowStamp());
    const userId = Number(result.lastInsertRowid);
    if (data.brandName || data.brandMark) {
      db.prepare("UPDATE settings SET brand_name = COALESCE(?, brand_name), brand_mark = COALESCE(?, brand_mark), updated_at = ? WHERE id = 1").run(
        data.brandName || null,
        data.brandMark ? data.brandMark.toUpperCase() : null,
        nowStamp()
      );
    }
    createSession(userId, req, res);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    res.status(201).json({ user: serializeUser(user) });
  });

  app.post("/api/auth/login", (req, res) => {
    const data = parseBody(loginSchema, req, res);
    if (!data) return;
    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(data.email.trim().toLowerCase());
    if (!row || !row.is_active || !verifyPassword(data.password, row.password_hash)) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    createSession(row.id, req, res);
    res.json({ user: serializeUser(row) });
  });

  app.post("/api/auth/logout", (req, res) => {
    const auth = getAuthUser(req);
    if (auth) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(auth.tokenHash);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.post("/api/auth/change-password", requireAuth, (req, res) => {
    const data = parseBody(changePasswordSchema, req, res);
    if (!data) return;
    if (!verifyPassword(data.currentPassword, req.user.password_hash)) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(data.newPassword), req.user.id);
    // Revoke other sessions while keeping the current session valid
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").run(req.user.id, req.tokenHash);
    res.json({ ok: true });
  });

  /* ---- Bootstrap ---- */
  app.get("/api/bootstrap", requireAuth, (_req, res) => {
    res.json(buildBootstrapPayload(db));
  });

  /* ---- Users / Team ---- */
  app.get("/api/users", requireAuth, (_req, res) => {
    const users = db.prepare("SELECT * FROM users ORDER BY id ASC").all().map(serializeUser);
    res.json({ users });
  });

  app.post("/api/users", requireAuth, requireAdmin, (req, res) => {
    const data = parseBody(createUserSchema, req, res);
    if (!data) return;
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(data.email.toLowerCase());
    if (existing) return res.status(409).json({ error: "An account with this email already exists" });
    const count = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
    const color = AV_COLORS[count % AV_COLORS.length];
    const result = db
      .prepare(
        `INSERT INTO users (name, email, role, title, password_hash, avatar_color, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(data.name, data.email.toLowerCase(), data.role, data.title || "Sales Executive", hashPassword(data.password), color, nowStamp());
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(result.lastInsertRowid));
    res.status(201).json({ user: serializeUser(user) });
  });

  app.patch("/api/users/:id", requireAuth, requireAdmin, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid user ID" });
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!target) return res.status(404).json({ error: "User not found" });
    const data = parseBody(updateUserSchema, req, res);
    if (!data) return;
    if (target.role === "owner" && (data.isActive === false || (data.role && data.role !== "owner"))) {
      return res.status(400).json({ error: "Cannot demote or deactivate the workspace owner" });
    }
    if (data.role === "owner" && req.user.role !== "owner") {
      return res.status(403).json({ error: "Only the owner can assign the owner role" });
    }
    db.prepare(
      `UPDATE users SET name = ?, title = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?`
    ).run(
      data.name ?? target.name,
      data.title ?? target.title,
      data.role ?? target.role,
      data.isActive === undefined ? target.is_active : data.isActive ? 1 : 0,
      data.newPassword ? hashPassword(data.newPassword) : target.password_hash,
      id
    );
    if (data.isActive === false || data.newPassword) {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
    }
    const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    res.json({ user: serializeUser(updated) });
  });

  app.delete("/api/users/:id", requireAuth, requireAdmin, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid user ID" });
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!target) return res.status(404).json({ error: "User not found" });
    if (target.role === "owner") return res.status(400).json({ error: "Cannot delete the workspace owner" });
    if (target.id === req.user.id) return res.status(400).json({ error: "Cannot delete your own account" });
    db.prepare("DELETE FROM users WHERE id = ?").run(id);
    res.json({ ok: true });
  });

  /* ---- Leads CSV export (must be before /api/leads/:id) ---- */
  app.get("/api/leads/export.csv", requireAuth, (req, res) => {
    const stage = String(req.query.stage || "All");
    const cat = String(req.query.cat || "All");
    const source = String(req.query.source || "All");
    const q = String(req.query.q || "").trim().toLowerCase();

    const usersMap = new Map(db.prepare("SELECT id, name FROM users").all().map((u) => [u.id, u.name]));
    const quotes = loadFullQuotations(db);
    const quoteByLead = new Map();
    for (const qt of quotes) {
      const cur = quoteByLead.get(qt.leadId);
      if (qt.status === "Accepted" || !cur || (cur.status !== "Accepted" && qt.status !== "Rejected")) {
        quoteByLead.set(qt.leadId, qt);
      }
    }

    const rows = loadFullLeads(db).filter((l) => {
      if (stage === "Open" && (l.stage === "Won" || l.stage === "Lost")) return false;
      if (stage !== "All" && stage !== "Open" && l.stage !== stage) return false;
      if (cat !== "All" && l.cat !== cat) return false;
      if (source !== "All" && l.source !== source) return false;
      if (q) {
        const hay = `${l.name} ${l.biz} ${l.phone} ${l.email} ${l.req} ${l.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const header = [
      "ID", "Name", "Business", "Phone", "Email", "Category", "Requirement", "Source",
      "Owner", "Budget (INR)", "Stage", "Follow-up Date", "Follow-up Time", "Follow-up Done",
      "Follow-up Reason", "Latest Quote (INR)", "Won Date", "Lost Reason", "Created At",
    ];
    const lines = [header.map(csvCell).join(",")];
    for (const l of rows) {
      const qt = quoteByLead.get(l.id);
      lines.push(
        [
          l.id, l.name, l.biz, l.phone, l.email, l.cat, l.req, l.source,
          l.assignedTo ? usersMap.get(l.assignedTo) || "" : "",
          l.budget, l.stage, l.followDate, l.followTime, l.followDone ? "Yes" : "No",
          l.followReason, qt ? qt.total : "", l.wonAt, l.lostReason, l.createdAt,
        ].map(csvCell).join(",")
      );
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="crm-leads-${todayStr()}.csv"`);
    res.send("\uFEFF" + lines.join("\r\n"));
  });

  /* ---- Leads CRUD ---- */
  app.get("/api/leads", requireAuth, (_req, res) => {
    res.json({ leads: loadFullLeads(db) });
  });

  app.get("/api/leads/:id", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid lead ID" });
    const lead = getFullLeadById(db, id);
    if (!lead) return res.status(404).json({ error: "Lead not found" });
    res.json({ lead });
  });

  app.post("/api/leads", requireAuth, (req, res) => {
    const data = parseBody(leadCreateSchema, req, res);
    if (!data) return;
    const assignedTo = data.assignedTo === undefined ? req.user.id : data.assignedTo;
    const now = nowStamp();
    const wonAt = data.stage === "Won" ? todayStr() : "";
    const followDone = data.stage === "Won" || data.stage === "Lost" ? 1 : 0;

    const leadId = withTransaction(db, () => {
      const result = db
        .prepare(
          `INSERT INTO leads (name, biz, phone, email, req, cat, budget, stage, source, assigned_to, follow_date, follow_time, follow_done, follow_reason, won_at, lost_reason, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`
        )
        .run(
          data.name, data.biz, data.phone, data.email, data.req, data.cat, Math.round(data.budget),
          data.stage, data.source || "Manual entry", assignedTo, data.followDate, data.followTime,
          followDone, data.followReason || "Intro call and requirement discussion.", wonAt, now, now
        );
      const id = Number(result.lastInsertRowid);
      addLeadNote(db, id, req.user, "system", `Lead added via ${data.source || "Manual entry"}${data.followReason ? ` — ${data.followReason}` : "."}`);
      if (data.stage === "Won") {
        const row = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
        ensureProjectRow(db, row);
      }
      return id;
    });

    res.status(201).json({ lead: getFullLeadById(db, leadId) });
  });

  app.patch("/api/leads/:id", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid lead ID" });
    const existing = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Lead not found" });
    const data = parseBody(leadPatchSchema, req, res);
    if (!data) return;

    withTransaction(db, () => {
      const nextFollowDate = data.followDate ?? existing.follow_date;
      const nextFollowTime = data.followTime ?? existing.follow_time;
      let nextFollowDone = data.followDone !== undefined ? (data.followDone ? 1 : 0) : existing.follow_done;
      if ((data.followDate !== undefined && data.followDate !== existing.follow_date) || (data.followTime !== undefined && data.followTime !== existing.follow_time)) {
        if (data.followDone === undefined) nextFollowDone = 0;
      }

      db.prepare(
        `UPDATE leads SET name = ?, biz = ?, phone = ?, email = ?, req = ?, cat = ?, budget = ?, source = ?,
         assigned_to = ?, follow_date = ?, follow_time = ?, follow_done = ?, follow_reason = ?, lost_reason = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.name ?? existing.name,
        data.biz ?? existing.biz,
        data.phone ?? existing.phone,
        data.email ?? existing.email,
        data.req ?? existing.req,
        data.cat ?? existing.cat,
        data.budget !== undefined ? Math.round(data.budget) : existing.budget,
        data.source ?? existing.source,
        data.assignedTo !== undefined ? data.assignedTo : existing.assigned_to,
        nextFollowDate,
        nextFollowTime,
        nextFollowDone,
        data.followReason ?? existing.follow_reason,
        data.lostReason ?? existing.lost_reason,
        nowStamp(),
        id
      );

      if (data.stage && data.stage !== existing.stage) {
        const refreshed = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
        applyStageChange(db, refreshed, data.stage, req.user, data.stageNote || data.lostReason || "");
      }
    });

    res.json({ lead: getFullLeadById(db, id) });
  });

  app.delete("/api/leads/:id", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid lead ID" });
    const info = db.prepare("DELETE FROM leads WHERE id = ?").run(id);
    if (info.changes === 0) return res.status(404).json({ error: "Lead not found" });
    res.json({ ok: true });
  });

  /* ---- Notes ---- */
  app.post("/api/leads/:id/notes", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid lead ID" });
    const lead = db.prepare("SELECT id FROM leads WHERE id = ?").get(id);
    if (!lead) return res.status(404).json({ error: "Lead not found" });
    const data = parseBody(noteCreateSchema, req, res);
    if (!data) return;
    addLeadNote(db, id, req.user, data.type, data.text);
    res.status(201).json({ lead: getFullLeadById(db, id) });
  });

  app.delete("/api/leads/:id/notes/:noteId", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    const noteId = parseId(req.params.noteId);
    if (!id || !noteId) return res.status(400).json({ error: "Invalid ID" });
    db.prepare("DELETE FROM lead_notes WHERE id = ? AND lead_id = ?").run(noteId, id);
    res.json({ lead: getFullLeadById(db, id) });
  });

  /* ---- Follow-ups ---- */
  app.post("/api/leads/:id/followups/complete", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid lead ID" });
    const existing = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Lead not found" });
    const data = parseBody(followCompleteSchema, req, res);
    if (!data) return;

    withTransaction(db, () => {
      addLeadNote(db, id, req.user, "call", `Follow-up completed${data.outcome ? `: ${data.outcome}` : "."}`);
      let current = existing;
      if (data.newStage && data.newStage !== existing.stage) {
        current = applyStageChange(db, existing, data.newStage, req.user);
      }
      if (data.scheduleNext && data.nextDate && current.stage !== "Won" && current.stage !== "Lost") {
        db.prepare(
          "UPDATE leads SET follow_date = ?, follow_time = ?, follow_reason = ?, follow_done = 0, updated_at = ? WHERE id = ?"
        ).run(data.nextDate, data.nextTime, data.nextReason || data.outcome || current.follow_reason, nowStamp(), id);
        addLeadNote(db, id, req.user, "followup", `Next follow-up scheduled for ${data.nextDate}${data.nextTime ? ` at ${data.nextTime}` : ""}.`);
      } else {
        db.prepare("UPDATE leads SET follow_done = 1, updated_at = ? WHERE id = ?").run(nowStamp(), id);
      }
    });

    res.json({ lead: getFullLeadById(db, id) });
  });

  app.post("/api/leads/:id/followups/schedule", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid lead ID" });
    const existing = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Lead not found" });
    const data = parseBody(followScheduleSchema, req, res);
    if (!data) return;

    withTransaction(db, () => {
      const reason = data.followReason || existing.follow_reason || "Follow-up call";
      db.prepare(
        "UPDATE leads SET follow_date = ?, follow_time = ?, follow_reason = ?, follow_done = 0, updated_at = ? WHERE id = ?"
      ).run(data.followDate, data.followTime, reason, nowStamp(), id);
      addLeadNote(db, id, req.user, "followup", `Follow-up scheduled for ${data.followDate}${data.followTime ? ` at ${data.followTime}` : ""} — ${reason}`);
    });

    res.json({ lead: getFullLeadById(db, id) });
  });

  /* ---- Quotations ---- */
  app.get("/api/quotations", requireAuth, (_req, res) => {
    res.json({ quotations: loadFullQuotations(db) });
  });

  app.post("/api/quotations", requireAuth, (req, res) => {
    const data = parseBody(quoteCreateSchema, req, res);
    if (!data) return;
    const leadRow = db.prepare("SELECT * FROM leads WHERE id = ?").get(data.leadId);
    if (!leadRow) return res.status(404).json({ error: "Lead not found" });

    const calc = calcQuoteTotals(data.items, data.discount, data.taxPct);
    if (!calc.items.length) return res.status(400).json({ error: "At least one line item is required" });

    let qId;
    try {
      qId = withTransaction(db, () => {
        const settingsRow = db.prepare("SELECT brand_mark, next_quote_seq FROM settings WHERE id = 1").get();
        const qNo = data.qNo || `${(settingsRow.brand_mark || "NF").toUpperCase()}-Q-${settingsRow.next_quote_seq}`;
        const now = nowStamp();
        const result = db
          .prepare(
            `INSERT INTO quotations (q_no, lead_id, title, status, sent_date, valid_till, discount, tax_pct, subtotal, tax_amount, total, notes, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            qNo, data.leadId, data.title, data.status, data.sentDate || todayStr(), data.validTill || addDaysStr(14),
            calc.discount, calc.taxPct, calc.subtotal, calc.taxAmount, calc.total, data.notes, req.user.id, now, now
          );
        const id = Number(result.lastInsertRowid);
        const insItem = db.prepare(
          "INSERT INTO quotation_items (quotation_id, sort_order, description, qty, rate, amount) VALUES (?, ?, ?, ?, ?, ?)"
        );
        for (const it of calc.items) {
          insItem.run(id, it.sort_order, it.description, it.qty, it.rate, it.amount);
        }
        db.prepare("UPDATE settings SET next_quote_seq = next_quote_seq + 1, updated_at = ? WHERE id = 1").run(now);
        addLeadNote(db, leadRow.id, req.user, "quote", `Quotation ${qNo} created (${data.status}) for ${inr(calc.total)}.`);
        if (data.syncStage) {
          syncLeadFromQuote(db, leadRow, qNo, data.status, calc.total, req.user);
        }
        return id;
      });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: "Quotation number already exists" });
      }
      throw err;
    }

    res.status(201).json({
      quotation: getFullQuoteById(db, qId),
      lead: getFullLeadById(db, data.leadId),
      settings: serializeSettings(db.prepare("SELECT * FROM settings WHERE id = 1").get()),
    });
  });

  app.patch("/api/quotations/:id", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid quotation ID" });
    const existing = db.prepare("SELECT * FROM quotations WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Quotation not found" });
    const data = parseBody(quotePatchSchema, req, res);
    if (!data) return;

    const existingItems = db.prepare("SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY sort_order ASC, id ASC").all(id);
    const itemsToUse = data.items || existingItems.map((it) => ({ desc: it.description, qty: it.qty, rate: it.rate }));
    const calc = calcQuoteTotals(itemsToUse, data.discount ?? existing.discount, data.taxPct ?? existing.tax_pct);
    const targetLeadId = data.leadId ?? existing.lead_id;
    const leadRow = db.prepare("SELECT * FROM leads WHERE id = ?").get(targetLeadId);
    if (!leadRow) return res.status(404).json({ error: "Lead not found" });

    try {
      withTransaction(db, () => {
        const nextNo = data.qNo ?? existing.q_no;
        const nextStatus = data.status ?? existing.status;
        db.prepare(
          `UPDATE quotations SET q_no = ?, lead_id = ?, title = ?, status = ?, sent_date = ?, valid_till = ?,
           discount = ?, tax_pct = ?, subtotal = ?, tax_amount = ?, total = ?, notes = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          nextNo, targetLeadId, data.title ?? existing.title, nextStatus,
          data.sentDate ?? existing.sent_date, data.validTill ?? existing.valid_till,
          calc.discount, calc.taxPct, calc.subtotal, calc.taxAmount, calc.total,
          data.notes ?? existing.notes, nowStamp(), id
        );
        if (data.items) {
          db.prepare("DELETE FROM quotation_items WHERE quotation_id = ?").run(id);
          const insItem = db.prepare(
            "INSERT INTO quotation_items (quotation_id, sort_order, description, qty, rate, amount) VALUES (?, ?, ?, ?, ?, ?)"
          );
          for (const it of calc.items) {
            insItem.run(id, it.sort_order, it.description, it.qty, it.rate, it.amount);
          }
        }
        if (data.status && data.status !== existing.status) {
          addLeadNote(db, targetLeadId, req.user, "quote", `Quotation ${nextNo} marked ${nextStatus}.`);
        }
        if (data.syncStage || data.status === "Accepted") {
          syncLeadFromQuote(db, leadRow, nextNo, nextStatus, calc.total, req.user);
        }
      });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: "Quotation number already exists" });
      }
      throw err;
    }

    res.json({ quotation: getFullQuoteById(db, id), lead: getFullLeadById(db, targetLeadId) });
  });

  app.post("/api/quotations/:id/accept", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid quotation ID" });
    const existing = db.prepare("SELECT * FROM quotations WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Quotation not found" });

    withTransaction(db, () => {
      db.prepare("UPDATE quotations SET status = 'Accepted', updated_at = ? WHERE id = ?").run(nowStamp(), id);
      const leadRow = db.prepare("SELECT * FROM leads WHERE id = ?").get(existing.lead_id);
      if (leadRow) {
        addLeadNote(db, leadRow.id, req.user, "quote", `Quotation ${existing.q_no} marked Accepted.`);
        syncLeadFromQuote(db, leadRow, existing.q_no, "Accepted", existing.total, req.user);
      }
    });

    res.json({ quotation: getFullQuoteById(db, id), lead: getFullLeadById(db, existing.lead_id) });
  });

  app.delete("/api/quotations/:id", requireAuth, (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid quotation ID" });
    const info = db.prepare("DELETE FROM quotations WHERE id = ?").run(id);
    if (info.changes === 0) return res.status(404).json({ error: "Quotation not found" });
    res.json({ ok: true });
  });

  /* ---- Clients / Projects / Payments ---- */
  app.patch("/api/clients/:leadId/project", requireAuth, (req, res) => {
    const leadId = parseId(req.params.leadId);
    if (!leadId) return res.status(400).json({ error: "Invalid lead ID" });
    const leadRow = db.prepare("SELECT * FROM leads WHERE id = ?").get(leadId);
    if (!leadRow) return res.status(404).json({ error: "Lead not found" });
    const data = parseBody(projectPatchSchema, req, res);
    if (!data) return;

    withTransaction(db, () => {
      const proj = ensureProjectRow(db, leadRow);
      const nextName = data.name ?? proj.name;
      const nextStatus = data.status ?? proj.status;
      const nextProg = data.progress ?? proj.progress;
      const nextPaid = data.amountPaid !== undefined ? Math.round(data.amountPaid) : proj.amount_paid;
      db.prepare(
        `UPDATE projects SET name = ?, status = ?, progress = ?, kickoff_date = ?, due_date = ?, amount_paid = ?, summary = ?, updated_at = ?
         WHERE lead_id = ?`
      ).run(
        nextName, nextStatus, nextProg,
        data.kickoffDate ?? proj.kickoff_date,
        data.dueDate ?? proj.due_date,
        nextPaid,
        data.summary ?? proj.summary,
        nowStamp(),
        leadId
      );
      addLeadNote(db, leadId, req.user, "system", `Project updated: ${nextStatus} · ${nextProg}% complete · Received ${inr(nextPaid)}.`);
    });

    res.json({ lead: getFullLeadById(db, leadId) });
  });

  app.post("/api/clients/:leadId/payments", requireAuth, (req, res) => {
    const leadId = parseId(req.params.leadId);
    if (!leadId) return res.status(400).json({ error: "Invalid lead ID" });
    const leadRow = db.prepare("SELECT * FROM leads WHERE id = ?").get(leadId);
    if (!leadRow) return res.status(404).json({ error: "Lead not found" });
    const data = parseBody(paymentCreateSchema, req, res);
    if (!data) return;

    withTransaction(db, () => {
      ensureProjectRow(db, leadRow);
      const paidDate = data.paidDate || todayStr();
      db.prepare(
        "INSERT INTO payments (lead_id, amount, method, reference, paid_date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(leadId, data.amount, data.method, data.reference, paidDate, data.note, nowStamp());
      recalculateProjectPaidFromPayments(db, leadId);
      addLeadNote(
        db, leadId, req.user, "system",
        `Payment received: ${inr(data.amount)} via ${data.method}${data.reference ? ` (${data.reference})` : ""}${data.note ? ` — ${data.note}` : ""}.`
      );
    });

    res.status(201).json({ lead: getFullLeadById(db, leadId) });
  });

  app.delete("/api/clients/:leadId/payments/:paymentId", requireAuth, (req, res) => {
    const leadId = parseId(req.params.leadId);
    const paymentId = parseId(req.params.paymentId);
    if (!leadId || !paymentId) return res.status(400).json({ error: "Invalid ID" });

    withTransaction(db, () => {
      const info = db.prepare("DELETE FROM payments WHERE id = ? AND lead_id = ?").run(paymentId, leadId);
      if (info.changes > 0) recalculateProjectPaidFromPayments(db, leadId);
    });

    res.json({ lead: getFullLeadById(db, leadId) });
  });

  /* ---- Reports ---- */
  app.get("/api/reports", requireAuth, (_req, res) => {
    res.json(buildReportsPayload(db));
  });

  /* ---- Settings ---- */
  app.get("/api/settings", requireAuth, (_req, res) => {
    res.json({ settings: serializeSettings(db.prepare("SELECT * FROM settings WHERE id = 1").get()) });
  });

  app.patch("/api/settings", requireAuth, requireAdmin, (req, res) => {
    const data = parseBody(settingsPatchSchema, req, res);
    if (!data) return;
    const cur = db.prepare("SELECT * FROM settings WHERE id = 1").get();
    db.prepare(
      `UPDATE settings SET brand_name = ?, brand_mark = ?, target_label = ?, monthly_target = ?, default_tax_pct = ?, default_terms = ?, updated_at = ?
       WHERE id = 1`
    ).run(
      data.brandName ?? cur.brand_name,
      data.brandMark ? data.brandMark.toUpperCase() : cur.brand_mark,
      data.targetLabel ?? cur.target_label,
      data.monthlyTarget !== undefined ? Math.round(data.monthlyTarget) : cur.monthly_target,
      data.defaultTaxPct ?? cur.default_tax_pct,
      data.defaultTerms ?? cur.default_terms,
      nowStamp()
    );
    res.json({ settings: serializeSettings(db.prepare("SELECT * FROM settings WHERE id = 1").get()) });
  });

  /* ---- Backup / Restore / Admin ---- */
  app.get("/api/backup/export", requireAuth, (_req, res) => {
    const payload = { version: 2, exportedAt: new Date().toISOString(), ...buildBootstrapPayload(db) };
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="crm-backup-${todayStr()}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });

  app.post("/api/backup/import", requireAuth, requireAdmin, (req, res) => {
    const body = req.body;
    if (!body || !Array.isArray(body.leads)) {
      return res.status(400).json({ error: "Invalid backup JSON — missing leads array" });
    }
    const quotes = Array.isArray(body.quotations) ? body.quotations : [];

    withTransaction(db, () => {
      db.prepare("DELETE FROM payments").run();
      db.prepare("DELETE FROM projects").run();
      db.prepare("DELETE FROM quotation_items").run();
      db.prepare("DELETE FROM quotations").run();
      db.prepare("DELETE FROM lead_notes").run();
      db.prepare("DELETE FROM leads").run();

      const oldToNewLeadId = new Map();
      const insLead = db.prepare(
        `INSERT INTO leads (name, biz, phone, email, req, cat, budget, stage, source, assigned_to, follow_date, follow_time, follow_done, follow_reason, won_at, lost_reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insNote = db.prepare(
        "INSERT INTO lead_notes (lead_id, author_id, author_name, type, text, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      );
      const insProj = db.prepare(
        "INSERT INTO projects (lead_id, name, status, progress, kickoff_date, due_date, amount_paid, summary, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      const insPay = db.prepare(
        "INSERT INTO payments (lead_id, amount, method, reference, paid_date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
      );
      const validUserIds = new Set(db.prepare("SELECT id FROM users").all().map((u) => u.id));

      for (const l of body.leads) {
        const stage = ALL_STAGES.includes(l.stage) ? l.stage : "New";
        const cat = CATEGORIES.includes(l.cat) ? l.cat : "Other";
        const assignedTo = l.assignedTo && validUserIds.has(Number(l.assignedTo)) ? Number(l.assignedTo) : req.user.id;
        const r = insLead.run(
          String(l.name || "Lead"), String(l.biz || "Business"), String(l.phone || ""), String(l.email || ""),
          String(l.req || "Enquiry"), cat, Math.max(0, Math.round(Number(l.budget) || 0)), stage,
          String(l.source || "Imported"), assignedTo, String(l.followDate || ""), String(l.followTime || ""),
          l.followDone ? 1 : 0, String(l.followReason || ""), String(l.wonAt || ""), String(l.lostReason || ""),
          String(l.createdAt || nowStamp()), String(l.updatedAt || nowStamp())
        );
        const newId = Number(r.lastInsertRowid);
        oldToNewLeadId.set(Number(l.id), newId);

        if (Array.isArray(l.notes)) {
          for (const n of l.notes) {
            insNote.run(
              newId, null, String(n.authorName || req.user.name),
              NOTE_TYPES.includes(n.type) ? n.type : "note",
              String(n.text || ""), String(n.ts || nowStamp())
            );
          }
        }
        if (l.project && typeof l.project === "object") {
          const p = l.project;
          insProj.run(
            newId, String(p.name || l.req || "Client project"),
            PROJECT_STATUSES.includes(p.status) ? p.status : "Onboarding",
            Math.max(0, Math.min(100, Math.round(Number(p.progress) || 0))),
            String(p.kickoffDate || ""), String(p.dueDate || ""),
            Math.max(0, Math.round(Number(p.amountPaid) || 0)),
            String(p.summary || ""), String(p.updatedAt || nowStamp())
          );
        }
        if (Array.isArray(l.payments)) {
          for (const p of l.payments) {
            const amt = Math.round(Number(p.amount) || 0);
            if (amt <= 0) continue;
            insPay.run(
              newId, amt, PAYMENT_METHODS.includes(p.method) ? p.method : "UPI",
              String(p.reference || ""), String(p.paidDate || todayStr()),
              String(p.note || ""), String(p.createdAt || nowStamp())
            );
          }
        }
      }

      const insQuote = db.prepare(
        `INSERT INTO quotations (q_no, lead_id, title, status, sent_date, valid_till, discount, tax_pct, subtotal, tax_amount, total, notes, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insItem = db.prepare(
        "INSERT INTO quotation_items (quotation_id, sort_order, description, qty, rate, amount) VALUES (?, ?, ?, ?, ?, ?)"
      );
      let maxSeq = 1000;
      const usedNos = new Set();
      for (const q of quotes) {
        const mappedLeadId = oldToNewLeadId.get(Number(q.leadId));
        if (!mappedLeadId) continue;
        const calc = calcQuoteTotals(q.items || [{ desc: q.title || "Item", qty: 1, rate: q.total || 0 }], q.discount, q.taxPct);
        let qNo = String(q.qNo || `Q-${++maxSeq}`);
        while (usedNos.has(qNo)) qNo = `${qNo}-R`;
        usedNos.add(qNo);
        const match = /(\d+)$/.exec(qNo);
        if (match) maxSeq = Math.max(maxSeq, parseInt(match[1], 10));
        const r = insQuote.run(
          qNo, mappedLeadId, String(q.title || "Proposal"),
          QUOTE_STATUSES.includes(q.status) ? q.status : "Draft",
          String(q.sentDate || todayStr()), String(q.validTill || addDaysStr(14)),
          calc.discount, calc.taxPct, calc.subtotal, calc.taxAmount, calc.total,
          String(q.notes || ""), req.user.id, String(q.createdAt || nowStamp()), String(q.updatedAt || nowStamp())
        );
        const qId = Number(r.lastInsertRowid);
        for (const it of calc.items) {
          insItem.run(qId, it.sort_order, it.description, it.qty, it.rate, it.amount);
        }
      }

      if (body.settings && typeof body.settings === "object") {
        const s = body.settings;
        const cur = db.prepare("SELECT * FROM settings WHERE id = 1").get();
        db.prepare(
          "UPDATE settings SET brand_name = ?, brand_mark = ?, target_label = ?, monthly_target = ?, next_quote_seq = ?, updated_at = ? WHERE id = 1"
        ).run(
          String(s.brandName || cur.brand_name),
          String(s.brandMark || cur.brand_mark).slice(0, 3).toUpperCase(),
          String(s.targetLabel || cur.target_label),
          Math.max(0, Math.round(Number(s.monthlyTarget ?? cur.monthly_target) || 0)),
          Math.max(maxSeq + 1, Number(s.nextQuoteSeq) || maxSeq + 1),
          nowStamp()
        );
      } else {
        db.prepare("UPDATE settings SET next_quote_seq = ?, updated_at = ? WHERE id = 1").run(maxSeq + 1, nowStamp());
      }
    });

    res.json(buildBootstrapPayload(db));
  });

  app.post("/api/admin/clear-data", requireAuth, requireAdmin, (_req, res) => {
    withTransaction(db, () => {
      db.prepare("DELETE FROM payments").run();
      db.prepare("DELETE FROM projects").run();
      db.prepare("DELETE FROM quotation_items").run();
      db.prepare("DELETE FROM quotations").run();
      db.prepare("DELETE FROM lead_notes").run();
      db.prepare("DELETE FROM leads").run();
      db.prepare("UPDATE settings SET next_quote_seq = 1001, updated_at = ? WHERE id = 1").run(nowStamp());
    });
    res.json(buildBootstrapPayload(db));
  });

  /* ---- API 404 ---- */
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
  });

  /* ---- Static frontend serving in production ---- */
  const distDir = path.join(process.cwd(), "dist");
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  /* ---- Error handler ---- */
  app.use((err, _req, res, _next) => {
    console.error("[CRM API Error]", err);
    res.status(500).json({ error: "Internal server error" });
  });

  return { app, db };
}

/* ---- Direct execution entrypoint ---- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const port = Number(process.env.PORT) || 4000;
  const { app, db } = createApp();
  const server = app.listen(port, () => {
    console.log(`Nexford Technologies CRM API running at http://localhost:${port}`);
    console.log(`SQLite database: ${defaultDbPath()}`);
  });
  process.on("SIGINT", () => {
    server.close();
    db.close();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
