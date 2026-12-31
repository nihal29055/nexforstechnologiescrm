import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { currentMonthLabel, nowStamp } from "./helpers.js";

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('owner','admin','member')),
  title TEXT NOT NULL DEFAULT 'Sales',
  password_hash TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#047857',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  brand_name TEXT NOT NULL,
  brand_mark TEXT NOT NULL,
  target_label TEXT NOT NULL,
  monthly_target INTEGER NOT NULL DEFAULT 0,
  default_tax_pct REAL NOT NULL DEFAULT 0,
  default_terms TEXT NOT NULL DEFAULT '',
  next_quote_seq INTEGER NOT NULL DEFAULT 1001,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  biz TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  req TEXT NOT NULL,
  cat TEXT NOT NULL DEFAULT 'Website',
  budget INTEGER NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'New' CHECK(stage IN ('New','Called','Interested','Quotation Sent','Negotiation','Won','Lost')),
  source TEXT NOT NULL DEFAULT 'Manual entry',
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  follow_date TEXT NOT NULL DEFAULT '',
  follow_time TEXT NOT NULL DEFAULT '',
  follow_done INTEGER NOT NULL DEFAULT 0,
  follow_reason TEXT NOT NULL DEFAULT '',
  won_at TEXT NOT NULL DEFAULT '',
  lost_reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lead_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL DEFAULT 'System',
  type TEXT NOT NULL DEFAULT 'note',
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  q_no TEXT NOT NULL UNIQUE,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Sent','Viewed','Negotiating','Accepted','Rejected')),
  sent_date TEXT NOT NULL DEFAULT '',
  valid_till TEXT NOT NULL DEFAULT '',
  discount INTEGER NOT NULL DEFAULT 0,
  tax_pct REAL NOT NULL DEFAULT 0,
  subtotal INTEGER NOT NULL DEFAULT 0,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 1,
  rate REAL NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Onboarding' CHECK(status IN ('Onboarding','In Progress','Review','On Hold','Completed')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK(progress >= 0 AND progress <= 100),
  kickoff_date TEXT NOT NULL DEFAULT '',
  due_date TEXT NOT NULL DEFAULT '',
  amount_paid INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK(amount > 0),
  method TEXT NOT NULL DEFAULT 'UPI',
  reference TEXT NOT NULL DEFAULT '',
  paid_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_follow_date ON leads(follow_date);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads(assigned_to);
CREATE INDEX IF NOT EXISTS idx_notes_lead_id ON lead_notes(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotes_lead_id ON quotations(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotations(status);
CREATE INDEX IF NOT EXISTS idx_quote_items_qid ON quotation_items(quotation_id);
CREATE INDEX IF NOT EXISTS idx_payments_lead_id ON payments(lead_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
`;

export function withTransaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch (_) {}
    throw err;
  }
}

export function createDatabase(dbPath) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);

  // Clean up expired sessions on startup
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());

  // Initialize neutral empty workspace settings row (no sample records or default users)
  const settingsRow = db.prepare("SELECT id FROM settings WHERE id = 1").get();
  if (!settingsRow) {
    db.prepare(
      `INSERT INTO settings (id, brand_name, brand_mark, target_label, monthly_target, default_tax_pct, default_terms, next_quote_seq, updated_at)
       VALUES (1, ?, ?, ?, 0, 0, '', 1001, ?)`
    ).run("Nexford Technologies", "NF", currentMonthLabel(), nowStamp());
  }

  return db;
}

export function defaultDbPath() {
  return process.env.CRM_DB_PATH || path.join(process.cwd(), "server", "data", "crm.db");
}
