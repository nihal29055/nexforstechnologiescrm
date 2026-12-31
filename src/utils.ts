import type {
  ActiveStage,
  Category,
  FollowState,
  Lead,
  PaymentMethod,
  ProjectStatus,
  QuoteItem,
  QuoteStatus,
  Quotation,
  Stage,
} from "./types";

export const ACTIVE_STAGES: ActiveStage[] = ["New", "Called", "Interested", "Quotation Sent", "Negotiation", "Won"];
export const ALL_STAGES: Stage[] = [...ACTIVE_STAGES, "Lost"];
export const CATEGORIES: Category[] = ["Website", "Ads", "Social", "E-commerce", "Other"];
export const QUOTE_STATUSES: QuoteStatus[] = ["Draft", "Sent", "Viewed", "Negotiating", "Accepted", "Rejected"];
export const PROJECT_STATUSES: ProjectStatus[] = ["Onboarding", "In Progress", "Review", "On Hold", "Completed"];
export const PAYMENT_METHODS: PaymentMethod[] = ["UPI", "Bank Transfer", "Cash", "Card", "Cheque", "Other"];
export const AV_COLORS = ["#047857", "#0d9488", "#0284c7", "#b45309", "#1d4ed8", "#6d28d9", "#c2410c", "#be185d"];

export const STAGE_STYLE: Record<Stage, { dot: string; bg: string; fg: string }> = {
  New: { dot: "#175cd3", bg: "var(--blue-soft)", fg: "var(--blue)" },
  Called: { dot: "#6941c6", bg: "var(--violet-soft)", fg: "var(--violet)" },
  Interested: { dot: "#dc6803", bg: "var(--amber-soft)", fg: "var(--amber)" },
  "Quotation Sent": { dot: "#0e7490", bg: "var(--cyan-soft)", fg: "var(--cyan)" },
  Negotiation: { dot: "#ea580c", bg: "var(--orange-soft)", fg: "var(--orange)" },
  Won: { dot: "#067647", bg: "var(--green-soft)", fg: "var(--green)" },
  Lost: { dot: "#667085", bg: "var(--slate-soft)", fg: "var(--slate)" },
};

export const QUOTE_STYLE: Record<QuoteStatus, { bg: string; fg: string }> = {
  Draft: { bg: "var(--slate-soft)", fg: "var(--slate)" },
  Sent: { bg: "var(--blue-soft)", fg: "var(--blue)" },
  Viewed: { bg: "var(--cyan-soft)", fg: "var(--cyan)" },
  Negotiating: { bg: "var(--orange-soft)", fg: "var(--orange)" },
  Accepted: { bg: "var(--green-soft)", fg: "var(--green)" },
  Rejected: { bg: "var(--rose-soft)", fg: "var(--rose)" },
};

export const PROJECT_STYLE: Record<ProjectStatus, { bg: string; fg: string }> = {
  Onboarding: { bg: "var(--blue-soft)", fg: "var(--blue)" },
  "In Progress": { bg: "var(--accent-soft)", fg: "var(--accent-ink)" },
  Review: { bg: "var(--amber-soft)", fg: "var(--amber)" },
  "On Hold": { bg: "var(--slate-soft)", fg: "var(--slate)" },
  Completed: { bg: "var(--green-soft)", fg: "var(--green)" },
};

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toLocalISODate(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayStr(): string {
  return toLocalISODate(new Date());
}

export function addDaysStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalISODate(d);
}

