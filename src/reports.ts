import type { BootstrapPayload, Category, Lead, Quotation, ReportsPayload, User } from "./types";
import { ACTIVE_STAGES, ALL_STAGES, pad2, primaryQuoteForLead } from "./utils";

function effectiveValue(lead: Lead, quotations: Quotation[]): number {
  const q = primaryQuoteForLead(quotations, lead.id);
  if (lead.stage === "Won" && q) return q.total;
  return lead.budget || (q ? q.total : 0);
}

export function buildReports(data: BootstrapPayload): ReportsPayload {
  const { leads, quotations, users, settings } = data;
  const totalLeads = leads.length;
  const wonLeads = leads.filter((l) => l.stage === "Won");
  const lostLeads = leads.filter((l) => l.stage === "Lost");
  const openLeads = leads.filter((l) => l.stage !== "Won" && l.stage !== "Lost");
  const closedCount = wonLeads.length + lostLeads.length;
  const winRate =
    closedCount > 0
      ? Math.round((wonLeads.length / closedCount) * 100)
      : totalLeads > 0
        ? Math.round((wonLeads.length / totalLeads) * 100)
        : 0;
  const totalWonRevenue = wonLeads.reduce((s, l) => s + effectiveValue(l, quotations), 0);
  const avgDealSize = wonLeads.length ? Math.round(totalWonRevenue / wonLeads.length) : 0;
  const openPipelineValue = openLeads.reduce((s, l) => s + l.budget, 0);

  const stageBreakdown = ALL_STAGES.map((stage) => {
    const items = leads.filter((l) => l.stage === stage);
    return { stage, count: items.length, value: items.reduce((s, l) => s + effectiveValue(l, quotations), 0) };
  });

  const stageRank = new Map(ACTIVE_STAGES.map((s, i) => [s, i]));
  const funnel = ACTIVE_STAGES.map((stage, idx) => {
    const reached = leads.filter((l) => l.stage !== "Lost" && (stageRank.get(l.stage as (typeof ACTIVE_STAGES)[number]) ?? -1) >= idx).length;
    return { stage, count: reached, pct: totalLeads > 0 ? Math.round((reached / totalLeads) * 100) : 0 };
  });

  const sourceMap = new Map<
    string,
    { source: string; leads: number; won: number; lost: number; pipelineValue: number; wonValue: number }
  >();
  for (const l of leads) {
    const key = l.source || "Direct";
    if (!sourceMap.has(key)) {
      sourceMap.set(key, { source: key, leads: 0, won: 0, lost: 0, pipelineValue: 0, wonValue: 0 });
    }
    const entry = sourceMap.get(key)!;
    entry.leads++;
    if (l.stage === "Won") {
      entry.won++;
      entry.wonValue += effectiveValue(l, quotations);
    } else if (l.stage === "Lost") {
      entry.lost++;
    } else {
      entry.pipelineValue += l.budget;
    }
  }
  const bySource = Array.from(sourceMap.values())
    .map((s) => ({ ...s, conversionRate: s.leads ? Math.round((s.won / s.leads) * 100) : 0 }))
    .sort((a, b) => b.wonValue - a.wonValue || b.leads - a.leads);

  const catMap = new Map<Category, { cat: Category; leads: number; won: number; pipelineValue: number; wonValue: number }>();
  for (const l of leads) {
    if (!catMap.has(l.cat)) {
      catMap.set(l.cat, { cat: l.cat, leads: 0, won: 0, pipelineValue: 0, wonValue: 0 });
    }
    const entry = catMap.get(l.cat)!;
    entry.leads++;
    if (l.stage === "Won") {
      entry.won++;
      entry.wonValue += effectiveValue(l, quotations);
    } else if (l.stage !== "Lost") {
      entry.pipelineValue += l.budget;
    }
  }
  const byCategory = Array.from(catMap.values()).sort(
    (a, b) => b.wonValue + b.pipelineValue - (a.wonValue + a.pipelineValue)
  );

  const monthly: ReportsPayload["monthly"] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    const wonInMonth = wonLeads.filter((l) => (l.wonAt || l.updatedAt || "").slice(0, 7) === key);
    const createdInMonth = leads.filter((l) => (l.createdAt || "").slice(0, 7) === key).length;
    monthly.push({
      month: key,
      label,
      revenue: wonInMonth.reduce((s, l) => s + effectiveValue(l, quotations), 0),
      deals: wonInMonth.length,
      newLeads: createdInMonth,
    });
  }

  const team = users
    .map((u: User) => {
      const assigned = leads.filter((l) => l.assignedTo === u.id);
      const won = assigned.filter((l) => l.stage === "Won");
      const open = assigned.filter((l) => l.stage !== "Won" && l.stage !== "Lost");
      return {
        userId: u.id,
        name: u.name,
        role: u.role,
        avatarColor: u.avatarColor,
        leads: assigned.length,
        openDeals: open.length,
        wonDeals: won.length,
        pipelineValue: open.reduce((s, l) => s + l.budget, 0),
        wonValue: won.reduce((s, l) => s + effectiveValue(l, quotations), 0),
      };
    })
    .sort((a, b) => b.wonValue - a.wonValue || b.leads - a.leads);

  const collected = wonLeads.reduce((s, l) => s + (l.project?.amountPaid || 0), 0);
  const currentPrefix = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  const currentMonthRevenue = wonLeads
    .filter((l) => (l.wonAt || l.updatedAt || "").slice(0, 7) === currentPrefix)
    .reduce((s, l) => s + effectiveValue(l, quotations), 0);

  return {
    summary: {
      totalLeads,
      openLeads: openLeads.length,
      wonDeals: wonLeads.length,
      lostDeals: lostLeads.length,
      winRate,
      avgDealSize,
      totalWonRevenue,
      collected,
      outstanding: Math.max(0, totalWonRevenue - collected),
      openPipelineValue,
      currentMonthRevenue,
      monthlyTarget: settings.monthlyTarget,
      totalQuotes: quotations.length,
      acceptedQuotes: quotations.filter((q) => q.status === "Accepted").length,
    },
    stageBreakdown,
    funnel,
    bySource,
    byCategory,
    monthly,
    team,
  };
}
