import { ACTIVE_STAGES, ALL_STAGES, currentMonthPrefix } from "./helpers.js";

export function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.title,
    avatarColor: row.avatar_color,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

export function serializeSettings(row) {
  return {
    brandName: row.brand_name,
    brandMark: row.brand_mark,
    targetLabel: row.target_label,
    monthlyTarget: Number(row.monthly_target) || 0,
    defaultTaxPct: Number(row.default_tax_pct) || 0,
    defaultTerms: row.default_terms || "",
    nextQuoteSeq: Number(row.next_quote_seq) || 1001,
    updatedAt: row.updated_at,
  };
}

export function serializeNote(row) {
  return {
    id: row.id,
    leadId: row.lead_id,
    authorId: row.author_id,
    authorName: row.author_name,
    type: row.type,
    text: row.text,
    ts: row.created_at,
  };
}

export function serializeProject(row) {
  if (!row) return null;
  return {
    id: row.id,
    leadId: row.lead_id,
    name: row.name,
    status: row.status,
    progress: Number(row.progress) || 0,
    kickoffDate: row.kickoff_date || "",
    dueDate: row.due_date || "",
    amountPaid: Number(row.amount_paid) || 0,
    summary: row.summary || "",
    updatedAt: row.updated_at,
  };
}

export function serializePayment(row) {
  return {
    id: row.id,
    leadId: row.lead_id,
    amount: Number(row.amount) || 0,
    method: row.method,
    reference: row.reference || "",
    paidDate: row.paid_date,
    note: row.note || "",
    createdAt: row.created_at,
  };
}

export function serializeQuotation(row, items = []) {
  return {
    id: row.id,
    qNo: row.q_no,
    leadId: row.lead_id,
    title: row.title,
    status: row.status,
    sentDate: row.sent_date || "",
    validTill: row.valid_till || "",
    discount: Number(row.discount) || 0,
    taxPct: Number(row.tax_pct) || 0,
    subtotal: Number(row.subtotal) || 0,
    taxAmount: Number(row.tax_amount) || 0,
    total: Number(row.total) || 0,
    notes: row.notes || "",
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.map((it) => ({
      id: it.id,
      desc: it.description,
      qty: Number(it.qty) || 1,
      rate: Number(it.rate) || 0,
      amount: Number(it.amount) || 0,
    })),
  };
}

export function serializeLead(row, { notes = [], project = null, payments = [] } = {}) {
  return {
    id: row.id,
    name: row.name,
    biz: row.biz,
    phone: row.phone || "",
    email: row.email || "",
    req: row.req,
    cat: row.cat,
    budget: Number(row.budget) || 0,
    stage: row.stage,
    source: row.source || "Manual entry",
    assignedTo: row.assigned_to || null,
    followDate: row.follow_date || "",
    followTime: row.follow_time || "",
    followDone: Boolean(row.follow_done),
    followReason: row.follow_reason || "",
    wonAt: row.won_at || "",
    lostReason: row.lost_reason || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    notes,
    project,
    payments,
  };
}

export function loadFullQuotations(db) {
  const quoteRows = db.prepare("SELECT * FROM quotations ORDER BY id DESC").all();
  const itemRows = db.prepare("SELECT * FROM quotation_items ORDER BY sort_order ASC, id ASC").all();
  const itemsByQuote = new Map();
  for (const it of itemRows) {
    if (!itemsByQuote.has(it.quotation_id)) itemsByQuote.set(it.quotation_id, []);
    itemsByQuote.get(it.quotation_id).push(it);
  }
  return quoteRows.map((q) => serializeQuotation(q, itemsByQuote.get(q.id) || []));
}

export function loadFullLeads(db) {
  const leadRows = db.prepare("SELECT * FROM leads ORDER BY created_at DESC, id DESC").all();
  const noteRows = db.prepare("SELECT * FROM lead_notes ORDER BY created_at DESC, id DESC").all();
  const projRows = db.prepare("SELECT * FROM projects").all();
  const payRows = db.prepare("SELECT * FROM payments ORDER BY paid_date DESC, id DESC").all();

  const notesByLead = new Map();
  for (const n of noteRows) {
    if (!notesByLead.has(n.lead_id)) notesByLead.set(n.lead_id, []);
    notesByLead.get(n.lead_id).push(serializeNote(n));
  }
  const projByLead = new Map();
  for (const p of projRows) projByLead.set(p.lead_id, serializeProject(p));
  const payByLead = new Map();
  for (const p of payRows) {
    if (!payByLead.has(p.lead_id)) payByLead.set(p.lead_id, []);
    payByLead.get(p.lead_id).push(serializePayment(p));
  }

  return leadRows.map((row) =>
    serializeLead(row, {
      notes: notesByLead.get(row.id) || [],
      project: projByLead.get(row.id) || null,
      payments: payByLead.get(row.id) || [],
    })
  );
}

export function buildBootstrapPayload(db) {
  const settings = serializeSettings(db.prepare("SELECT * FROM settings WHERE id = 1").get());
  const users = db.prepare("SELECT * FROM users ORDER BY id ASC").all().map(serializeUser);
  const leads = loadFullLeads(db);
  const quotations = loadFullQuotations(db);
  return { settings, users, leads, quotations };
}

