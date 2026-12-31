import type { BootstrapPayload, Lead, Quotation, User } from "./types";
import { primaryQuoteForLead, todayStr } from "./utils";

function csvCell(v: unknown): string {
  let s = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

export function downloadLeadsCsv(leads: Lead[], quotations: Quotation[], users: User[]) {
  const userMap = new Map(users.map((u) => [u.id, u.name]));
  const header = [
    "ID", "Name", "Business", "Phone", "Email", "Category", "Requirement", "Source",
    "Owner", "Budget (INR)", "Stage", "Follow-up Date", "Follow-up Time", "Follow-up Done",
    "Follow-up Reason", "Latest Quote (INR)", "Won Date", "Lost Reason", "Created At",
  ];
  const lines = [header.map(csvCell).join(",")];
  for (const l of leads) {
    const q = primaryQuoteForLead(quotations, l.id);
    lines.push(
      [
        l.id, l.name, l.biz, l.phone, l.email, l.cat, l.req, l.source,
        l.assignedTo ? userMap.get(l.assignedTo) || "" : "",
        l.budget, l.stage, l.followDate, l.followTime, l.followDone ? "Yes" : "No",
        l.followReason, q ? q.total : "", l.wonAt, l.lostReason, l.createdAt,
      ]
        .map(csvCell)
        .join(",")
    );
  }
  triggerDownload(`crm-leads-${todayStr()}.csv`, "\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8");
}

export function downloadJsonBackup(data: BootstrapPayload) {
  const payload = { version: 2, exportedAt: new Date().toISOString(), ...data };
  triggerDownload(`crm-backup-${todayStr()}.json`, JSON.stringify(payload, null, 2), "application/json");
}
