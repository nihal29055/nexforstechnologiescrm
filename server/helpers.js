import crypto from "node:crypto";

export const ACTIVE_STAGES = ["New", "Called", "Interested", "Quotation Sent", "Negotiation", "Won"];
export const ALL_STAGES = [...ACTIVE_STAGES, "Lost"];
export const QUOTE_STATUSES = ["Draft", "Sent", "Viewed", "Negotiating", "Accepted", "Rejected"];
export const PROJECT_STATUSES = ["Onboarding", "In Progress", "Review", "On Hold", "Completed"];
export const NOTE_TYPES = ["note", "call", "whatsapp", "meeting", "stage", "quote", "followup", "system"];
export const CATEGORIES = ["Website", "Ads", "Social", "E-commerce", "Other"];
export const PAYMENT_METHODS = ["UPI", "Bank Transfer", "Cash", "Card", "Cheque", "Other"];
export const AV_COLORS = ["#047857", "#0d9488", "#0284c7", "#b45309", "#1d4ed8", "#6d28d9", "#c2410c", "#be185d"];

export const SESSION_COOKIE_NAME = "crm_session";
export const SESSION_TTL_DAYS = 14;

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function toLocalISODate(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayStr() {
  return toLocalISODate(new Date());
}

export function addDaysStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalISODate(d);
}

export function nowStamp() {
  const d = new Date();
  return `${toLocalISODate(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function currentMonthLabel() {
  return `${new Date().toLocaleDateString("en-IN", { month: "long" })} target`;
}

export function currentMonthPrefix() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function setSessionCookie(res, token, req) {
  const maxAge = SESSION_TTL_DAYS * 24 * 60 * 60;
  const isSecure = req?.secure || req?.headers?.["x-forwarded-proto"] === "https";
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    `Path=/`,
    `HttpOnly`,
    `SameSite=Lax`,
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function calcQuoteTotals(items, discount = 0, taxPct = 0) {
  const cleanItems = (Array.isArray(items) ? items : []).map((it, idx) => {
    const qty = Math.max(0.5, Number(it.qty) || 1);
    const rate = Math.max(0, Number(it.rate) || 0);
    const amount = Math.round(qty * rate);
    return {
      sort_order: idx,
      description: String(it.description || it.desc || "").trim(),
      qty,
      rate,
      amount,
    };
  }).filter((it) => it.description.length > 0);

  const subtotal = Math.round(cleanItems.reduce((sum, it) => sum + it.amount, 0));
  const cleanDiscount = Math.min(subtotal, Math.max(0, Math.round(Number(discount) || 0)));
  const taxable = Math.max(0, subtotal - cleanDiscount);
  const cleanTaxPct = Math.max(0, Math.min(100, Number(taxPct) || 0));
  const taxAmount = Math.round((taxable * cleanTaxPct) / 100);
  const total = Math.round(taxable + taxAmount);

  return { items: cleanItems, subtotal, discount: cleanDiscount, taxPct: cleanTaxPct, taxAmount, total };
}

export function csvCell(v) {
  let s = String(v == null ? "" : v);
  // Protect against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function inr(n) {
  return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
}
