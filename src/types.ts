export type Stage = "New" | "Called" | "Interested" | "Quotation Sent" | "Negotiation" | "Won" | "Lost";
export type ActiveStage = Exclude<Stage, "Lost">;
export type Category = "Website" | "Ads" | "Social" | "E-commerce" | "Other";
export type QuoteStatus = "Draft" | "Sent" | "Viewed" | "Negotiating" | "Accepted" | "Rejected";
export type ProjectStatus = "Onboarding" | "In Progress" | "Review" | "On Hold" | "Completed";
export type NoteType = "note" | "call" | "whatsapp" | "meeting" | "stage" | "quote" | "followup" | "system";
export type PaymentMethod = "UPI" | "Bank Transfer" | "Cash" | "Card" | "Cheque" | "Other";
export type ThemeMode = "system" | "light" | "dark";
export type ViewName = "dashboard" | "leads" | "followups" | "quotations" | "clients" | "reports" | "settings";
export type SettingsTab = "workspace" | "team" | "notifications" | "security" | "data";
export type NotificationCategory = "lead" | "followup" | "quote" | "client" | "payment" | "team" | "settings";

export interface AppNotification {
  id: number;
  recipientId: string;
  actorId: string | null;
  actorName: string;
  eventType: string;
  category: NotificationCategory;
  title: string;
  body: string;
  entityType: string;
  entityId: number | null;
  targetView: ViewName;
  targetTab: string;
  isRead: boolean;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
  title: string;
  avatarColor: string;
  isActive: boolean;
  createdAt: string;
}

export interface Settings {
  brandName: string;
  brandMark: string;
  targetLabel: string;
  monthlyTarget: number;
  defaultTaxPct: number;
  defaultTerms: string;
  nextQuoteSeq: number;
  updatedAt: string;
}

export interface LeadNote {
  id: number;
  leadId: number;
  authorId: string | null;
  authorName: string;
  type: NoteType;
  text: string;
  ts: string;
}

export interface Project {
  id: number;
  leadId: number;
  name: string;
  status: ProjectStatus;
  progress: number;
  kickoffDate: string;
  dueDate: string;
  amountPaid: number;
  summary: string;
  updatedAt: string;
}

export interface Payment {
  id: number;
  leadId: number;
  amount: number;
  method: PaymentMethod;
  reference: string;
  paidDate: string;
  note: string;
  createdAt: string;
}

export interface Lead {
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
  assignedTo: string | null;
  followDate: string;
  followTime: string;
  followDone: boolean;
  followReason: string;
  wonAt: string;
  lostReason: string;
  createdAt: string;
  updatedAt: string;
  notes: LeadNote[];
  project: Project | null;
  payments: Payment[];
}

export interface QuoteItem {
  id?: number;
  desc: string;
  qty: number;
  rate: number;
  amount?: number;
}

export interface Quotation {
  id: number;
  qNo: string;
  leadId: number;
  title: string;
  status: QuoteStatus;
  sentDate: string;
  validTill: string;
  discount: number;
  taxPct: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  notes: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuoteItem[];
}

export interface BootstrapPayload {
  settings: Settings;
  users: User[];
  leads: Lead[];
  quotations: Quotation[];
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: User | null;
  workspace: { brandName: string; brandMark: string };
}

export interface ReportsPayload {
  summary: {
    totalLeads: number;
    openLeads: number;
    wonDeals: number;
    lostDeals: number;
    winRate: number;
    avgDealSize: number;
    totalWonRevenue: number;
    collected: number;
    outstanding: number;
    openPipelineValue: number;
    currentMonthRevenue: number;
    monthlyTarget: number;
    totalQuotes: number;
    acceptedQuotes: number;
  };
  stageBreakdown: { stage: Stage; count: number; value: number }[];
  funnel: { stage: ActiveStage; count: number; pct: number }[];
  bySource: { source: string; leads: number; won: number; lost: number; pipelineValue: number; wonValue: number; conversionRate: number }[];
  byCategory: { cat: Category; leads: number; won: number; pipelineValue: number; wonValue: number }[];
  monthly: { month: string; label: string; revenue: number; deals: number; newLeads: number }[];
  team: { userId: string; name: string; role: string; avatarColor: string; leads: number; openDeals: number; wonDeals: number; pipelineValue: number; wonValue: number }[];
}

export interface FollowState {
  bucket: "done" | "overdue" | "today" | "tomorrow" | "upcoming" | "none";
  label: string;
  dateText: string;
  timeText: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  okLabel?: string;
  okClass?: "danger" | "primary" | "success";
  inputLabel?: string;
  inputPlaceholder?: string;
  onConfirm: (inputValue: string) => void | Promise<void>;
}
