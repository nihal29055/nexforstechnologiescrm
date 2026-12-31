import { supabase } from "./supabase";
import type {
  AppNotification,
  AuthMeResponse,
  BootstrapPayload,
  Category,
  Lead,
  LeadNote,
  NoteType,
  NotificationCategory,
  Payment,
  PaymentMethod,
  Project,
  ProjectStatus,
  QuoteItem,
  QuoteStatus,
  Quotation,
  Settings,
  Stage,
  User,
  ViewName,
} from "./types";
import { addDaysStr, calcQuoteTotals, inr, todayStr } from "./utils";

/* ---------------- row mappers ---------------- */
interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
  title: string;
  avatar_color: string;
  is_active: boolean;
  created_at: string;
}

interface SettingsRow {
  id: number;
  brand_name: string;
  brand_mark: string;
  target_label: string;
  monthly_target: number;
  default_tax_pct: number;
  default_terms: string;
  next_quote_seq: number;
  updated_at: string;
}

interface LeadRow {
  id: number;
  name: string;
  biz: string;
  phone: string;
  email: string;
  req: string;
  cat: Category;
  budget: number;
  stage: Stage;
  source: string;
  assigned_to: string | null;
  follow_date: string | null;
  follow_time: string;
  follow_done: boolean;
  follow_reason: string;
  won_at: string | null;
  lost_reason: string;
  created_at: string;
  updated_at: string;
}

interface NoteRow {
  id: number;
  lead_id: number;
  author_id: string | null;
  author_name: string;
  type: NoteType;
  text: string;
  created_at: string;
}

interface ProjectRow {
  id: number;
  lead_id: number;
  name: string;
  status: ProjectStatus;
  progress: number;
  kickoff_date: string | null;
  due_date: string | null;
  amount_paid: number;
  summary: string;
  updated_at: string;
}

interface PaymentRow {
  id: number;
  lead_id: number;
  amount: number;
  method: PaymentMethod;
  reference: string;
  paid_date: string;
  note: string;
  created_at: string;
}

interface QuoteRow {
  id: number;
  q_no: string;
  lead_id: number;
  title: string;
  status: QuoteStatus;
  sent_date: string | null;
  valid_till: string | null;
  discount: number;
  tax_pct: number;
  subtotal: number;
  tax_amount: number;
  total: number;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

interface QuoteItemRow {
  id: number;
  quotation_id: number;
  sort_order: number;
  description: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface NotificationRow {
  id: number;
  recipient_id: string;
  actor_id: string | null;
  actor_name: string;
  event_type: string;
  category: NotificationCategory;
  title: string;
  body: string;
  entity_type: string;
  entity_id: number | null;
  target_view: string;
  target_tab: string;
  is_read: boolean;
  created_at: string;
}

const VALID_VIEWS: ViewName[] = ["dashboard", "leads", "followups", "quotations", "clients", "reports", "settings"];

export function mapNotification(r: NotificationRow): AppNotification {
  const view = VALID_VIEWS.includes(r.target_view as ViewName) ? (r.target_view as ViewName) : "dashboard";
  return {
    id: r.id,
    recipientId: r.recipient_id,
    actorId: r.actor_id,
    actorName: r.actor_name || "Team",
    eventType: r.event_type,
    category: r.category,
    title: r.title,
    body: r.body || "",
    entityType: r.entity_type || "",
    entityId: r.entity_id ?? null,
    targetView: view,
    targetTab: r.target_tab || "",
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  };
}

function mapUser(r: ProfileRow): User {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    title: r.title,
    avatarColor: r.avatar_color,
    isActive: r.is_active,
    createdAt: r.created_at,
  };
}

function mapSettings(r: SettingsRow): Settings {
  return {
    brandName: r.brand_name,
    brandMark: r.brand_mark,
    targetLabel: r.target_label,
    monthlyTarget: Number(r.monthly_target) || 0,
    defaultTaxPct: Number(r.default_tax_pct) || 0,
    defaultTerms: r.default_terms || "",
    nextQuoteSeq: Number(r.next_quote_seq) || 1001,
    updatedAt: r.updated_at,
  };
}

function mapNote(r: NoteRow): LeadNote {
  return {
    id: r.id,
    leadId: r.lead_id,
    authorId: r.author_id,
    authorName: r.author_name,
    type: r.type,
    text: r.text,
    ts: r.created_at,
  };
}

function mapProject(r: ProjectRow | null | undefined): Project | null {
  if (!r) return null;
  return {
    id: r.id,
    leadId: r.lead_id,
    name: r.name,
    status: r.status,
    progress: Number(r.progress) || 0,
    kickoffDate: r.kickoff_date || "",
    dueDate: r.due_date || "",
    amountPaid: Number(r.amount_paid) || 0,
    summary: r.summary || "",
    updatedAt: r.updated_at,
  };
}

function mapPayment(r: PaymentRow): Payment {
  return {
    id: r.id,
    leadId: r.lead_id,
    amount: Number(r.amount) || 0,
    method: r.method,
    reference: r.reference || "",
    paidDate: r.paid_date,
    note: r.note || "",
    createdAt: r.created_at,
  };
}

function mapLead(r: LeadRow, notes: LeadNote[], project: Project | null, payments: Payment[]): Lead {
  return {
    id: r.id,
    name: r.name,
    biz: r.biz,
    phone: r.phone || "",
    email: r.email || "",
    req: r.req,
    cat: r.cat,
    budget: Number(r.budget) || 0,
    stage: r.stage,
    source: r.source || "Manual entry",
    assignedTo: r.assigned_to,
    followDate: r.follow_date || "",
    followTime: r.follow_time || "",
    followDone: Boolean(r.follow_done),
    followReason: r.follow_reason || "",
    wonAt: r.won_at || "",
    lostReason: r.lost_reason || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    notes,
    project,
    payments,
  };
}

function mapQuote(r: QuoteRow, items: QuoteItemRow[]): Quotation {
  return {
    id: r.id,
    qNo: r.q_no,
    leadId: r.lead_id,
    title: r.title,
    status: r.status,
    sentDate: r.sent_date || "",
    validTill: r.valid_till || "",
    discount: Number(r.discount) || 0,
    taxPct: Number(r.tax_pct) || 0,
    subtotal: Number(r.subtotal) || 0,
    taxAmount: Number(r.tax_amount) || 0,
    total: Number(r.total) || 0,
    notes: r.notes || "",
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    items: items.map((it) => ({
      id: it.id,
      desc: it.description,
      qty: Number(it.qty) || 1,
      rate: Number(it.rate) || 0,
      amount: Number(it.amount) || 0,
    })),
  };
}

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

async function getCurrentProfile(): Promise<User | null> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userData.user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapUser(data as ProfileRow) : null;
}