export function buildReportsPayload(db) {
  const leads = loadFullLeads(db);
  const quotations = loadFullQuotations(db);
  const users = db.prepare("SELECT * FROM users ORDER BY id ASC").all().map(serializeUser);
  const settings = serializeSettings(db.prepare("SELECT * FROM settings WHERE id = 1").get());

  const quoteByLead = new Map();
  for (const q of quotations) {
    const cur = quoteByLead.get(q.leadId);
    if (q.status === "Accepted") {
      quoteByLead.set(q.leadId, q);
    } else if (!cur || (cur.status !== "Accepted" && q.status !== "Rejected" && q.id > cur.id)) {
      quoteByLead.set(q.leadId, q);
    }
  }

  function effectiveDealValue(l) {
    const q = quoteByLead.get(l.id);
    if (l.stage === "Won" && q) return q.total;
    return l.budget || (q ? q.total : 0);
  }

  const totalLeads = leads.length;
  const wonLeads = leads.filter((l) => l.stage === "Won");
  const lostLeads = leads.filter((l) => l.stage === "Lost");
  const openLeads = leads.filter((l) => l.stage !== "Won" && l.stage !== "Lost");
  const closedCount = wonLeads.length + lostLeads.length;
  const winRate = closedCount > 0 ? Math.round((wonLeads.length / closedCount) * 100) : totalLeads > 0 ? Math.round((wonLeads.length / totalLeads) * 100) : 0;
  const totalWonRevenue = wonLeads.reduce((s, l) => s + effectiveDealValue(l), 0);
  const avgDealSize = wonLeads.length ? Math.round(totalWonRevenue / wonLeads.length) : 0;
  const openPipelineValue = openLeads.reduce((s, l) => s + l.budget, 0);

  // Stage counts & cumulative funnel
  const stageBreakdown = ALL_STAGES.map((stage) => {
    const items = leads.filter((l) => l.stage === stage);
    const value = items.reduce((s, l) => s + effectiveDealValue(l), 0);
    return { stage, count: items.length, value };
  });

  const stageRank = new Map(ACTIVE_STAGES.map((s, i) => [s, i]));
  const funnel = ACTIVE_STAGES.map((stage, idx) => {
    const reached = leads.filter((l) => l.stage !== "Lost" && (stageRank.get(l.stage) ?? -1) >= idx).length;
    const pct = totalLeads > 0 ? Math.round((reached / totalLeads) * 100) : 0;
    return { stage, count: reached, pct };
  });

  // Source performance
  const sourceMap = new Map();
  for (const l of leads) {
    const key = l.source || "Direct";
    if (!sourceMap.has(key)) sourceMap.set(key, { source: key, leads: 0, won: 0, lost: 0, pipelineValue: 0, wonValue: 0 });
    const entry = sourceMap.get(key);
    entry.leads++;
    if (l.stage === "Won") {
      entry.won++;
      entry.wonValue += effectiveDealValue(l);
    } else if (l.stage === "Lost") {
      entry.lost++;
    } else {
      entry.pipelineValue += l.budget;
    }
  }
  const bySource = Array.from(sourceMap.values())
    .map((s) => ({ ...s, conversionRate: s.leads ? Math.round((s.won / s.leads) * 100) : 0 }))
    .sort((a, b) => b.wonValue - a.wonValue || b.leads - a.leads);

  // Category performance
  const catMap = new Map();
  for (const l of leads) {
    const key = l.cat || "Other";
    if (!catMap.has(key)) catMap.set(key, { cat: key, leads: 0, won: 0, pipelineValue: 0, wonValue: 0 });
    const entry = catMap.get(key);
    entry.leads++;
    if (l.stage === "Won") {
      entry.won++;
      entry.wonValue += effectiveDealValue(l);
    } else if (l.stage !== "Lost") {
      entry.pipelineValue += l.budget;
    }
  }
  const byCategory = Array.from(catMap.values()).sort((a, b) => (b.wonValue + b.pipelineValue) - (a.wonValue + a.pipelineValue));

  // Monthly won revenue (last 6 months)
  const monthly = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    const wonInMonth = wonLeads.filter((l) => (l.wonAt || l.updatedAt || "").slice(0, 7) === key);
    const createdInMonth = leads.filter((l) => (l.createdAt || "").slice(0, 7) === key).length;
    const revenue = wonInMonth.reduce((s, l) => s + effectiveDealValue(l), 0);
    monthly.push({ month: key, label, revenue, deals: wonInMonth.length, newLeads: createdInMonth });
  }

  // Team leaderboard
  const team = users.map((u) => {
    const assigned = leads.filter((l) => l.assignedTo === u.id);
    const won = assigned.filter((l) => l.stage === "Won");
    const revenue = won.reduce((s, l) => s + effectiveDealValue(l), 0);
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
      wonValue: revenue,
    };
  }).sort((a, b) => b.wonValue - a.wonValue || b.leads - a.leads);

  const collected = wonLeads.reduce((s, l) => s + (l.project ? l.project.amountPaid : 0), 0);
  const currentPrefix = currentMonthPrefix();
  const currentMonthRevenue = wonLeads
    .filter((l) => (l.wonAt || l.updatedAt || "").slice(0, 7) === currentPrefix)
    .reduce((s, l) => s + effectiveDealValue(l), 0);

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