export function parseLocalDate(iso: string): Date | null {
  if (!iso) return null;
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return null;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function formatShortDate(iso: string): string {
  const dt = parseLocalDate(iso);
  if (!dt) return "";
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function formatLongDate(iso: string): string {
  const dt = parseLocalDate(iso);
  if (!dt) return "—";
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatTime12(hhmm: string): string {
  if (!hhmm) return "";
  const parts = hhmm.split(":");
  if (parts.length < 2) return hhmm;
  let h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${pad2(m)} ${ap}`;
}

export function timeToMins(hhmm: string): number {
  if (!hhmm) return 23 * 60 + 59;
  const parts = hhmm.split(":");
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 23 * 60 + 59;
  return h * 60 + m;
}

export function formatNoteTs(ts: string): string {
  if (!ts) return "";
  const datePart = ts.slice(0, 10);
  const timePart = ts.length >= 16 ? ts.slice(11, 16) : "";
  const dayLabel = datePart === todayStr() ? "Today" : datePart === addDaysStr(-1) ? "Yesterday" : formatShortDate(datePart);
  return timePart ? `${dayLabel}, ${formatTime12(timePart)}` : dayLabel;
}

export function formatRelativeTime(iso: string): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return formatShortDate(iso);
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function inCurrentMonth(iso: string): boolean {
  if (!iso) return false;
  const now = new Date();
  return iso.slice(0, 7) === `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function isWithinDays(iso: string, days: number): boolean {
  const dt = parseLocalDate(iso);
  if (!dt) return false;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - days);
  return dt >= cutoff;
}

export function inr(n: number): string {
  return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
}

export function inrShort(n: number): string {
  const num = Number(n) || 0;
  if (num >= 10000000) return "₹" + (num / 10000000).toFixed(num % 10000000 ? 2 : 1).replace(/0+$/, "").replace(/\.$/, "") + "Cr";
  if (num >= 100000) return "₹" + (num / 100000).toFixed(num % 100000 ? 2 : 1).replace(/0+$/, "").replace(/\.$/, "") + "L";
  if (num >= 1000) return "₹" + Math.round(num / 1000) + "k";
  return "₹" + Math.round(num);
}

export function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || "")
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

export function avColor(id: number): string {
  return AV_COLORS[Math.abs(id || 1) % AV_COLORS.length];
}

export function isMaskedPhone(phone: string): boolean {
  return /[•*]/.test(phone || "");
}

export function sanitizePhoneForTel(phone: string): string | null {
  if (!phone || isMaskedPhone(phone)) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return (phone.trim().startsWith("+") ? "+" : "") + digits;
}

export function sanitizePhoneForWA(phone: string): string | null {
  if (!phone || isMaskedPhone(phone)) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

export function calcQuoteTotals(items: QuoteItem[], discount = 0, taxPct = 0) {
  const subtotal = Math.round(items.reduce((sum, it) => sum + Math.max(0, Number(it.qty) || 0) * Math.max(0, Number(it.rate) || 0), 0));
  const cleanDiscount = Math.min(subtotal, Math.max(0, Math.round(Number(discount) || 0)));
  const taxable = Math.max(0, subtotal - cleanDiscount);
  const cleanTaxPct = Math.max(0, Math.min(100, Number(taxPct) || 0));
  const taxAmount = Math.round((taxable * cleanTaxPct) / 100);
  const total = Math.round(taxable + taxAmount);
  return { subtotal, discount: cleanDiscount, taxPct: cleanTaxPct, taxAmount, total };
}

export function followState(l: Lead): FollowState {
  if (l.stage === "Won") {
    const ko = l.project?.kickoffDate ? `Kickoff ${formatShortDate(l.project.kickoffDate)}` : "Won";
    return { bucket: "done", label: ko, dateText: ko, timeText: l.project?.kickoffDate ? formatShortDate(l.project.kickoffDate) : "Won" };
  }
  if (l.stage === "Lost") {
    return { bucket: "none", label: "Closed lost", dateText: "Lost", timeText: "—" };
  }
  if (l.followDone) {
    return {
      bucket: "done",
      label: "Completed",
      dateText: l.followDate ? formatShortDate(l.followDate) : "Done",
      timeText: l.followTime ? formatTime12(l.followTime) : "Done",
    };
  }
  if (!l.followDate) {
    return { bucket: "none", label: "No follow-up", dateText: "Unscheduled", timeText: "—" };
  }
  const today = todayStr();
  const tom = addDaysStr(1);
  const yest = addDaysStr(-1);
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const timeText = l.followTime ? formatTime12(l.followTime) : "Anytime";
  const dLabel = l.followDate === today ? "Today" : l.followDate === tom ? "Tomorrow" : l.followDate === yest ? "Yesterday" : formatShortDate(l.followDate);
  const label = l.followTime ? `${dLabel}, ${timeText}` : dLabel;

  if (l.followDate < today || (l.followDate === today && l.followTime && timeToMins(l.followTime) < nowMins)) {
    return { bucket: "overdue", label, dateText: dLabel, timeText };
  }
  if (l.followDate === today) return { bucket: "today", label, dateText: "Today", timeText };
  if (l.followDate === tom) return { bucket: "tomorrow", label, dateText: "Tomorrow", timeText };
  return { bucket: "upcoming", label, dateText: formatShortDate(l.followDate), timeText };
}

export function isQuoteExpired(q: Quotation): boolean {
  if (!q.validTill || q.status === "Accepted" || q.status === "Rejected") return false;
  return q.validTill < todayStr();
}

export function isQuoteExpiringSoon(q: Quotation): boolean {
  if (!q.validTill || q.status === "Accepted" || q.status === "Rejected" || q.status === "Draft") return false;
  return q.validTill >= todayStr() && q.validTill <= addDaysStr(3);
}

export function primaryQuoteForLead(quotations: Quotation[], leadId: number): Quotation | null {
  const qs = quotations.filter((q) => q.leadId === leadId).sort((a, b) => b.id - a.id);
  if (!qs.length) return null;
  return qs.find((q) => q.status === "Accepted") || qs.find((q) => q.status !== "Rejected") || qs[0];
}

export function effectiveDealValue(lead: Lead, quotations: Quotation[]): number {
  const q = primaryQuoteForLead(quotations, lead.id);
  if (lead.stage === "Won" && q) return q.total;
  return lead.budget || (q ? q.total : 0);
}

export function buildQuotePlainText(q: Quotation, lead: Lead | undefined, brandName: string): string {
  const lines = [
    `${brandName} — Quotation ${q.qNo}`,
    `For: ${lead ? `${lead.name} (${lead.biz})` : "Client"}`,
    `Proposal: ${q.title}`,
    `Valid till: ${formatLongDate(q.validTill)}`,
    "",
    "Items:",
    ...q.items.map((it, i) => `${i + 1}. ${it.desc} — ${it.qty} × ${inr(it.rate)} = ${inr(Math.round(it.qty * it.rate))}`),
    "",
  ];
  if (q.discount) lines.push(`Discount: -${inr(q.discount)}`);
  if (q.taxPct) lines.push(`GST (${q.taxPct}%): ${inr(q.taxAmount)}`);
  lines.push(`Total: ${inr(q.total)}`);
  if (q.notes) lines.push(`\n${q.notes}`);
  return lines.join("\n");
}