async function fetchFullLead(leadId: number): Promise<Lead> {
  const [leadRes, notesRes, projRes, payRes] = await Promise.all([
    supabase.from("leads").select("*").eq("id", leadId).single(),
    supabase.from("lead_notes").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).order("id", { ascending: false }),
    supabase.from("projects").select("*").eq("lead_id", leadId).maybeSingle(),
    supabase.from("payments").select("*").eq("lead_id", leadId).order("paid_date", { ascending: false }).order("id", { ascending: false }),
  ]);
  const leadRow = must(leadRes) as LeadRow;
  const notes = ((notesRes.data as NoteRow[]) || []).map(mapNote);
  const project = mapProject(projRes.data as ProjectRow | null);
  const payments = ((payRes.data as PaymentRow[]) || []).map(mapPayment);
  return mapLead(leadRow, notes, project, payments);
}

async function fetchFullQuote(quoteId: number): Promise<Quotation> {
  const [qRes, itemsRes] = await Promise.all([
    supabase.from("quotations").select("*").eq("id", quoteId).single(),
    supabase.from("quotation_items").select("*").eq("quotation_id", quoteId).order("sort_order", { ascending: true }).order("id", { ascending: true }),
  ]);
  return mapQuote(must(qRes) as QuoteRow, (itemsRes.data as QuoteItemRow[]) || []);
}

async function insertNote(leadId: number, type: NoteType, text: string) {
  const me = await getCurrentProfile();
  const { error } = await supabase.from("lead_notes").insert({
    lead_id: leadId,
    author_id: me?.id ?? null,
    author_name: me?.name ?? "System",
    type,
    text,
  });
  if (error) throw new Error(error.message);
  await supabase.from("leads").update({ updated_at: new Date().toISOString() }).eq("id", leadId);
}

async function ensureProject(leadRow: LeadRow) {
  const { data: existing } = await supabase.from("projects").select("id").eq("lead_id", leadRow.id).maybeSingle();
  if (existing) return;
  const { error } = await supabase.from("projects").insert({
    lead_id: leadRow.id,
    name: leadRow.req || "Client project",
    status: "Onboarding",
    progress: 10,
    kickoff_date: addDaysStr(2),
    due_date: null,
    amount_paid: 0,
    summary: "Project kicked off from Won deal.",
  });
  if (error) throw new Error(error.message);
}

async function applyStageChange(leadRow: LeadRow, newStage: Stage, extraNote = ""): Promise<LeadRow> {
  if (leadRow.stage === newStage) return leadRow;
  const oldStage = leadRow.stage;
  let wonAt = leadRow.won_at;
  let followDone = leadRow.follow_done;
  let lostReason = leadRow.lost_reason || "";

  if (newStage === "Won") {
    if (!wonAt) wonAt = todayStr();
    followDone = true;
    lostReason = "";
  } else if (newStage === "Lost") {
    followDone = true;
    wonAt = null;
    if (extraNote) lostReason = extraNote;
  } else if (oldStage === "Won" || oldStage === "Lost") {
    wonAt = null;
    lostReason = "";
    if (leadRow.follow_date) followDone = false;
  }

  const res = await supabase
    .from("leads")
    .update({
      stage: newStage,
      won_at: wonAt,
      follow_done: followDone,
      lost_reason: lostReason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", leadRow.id)
    .select("*")
    .single();
  const updated = must(res) as LeadRow;
  if (newStage === "Won") await ensureProject(updated);
  await insertNote(leadRow.id, "stage", `Stage changed: ${oldStage} → ${newStage}${extraNote ? ` (${extraNote})` : ""}`);
  return updated;
}

async function syncLeadFromQuote(leadId: number, qNo: string, status: QuoteStatus, total: number) {
  const { data } = await supabase.from("leads").select("*").eq("id", leadId).single();
  const leadRow = data as LeadRow | null;
  if (!leadRow) return;
  if (status === "Accepted") {
    await applyStageChange(leadRow, "Won", `Quotation ${qNo} accepted`);
  } else if (status === "Negotiating" && ["New", "Called", "Interested", "Quotation Sent"].includes(leadRow.stage)) {
    await applyStageChange(leadRow, "Negotiation", `Quotation ${qNo}`);
  } else if ((status === "Sent" || status === "Viewed") && ["New", "Called", "Interested"].includes(leadRow.stage)) {
    await applyStageChange(leadRow, "Quotation Sent", `Quotation ${qNo} · ${inr(total)}`);
  }
}

export const api = {
  async me(): Promise<AuthMeResponse> {
    const { data: sessData } = await supabase.auth.getSession();
    if (!sessData.session) {
      return {
        authenticated: false,
        user: null,
        workspace: { brandName: "Nexford Technologies", brandMark: "NF" },
      };
    }
    const profile = await getCurrentProfile();
    if (!profile) {
      return {
        authenticated: false,
        user: null,
        workspace: { brandName: "Nexford Technologies", brandMark: "NF" },
      };
    }
    let workspace = { brandName: "Nexford Technologies", brandMark: "NF" };
    if (profile.isActive) {
      const { data: s } = await supabase.from("settings").select("brand_name, brand_mark").eq("id", 1).maybeSingle();
      if (s) workspace = { brandName: s.brand_name, brandMark: s.brand_mark };
    }
    return { authenticated: true, user: profile, workspace };
  },

  async login(email: string, password: string): Promise<{ user: User }> {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      if (error.message.toLowerCase().includes("invalid login credentials")) {
        throw new Error("Invalid email or password. If you forgot your password, click Forgot password below.");
      }
      if (error.message.toLowerCase().includes("email not confirmed")) {
        throw new Error("Please confirm your email address first using the link sent to your inbox.");
      }
      throw new Error(error.message);
    }
    const profile = await getCurrentProfile();
    if (!profile) throw new Error("Profile not found. Contact your workspace owner.");
    return { user: profile };
  },

  async signUp(payload: {
    name: string;
    email: string;
    password: string;
    brandName?: string;
    brandMark?: string;
  }): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
    const { data, error } = await supabase.auth.signUp({
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      options: {
        data: { name: payload.name },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) throw new Error(error.message);
    if (!data.session) {
      return { user: null, needsEmailConfirmation: true };
    }
    const profile = await getCurrentProfile();
    if (profile?.role === "owner" && profile.isActive && (payload.brandName || payload.brandMark)) {
      await supabase
        .from("settings")
        .update({
          ...(payload.brandName ? { brand_name: payload.brandName } : {}),
          ...(payload.brandMark ? { brand_mark: payload.brandMark.toUpperCase().slice(0, 3) } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
    }
    return { user: profile, needsEmailConfirmation: false };
  },

  async resetPassword(email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    });
    if (error) throw new Error(error.message);
  },

  async resendConfirmation(email: string): Promise<void> {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw new Error(error.message);
  },

  async logout(): Promise<void> {
    await supabase.auth.signOut();
  },

  async changePassword(newPassword: string): Promise<void> {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },

  async bootstrap(): Promise<BootstrapPayload> {
    const [settingsRes, usersRes, leadsRes, notesRes, projRes, payRes, quotesRes, qItemsRes] = await Promise.all([
      supabase.from("settings").select("*").eq("id", 1).single(),
      supabase.from("profiles").select("*").order("created_at", { ascending: true }),
      supabase.from("leads").select("*").order("created_at", { ascending: false }).order("id", { ascending: false }),
      supabase.from("lead_notes").select("*").order("created_at", { ascending: false }).order("id", { ascending: false }),
      supabase.from("projects").select("*"),
      supabase.from("payments").select("*").order("paid_date", { ascending: false }).order("id", { ascending: false }),
      supabase.from("quotations").select("*").order("id", { ascending: false }),
      supabase.from("quotation_items").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
    ]);

    const settings = mapSettings(must(settingsRes) as SettingsRow);
    const users = (must(usersRes) as ProfileRow[]).map(mapUser);
    const leadRows = must(leadsRes) as LeadRow[];
    const noteRows = must(notesRes) as NoteRow[];
    const projRows = must(projRes) as ProjectRow[];
    const payRows = must(payRes) as PaymentRow[];
    const quoteRows = must(quotesRes) as QuoteRow[];
    const qItemRows = must(qItemsRes) as QuoteItemRow[];

    const notesByLead = new Map<number, LeadNote[]>();
    for (const n of noteRows) {
      if (!notesByLead.has(n.lead_id)) notesByLead.set(n.lead_id, []);
      notesByLead.get(n.lead_id)!.push(mapNote(n));
    }
    const projByLead = new Map<number, Project | null>();
    for (const p of projRows) projByLead.set(p.lead_id, mapProject(p));
    const payByLead = new Map<number, Payment[]>();
    for (const p of payRows) {
      if (!payByLead.has(p.lead_id)) payByLead.set(p.lead_id, []);
      payByLead.get(p.lead_id)!.push(mapPayment(p));
    }
    const itemsByQuote = new Map<number, QuoteItemRow[]>();
    for (const it of qItemRows) {
      if (!itemsByQuote.has(it.quotation_id)) itemsByQuote.set(it.quotation_id, []);
      itemsByQuote.get(it.quotation_id)!.push(it);
    }

    const maxSeq = quoteRows.reduce((m, q) => {
      const match = /(\d+)$/.exec(q.q_no || "");
      return Math.max(m, match ? parseInt(match[1], 10) : 1000);
    }, 1000);
    settings.nextQuoteSeq = Math.max(settings.nextQuoteSeq, maxSeq + 1);

    return {
      settings,
      users,
      leads: leadRows.map((r) => mapLead(r, notesByLead.get(r.id) || [], projByLead.get(r.id) || null, payByLead.get(r.id) || [])),
      quotations: quoteRows.map((q) => mapQuote(q, itemsByQuote.get(q.id) || [])),
    };
  },

  async createLead(payload: {
    name: string;
    biz: string;
    phone: string;
    email: string;
    req: string;
    cat: Category;
    budget: number;
    stage: Stage;
    source: string;
    assignedTo: string | null;
    followDate: string;
    followTime: string;
    followReason: string;
  }): Promise<{ lead: Lead }> {
    const res = await supabase
      .from("leads")
      .insert({
        name: payload.name,
        biz: payload.biz,
        phone: payload.phone,
        email: payload.email,
        req: payload.req,
        cat: payload.cat,
        budget: Math.round(payload.budget),
        stage: payload.stage,
        source: payload.source || "Manual entry",
        assigned_to: payload.assignedTo,
        follow_date: payload.followDate || null,
        follow_time: payload.followTime || "",
        follow_done: payload.stage === "Won" || payload.stage === "Lost",
        follow_reason: payload.followReason || "Intro call and requirement discussion.",
        won_at: payload.stage === "Won" ? todayStr() : null,
      })
      .select("*")
      .single();
    const row = must(res) as LeadRow;
    await insertNote(
      row.id,
      "system",
      `Lead added via ${payload.source || "Manual entry"}${payload.followReason ? ` — ${payload.followReason}` : "."}`
    );
    if (payload.stage === "Won") await ensureProject(row);
    return { lead: await fetchFullLead(row.id) };
  },

  async updateLead(
    id: number,
    payload: Partial<{
      name: string;
      biz: string;
      phone: string;
      email: string;
      req: string;
      cat: Category;
      budget: number;
      stage: Stage;
      source: string;
      assignedTo: string | null;
      followDate: string;
      followTime: string;
      followDone: boolean;
      followReason: string;
      lostReason: string;
      stageNote: string;
    }>
  ): Promise<{ lead: Lead }> {
    const curRes = await supabase.from("leads").select("*").eq("id", id).single();
    const existing = must(curRes) as LeadRow;

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (payload.name !== undefined) patch.name = payload.name;
    if (payload.biz !== undefined) patch.biz = payload.biz;
    if (payload.phone !== undefined) patch.phone = payload.phone;
    if (payload.email !== undefined) patch.email = payload.email;
    if (payload.req !== undefined) patch.req = payload.req;
    if (payload.cat !== undefined) patch.cat = payload.cat;
    if (payload.budget !== undefined) patch.budget = Math.round(payload.budget);
    if (payload.source !== undefined) patch.source = payload.source;
    if (payload.assignedTo !== undefined) patch.assigned_to = payload.assignedTo;
    if (payload.followDate !== undefined) patch.follow_date = payload.followDate || null;
    if (payload.followTime !== undefined) patch.follow_time = payload.followTime;
    if (payload.followReason !== undefined) patch.follow_reason = payload.followReason;
    if (payload.lostReason !== undefined) patch.lost_reason = payload.lostReason;

    if (payload.followDone !== undefined) {
      patch.follow_done = payload.followDone;
    } else if (
      (payload.followDate !== undefined && (payload.followDate || null) !== existing.follow_date) ||
      (payload.followTime !== undefined && payload.followTime !== existing.follow_time)
    ) {
      patch.follow_done = false;
    }

    const updRes = await supabase.from("leads").update(patch).eq("id", id).select("*").single();
    const updated = must(updRes) as LeadRow;

    if (payload.stage && payload.stage !== existing.stage) {
      await applyStageChange(updated, payload.stage, payload.stageNote || payload.lostReason || "");
    }
    return { lead: await fetchFullLead(id) };
  },

  async deleteLead(id: number): Promise<void> {
    const { error } = await supabase.from("leads").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async addNote(leadId: number, type: NoteType, text: string): Promise<{ lead: Lead }> {
    await insertNote(leadId, type, text);
    return { lead: await fetchFullLead(leadId) };
  },

  async deleteNote(leadId: number, noteId: number): Promise<{ lead: Lead }> {
    const { error } = await supabase.from("lead_notes").delete().eq("id", noteId).eq("lead_id", leadId);
    if (error) throw new Error(error.message);
    return { lead: await fetchFullLead(leadId) };
  },

  async completeFollowup(
    leadId: number,
    payload: { outcome: string; newStage?: Stage; scheduleNext: boolean; nextDate?: string; nextTime?: string; nextReason?: string }
  ): Promise<{ lead: Lead }> {
    const existing = must(await supabase.from("leads").select("*").eq("id", leadId).single()) as LeadRow;
    await insertNote(leadId, "call", `Follow-up completed${payload.outcome ? `: ${payload.outcome}` : "."}`);
    let current = existing;
    if (payload.newStage && payload.newStage !== existing.stage) {
      current = await applyStageChange(existing, payload.newStage);
    }
    if (payload.scheduleNext && payload.nextDate && current.stage !== "Won" && current.stage !== "Lost") {
      const { error } = await supabase
        .from("leads")
        .update({
          follow_date: payload.nextDate,
          follow_time: payload.nextTime || "",
          follow_reason: payload.nextReason || payload.outcome || current.follow_reason,
          follow_done: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", leadId);
      if (error) throw new Error(error.message);
      await insertNote(leadId, "followup", `Next follow-up scheduled for ${payload.nextDate}${payload.nextTime ? ` at ${payload.nextTime}` : ""}.`);
    } else {
      await supabase.from("leads").update({ follow_done: true, updated_at: new Date().toISOString() }).eq("id", leadId);
    }
    return { lead: await fetchFullLead(leadId) };
  },

  async scheduleFollowup(
    leadId: number,
    payload: { followDate: string; followTime: string; followReason: string }
  ): Promise<{ lead: Lead }> {
    const existing = must(await supabase.from("leads").select("follow_reason").eq("id", leadId).single()) as { follow_reason: string };
    const reason = payload.followReason || existing.follow_reason || "Follow-up call";
    const { error } = await supabase
      .from("leads")
      .update({
        follow_date: payload.followDate,
        follow_time: payload.followTime || "",
        follow_reason: reason,
        follow_done: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", leadId);
    if (error) throw new Error(error.message);
    await insertNote(leadId, "followup", `Follow-up scheduled for ${payload.followDate}${payload.followTime ? ` at ${payload.followTime}` : ""} — ${reason}`);
    return { lead: await fetchFullLead(leadId) };
  },

  async createQuote(payload: {
    leadId: number;
    qNo: string;
    title: string;
    status: QuoteStatus;
    sentDate: string;
    validTill: string;
    discount: number;
    taxPct: number;
    notes: string;
    items: QuoteItem[];
    syncStage: boolean;
  }): Promise<{ quotation: Quotation; lead: Lead; nextQuoteSeq: number }> {
    const calc = calcQuoteTotals(payload.items, payload.discount, payload.taxPct);
    const me = await getCurrentProfile();
    const qRes = await supabase
      .from("quotations")
      .insert({
        q_no: payload.qNo,
        lead_id: payload.leadId,
        title: payload.title,
        status: payload.status,
        sent_date: payload.sentDate || todayStr(),
        valid_till: payload.validTill || addDaysStr(14),
        discount: calc.discount,
        tax_pct: calc.taxPct,
        subtotal: calc.subtotal,
        tax_amount: calc.taxAmount,
        total: calc.total,
        notes: payload.notes,
        created_by: me?.id ?? null,
      })
      .select("*")
      .single();
    const qRow = must(qRes) as QuoteRow;

    const itemPayload = payload.items
      .filter((it) => it.desc.trim())
      .map((it, idx) => ({
        quotation_id: qRow.id,
        sort_order: idx,
        description: it.desc.trim(),
        qty: Math.max(0.5, Number(it.qty) || 1),
        rate: Math.max(0, Number(it.rate) || 0),
        amount: Math.round(Math.max(0.5, Number(it.qty) || 1) * Math.max(0, Number(it.rate) || 0)),
      }));
    const { error: itemErr } = await supabase.from("quotation_items").insert(itemPayload);
    if (itemErr) throw new Error(itemErr.message);

    const seqMatch = /(\d+)$/.exec(payload.qNo);
    const nextSeq = seqMatch ? parseInt(seqMatch[1], 10) + 1 : 1002;
    if (me && (me.role === "owner" || me.role === "admin")) {
      await supabase.from("settings").update({ next_quote_seq: nextSeq, updated_at: new Date().toISOString() }).eq("id", 1);
    }

    await insertNote(payload.leadId, "quote", `Quotation ${qRow.q_no} created (${payload.status}) for ${inr(calc.total)}.`);
    if (payload.syncStage) {
      await syncLeadFromQuote(payload.leadId, qRow.q_no, payload.status, calc.total);
    }
    return {
      quotation: await fetchFullQuote(qRow.id),
      lead: await fetchFullLead(payload.leadId),
      nextQuoteSeq: nextSeq,
    };
  },

  async updateQuote(
    id: number,
    payload: Partial<{
      leadId: number;
      qNo: string;
      title: string;
      status: QuoteStatus;
      sentDate: string;
      validTill: string;
      discount: number;
      taxPct: number;
      notes: string;
      items: QuoteItem[];
      syncStage: boolean;
    }>
  ): Promise<{ quotation: Quotation; lead: Lead }> {
    const existing = await fetchFullQuote(id);
    const itemsToUse = payload.items || existing.items;
    const calc = calcQuoteTotals(itemsToUse, payload.discount ?? existing.discount, payload.taxPct ?? existing.taxPct);
    const targetLeadId = payload.leadId ?? existing.leadId;
    const nextNo = payload.qNo ?? existing.qNo;
    const nextStatus = payload.status ?? existing.status;

    const { error } = await supabase
      .from("quotations")
      .update({
        q_no: nextNo,
        lead_id: targetLeadId,
        title: payload.title ?? existing.title,
        status: nextStatus,
        sent_date: payload.sentDate ?? (existing.sentDate || null),
        valid_till: payload.validTill ?? (existing.validTill || null),
        discount: calc.discount,
        tax_pct: calc.taxPct,
        subtotal: calc.subtotal,
        tax_amount: calc.taxAmount,
        total: calc.total,
        notes: payload.notes ?? existing.notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) throw new Error(error.message);

    if (payload.items) {
      await supabase.from("quotation_items").delete().eq("quotation_id", id);
      const itemPayload = payload.items
        .filter((it) => it.desc.trim())
        .map((it, idx) => ({
          quotation_id: id,
          sort_order: idx,
          description: it.desc.trim(),
          qty: Math.max(0.5, Number(it.qty) || 1),
          rate: Math.max(0, Number(it.rate) || 0),
          amount: Math.round(Math.max(0.5, Number(it.qty) || 1) * Math.max(0, Number(it.rate) || 0)),
        }));
      const { error: itemErr } = await supabase.from("quotation_items").insert(itemPayload);
      if (itemErr) throw new Error(itemErr.message);
    }

    if (payload.status && payload.status !== existing.status) {
      await insertNote(targetLeadId, "quote", `Quotation ${nextNo} marked ${nextStatus}.`);
    }
    if (payload.syncStage || payload.status === "Accepted") {
      await syncLeadFromQuote(targetLeadId, nextNo, nextStatus, calc.total);
    }
    return { quotation: await fetchFullQuote(id), lead: await fetchFullLead(targetLeadId) };
  },

  async acceptQuote(id: number): Promise<{ quotation: Quotation; lead: Lead }> {
    return api.updateQuote(id, { status: "Accepted", syncStage: true });
  },

  async deleteQuote(id: number): Promise<void> {
    const { error } = await supabase.from("quotations").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async updateProject(
    leadId: number,
    payload: { name: string; status: ProjectStatus; progress: number; kickoffDate: string; dueDate: string; amountPaid: number; summary: string }
  ): Promise<{ lead: Lead }> {
    const leadRow = must(await supabase.from("leads").select("*").eq("id", leadId).single()) as LeadRow;
    await ensureProject(leadRow);
    const { error } = await supabase
      .from("projects")
      .update({
        name: payload.name,
        status: payload.status,
        progress: Math.max(0, Math.min(100, payload.progress)),
        kickoff_date: payload.kickoffDate || null,
        due_date: payload.dueDate || null,
        amount_paid: Math.max(0, Math.round(payload.amountPaid)),
        summary: payload.summary,
        updated_at: new Date().toISOString(),
      })
      .eq("lead_id", leadId);
    if (error) throw new Error(error.message);
    await insertNote(
      leadId,
      "system",
      `Project updated: ${payload.status} · ${payload.progress}% complete · Received ${inr(payload.amountPaid)}.`
    );
    return { lead: await fetchFullLead(leadId) };
  },

  async addPayment(
    leadId: number,
    payload: { amount: number; method: PaymentMethod; reference: string; paidDate: string; note: string }
  ): Promise<{ lead: Lead }> {
    const leadRow = must(await supabase.from("leads").select("*").eq("id", leadId).single()) as LeadRow;
    await ensureProject(leadRow);
    const { error } = await supabase.from("payments").insert({
      lead_id: leadId,
      amount: Math.round(payload.amount),
      method: payload.method,
      reference: payload.reference,
      paid_date: payload.paidDate || todayStr(),
      note: payload.note,
    });
    if (error) throw new Error(error.message);
    await insertNote(
      leadId,
      "system",
      `Payment received: ${inr(payload.amount)} via ${payload.method}${payload.reference ? ` (${payload.reference})` : ""}${payload.note ? ` — ${payload.note}` : ""}.`
    );
    return { lead: await fetchFullLead(leadId) };
  },

  async deletePayment(leadId: number, paymentId: number): Promise<{ lead: Lead }> {
    const { error } = await supabase.from("payments").delete().eq("id", paymentId).eq("lead_id", leadId);
    if (error) throw new Error(error.message);
    return { lead: await fetchFullLead(leadId) };
  },

  async updateSettings(payload: Partial<Settings>): Promise<{ settings: Settings }> {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (payload.brandName !== undefined) patch.brand_name = payload.brandName;
    if (payload.brandMark !== undefined) patch.brand_mark = payload.brandMark.toUpperCase().slice(0, 3);
    if (payload.targetLabel !== undefined) patch.target_label = payload.targetLabel;
    if (payload.monthlyTarget !== undefined) patch.monthly_target = Math.round(payload.monthlyTarget);
    if (payload.defaultTaxPct !== undefined) patch.default_tax_pct = payload.defaultTaxPct;
    if (payload.defaultTerms !== undefined) patch.default_terms = payload.defaultTerms;

    const res = await supabase.from("settings").update(patch).eq("id", 1).select("*").single();
    return { settings: mapSettings(must(res) as SettingsRow) };
  },

  async updateUser(
    id: string,
    payload: Partial<{ name: string; title: string; role: "admin" | "member"; isActive: boolean }>
  ): Promise<{ user: User }> {
    const patch: Record<string, unknown> = {};
    if (payload.name !== undefined) patch.name = payload.name;
    if (payload.title !== undefined) patch.title = payload.title;
    if (payload.role !== undefined) patch.role = payload.role;
    if (payload.isActive !== undefined) patch.is_active = payload.isActive;
    const res = await supabase.from("profiles").update(patch).eq("id", id).select("*").single();
    return { user: mapUser(must(res) as ProfileRow) };
  },

  async deleteUser(id: string): Promise<void> {
    const { error } = await supabase.from("profiles").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async clearData(): Promise<BootstrapPayload> {
    // Cascade deletes notes, quotations, quotation_items, projects, payments
    const { error } = await supabase.from("leads").delete().gte("id", 0);
    if (error) throw new Error(error.message);
    await supabase.from("settings").update({ next_quote_seq: 1001, updated_at: new Date().toISOString() }).eq("id", 1);
    return api.bootstrap();
  },

  async importBackup(payload: { leads: Partial<Lead>[]; quotations?: Partial<Quotation>[]; settings?: Partial<Settings> }): Promise<BootstrapPayload> {
    const me = await getCurrentProfile();
    await supabase.from("leads").delete().gte("id", 0);

    const idMap = new Map<number, number>();
    for (const l of payload.leads || []) {
      const oldId = Number(l.id);
      const inserted = must(
        await supabase
          .from("leads")
          .insert({
            name: l.name || "Lead",
            biz: l.biz || "Business",
            phone: l.phone || "",
            email: l.email || "",
            req: l.req || "Enquiry",
            cat: l.cat || "Other",
            budget: Math.max(0, Math.round(Number(l.budget) || 0)),
            stage: l.stage || "New",
            source: l.source || "Imported",
            assigned_to: me?.id ?? null,
            follow_date: l.followDate || null,
            follow_time: l.followTime || "",
            follow_done: Boolean(l.followDone),
            follow_reason: l.followReason || "",
            won_at: l.wonAt || null,
            lost_reason: l.lostReason || "",
          })
          .select("id")
          .single()
      ) as { id: number };
      idMap.set(oldId, inserted.id);

      if (Array.isArray(l.notes) && l.notes.length) {
        await supabase.from("lead_notes").insert(
          l.notes.map((n) => ({
            lead_id: inserted.id,
            author_id: me?.id ?? null,
            author_name: n.authorName || me?.name || "System",
            type: n.type || "note",
            text: n.text || "",
          }))
        );
      }
      if (l.project) {
        await supabase.from("projects").insert({
          lead_id: inserted.id,
          name: l.project.name || l.req || "Client project",
          status: l.project.status || "Onboarding",
          progress: Math.max(0, Math.min(100, Math.round(Number(l.project.progress) || 0))),
          kickoff_date: l.project.kickoffDate || null,
          due_date: l.project.dueDate || null,
          amount_paid: Math.max(0, Math.round(Number(l.project.amountPaid) || 0)),
          summary: l.project.summary || "",
        });
      }
      if (Array.isArray(l.payments) && l.payments.length) {
        await supabase.from("payments").insert(
          l.payments
            .filter((p) => Number(p.amount) > 0)
            .map((p) => ({
              lead_id: inserted.id,
              amount: Math.round(Number(p.amount)),
              method: p.method || "UPI",
              reference: p.reference || "",
              paid_date: p.paidDate || todayStr(),
              note: p.note || "",
            }))
        );
      }
    }

    const usedNos = new Set<string>();
    let seq = 1000;
    for (const q of payload.quotations || []) {
      const mappedLeadId = idMap.get(Number(q.leadId));
      if (!mappedLeadId) continue;
      const items = q.items?.length ? q.items : [{ desc: q.title || "Item", qty: 1, rate: Number(q.total) || 0 }];
      const calc = calcQuoteTotals(items, q.discount, q.taxPct);
      let qNo = q.qNo || `NF-Q-${++seq}`;
      while (usedNos.has(qNo)) qNo = `${qNo}-R`;
      usedNos.add(qNo);
      const qInserted = must(
        await supabase
          .from("quotations")
          .insert({
            q_no: qNo,
            lead_id: mappedLeadId,
            title: q.title || "Proposal",
            status: q.status || "Draft",
            sent_date: q.sentDate || todayStr(),
            valid_till: q.validTill || addDaysStr(14),
            discount: calc.discount,
            tax_pct: calc.taxPct,
            subtotal: calc.subtotal,
            tax_amount: calc.taxAmount,
            total: calc.total,
            notes: q.notes || "",
            created_by: me?.id ?? null,
          })
          .select("id")
          .single()
      ) as { id: number };
      await supabase.from("quotation_items").insert(
        items.map((it, idx) => ({
          quotation_id: qInserted.id,
          sort_order: idx,
          description: it.desc || "Item",
          qty: Math.max(0.5, Number(it.qty) || 1),
          rate: Math.max(0, Number(it.rate) || 0),
          amount: Math.round(Math.max(0.5, Number(it.qty) || 1) * Math.max(0, Number(it.rate) || 0)),
        }))
      );
    }

    if (payload.settings && me && (me.role === "owner" || me.role === "admin")) {
      await api.updateSettings(payload.settings);
    }
    return api.bootstrap();
  },

  async listNotifications(recipientId: string, limit = 50): Promise<AppNotification[]> {
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_id", recipientId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return ((data as NotificationRow[]) || []).map(mapNotification);
  },

  async markNotificationRead(id: number): Promise<void> {
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    if (error) throw new Error(error.message);
  },

  async markAllNotificationsRead(recipientId: string): Promise<void> {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_id", recipientId)
      .eq("is_read", false);
    if (error) throw new Error(error.message);
  },

  async clearReadNotifications(recipientId: string): Promise<void> {
    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("recipient_id", recipientId)
      .eq("is_read", true);
    if (error) throw new Error(error.message);
  },

  async deleteNotification(id: number): Promise<void> {
    const { error } = await supabase.from("notifications").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },
};
