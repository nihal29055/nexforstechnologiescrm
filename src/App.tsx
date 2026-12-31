import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "./api";
import AuthScreen from "./components/AuthScreen";
import BrandMark from "./components/BrandMark";
import ClientsView from "./components/ClientsView";
import DashboardView from "./components/DashboardView";
import FollowupsView from "./components/FollowupsView";
import LeadDetail from "./components/LeadDetail";
import LeadsView from "./components/LeadsView";
import ConfirmModal from "./components/modals/ConfirmModal";
import FollowupModal from "./components/modals/FollowupModal";
import LeadModal from "./components/modals/LeadModal";
import ProjectModal from "./components/modals/ProjectModal";
import QuoteModal from "./components/modals/QuoteModal";
import QuotePreviewModal from "./components/modals/QuotePreviewModal";
import QuotationsView from "./components/QuotationsView";
import PwaBanners from "./components/PwaBanners";
import ReportsView from "./components/ReportsView";
import SettingsView from "./components/SettingsView";
import Sidebar from "./components/Sidebar";
import SplashScreen from "./components/SplashScreen";
import Topbar from "./components/Topbar";
import { useNotifications } from "./hooks/useNotifications";
import { usePwa } from "./hooks/usePwa";
import { supabase } from "./supabase";
import type {
  AppNotification,
  AuthMeResponse,
  BootstrapPayload,
  Category,
  ConfirmOptions,
  Lead,
  NoteType,
  PaymentMethod,
  ProjectStatus,
  QuoteItem,
  QuoteStatus,
  Quotation,
  Settings,
  SettingsTab,
  Stage,
  ThemeMode,
  User,
  ViewName,
} from "./types";
import {
  buildQuotePlainText,
  effectiveDealValue,
  followState,
  inCurrentMonth,
  sanitizePhoneForTel,
  sanitizePhoneForWA,
} from "./utils";

const VALID_VIEWS: ViewName[] = ["dashboard", "leads", "followups", "quotations", "clients", "reports", "settings"];
const VALID_SETTINGS_TABS: SettingsTab[] = ["workspace", "team", "notifications", "security", "data"];

function parseViewFromSearch(search: string): ViewName {
  const param = new URLSearchParams(search).get("view");
  return param && VALID_VIEWS.includes(param as ViewName) ? (param as ViewName) : "dashboard";
}

function parseSettingsTabFromSearch(search: string): SettingsTab {
  const param = new URLSearchParams(search).get("tab");
  return param && VALID_SETTINGS_TABS.includes(param as SettingsTab) ? (param as SettingsTab) : "workspace";
}

function syncMetaThemeColor(mode: ThemeMode) {
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const color = mode === "dark" ? "#070b0a" : mode === "light" ? "#047857" : prefersDark ? "#070b0a" : "#047857";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((m) => m.setAttribute("content", color));
}

function readStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem("tb_crm_theme");
    if (val === "dark" || val === "light") return val;
  } catch {
    // ignore
  }
  return "system";
}

function applyTheme(mode: ThemeMode) {
  if (mode === "dark" || mode === "light") {
    document.documentElement.setAttribute("data-theme", mode);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  syncMetaThemeColor(mode);
  try {
    localStorage.setItem("tb_crm_theme", mode);
  } catch {
    // ignore
  }
}

export default function App() {
  const [authState, setAuthState] = useState<"loading" | "guest" | "pending" | "recovery" | "authenticated">("loading");
  const [showSplash, setShowSplash] = useState(true);
  const [splashFading, setSplashFading] = useState(false);
  const splashStartRef = useRef<number>(Date.now());
  const [authInfo, setAuthInfo] = useState<AuthMeResponse | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);

  const [activeView, setActiveView] = useState<ViewName>(() => parseViewFromSearch(window.location.search));
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(() => parseSettingsTabFromSearch(window.location.search));
  const pendingDeepLinkRef = useRef<{ lead?: number; quote?: number; project?: number } | null>((() => {
    const sp = new URLSearchParams(window.location.search);
    const lead = Number(sp.get("lead")) || undefined;
    const quote = Number(sp.get("quote")) || undefined;
    const project = Number(sp.get("project")) || undefined;
    return lead || quote || project ? { lead, quote, project } : null;
  })());
  const pwa = usePwa();
  const [leadStageFilter, setLeadStageFilter] = useState("All");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Modals
  const [leadModal, setLeadModal] = useState<{ open: boolean; lead: Lead | null; focusPhone?: boolean }>({
    open: false,
    lead: null,
  });
  const [followupModal, setFollowupModal] = useState<{ open: boolean; mode: "schedule" | "complete"; lead: Lead | null }>({
    open: false,
    mode: "schedule",
    lead: null,
  });
  const [quoteModal, setQuoteModal] = useState<{ open: boolean; quote: Quotation | null; preselectLeadId: number | null }>({
    open: false,
    quote: null,
    preselectLeadId: null,
  });
  const [previewQuoteId, setPreviewQuoteId] = useState<number | null>(null);
  const [projectLeadId, setProjectLeadId] = useState<number | null>(null);
  const [confirmOpts, setConfirmOpts] = useState<ConfirmOptions | null>(null);

  const [toast, setToast] = useState<{ msg: string; isError?: boolean; actionLabel?: string; onAction?: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string, isError = false, action?: { label: string; onClick: () => void }) => {
    setToast({ msg, isError, actionLabel: action?.label, onAction: action?.onClick });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), action ? 5200 : 3200);
  }, []);

  const applyBootstrap = useCallback((data: BootstrapPayload) => {
    setSettings(data.settings);
    setUsers(data.users);
    setLeads(data.leads);
    setQuotations(data.quotations);
    setSelectedId((prev) => {
      if (prev && data.leads.some((l) => l.id === prev)) return prev;
      return data.leads[0]?.id ?? null;
    });
    document.title = `${data.settings.brandName} — Sales CRM`;
  }, []);

  const loadBootstrap = useCallback(async () => {
    const data = await api.bootstrap();
    applyBootstrap(data);
  }, [applyBootstrap]);

  const checkAuth = useCallback(async () => {
    try {
      const info = await api.me();
      setAuthInfo(info);
      if (info.authenticated && info.user) {
        setCurrentUser(info.user);
        if (!info.user.isActive) {
          setAuthState("pending");
          return;
        }
        await loadBootstrap();
        setAuthState("authenticated");
      } else {
        setCurrentUser(null);
        setAuthState("guest");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load workspace", true);
      setAuthState("guest");
    }
  }, [loadBootstrap, showToast]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Smooth branded splash fade-out once initial auth resolves
  useEffect(() => {
    if (authState === "loading" || !showSplash) return;
    const elapsed = Date.now() - splashStartRef.current;
    const waitMs = Math.max(0, 750 - elapsed);
    const t1 = window.setTimeout(() => setSplashFading(true), waitMs);
    const t2 = window.setTimeout(() => setShowSplash(false), waitMs + 360);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [authState, showSplash]);

  // Apply URL deep links (?lead=, ?quote=, ?project=) once authenticated workspace loads
  useEffect(() => {
    if (authState !== "authenticated" || !pendingDeepLinkRef.current) return;
    const dl = pendingDeepLinkRef.current;
    pendingDeepLinkRef.current = null;
    if (dl.quote && quotations.some((q) => q.id === dl.quote)) {
      setPreviewQuoteId(dl.quote);
    } else if (dl.project && leads.some((l) => l.id === dl.project)) {
      setProjectLeadId(dl.project);
    } else if (dl.lead && leads.some((l) => l.id === dl.lead)) {
      setSelectedId(dl.lead);
      if (activeView === "dashboard") {
        window.setTimeout(() => document.getElementById("detailPanel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
      } else {
        setDrawerOpen(true);
      }
    }
  }, [authState, leads, quotations, activeView]);

  const navigateWithUrl = useCallback(
    (view: ViewName, presetStage?: string, opts?: { tab?: SettingsTab; replace?: boolean; skipScroll?: boolean }) => {
      setDrawerOpen(false);
      if (presetStage) setLeadStageFilter(presetStage);
      if (opts?.tab) setSettingsTab(opts.tab);
      setActiveView(view);

      const params = new URLSearchParams();
      if (view !== "dashboard") params.set("view", view);
      if (view === "settings" && (opts?.tab || settingsTab) !== "workspace") {
        params.set("tab", opts?.tab || settingsTab);
      }
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
      if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
        if (opts?.replace) window.history.replaceState({ view, tab: opts?.tab }, "", nextUrl);
        else window.history.pushState({ view, tab: opts?.tab }, "", nextUrl);
      }

      if (!opts?.skipScroll) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [settingsTab]
  );

  // Sync browser back/forward buttons + service worker notification clicks
  useEffect(() => {
    const onPopState = () => {
      setDrawerOpen(false);
      setConfirmOpts(null);
      setPreviewQuoteId(null);
      setProjectLeadId(null);
      setQuoteModal({ open: false, quote: null, preselectLeadId: null });
      setFollowupModal({ open: false, mode: "schedule", lead: null });
      setLeadModal({ open: false, lead: null });
      setActiveView(parseViewFromSearch(window.location.search));
      setSettingsTab(parseSettingsTabFromSearch(window.location.search));
    };

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "NAVIGATE" && typeof event.data.url === "string") {
        try {
          const parsed = new URL(event.data.url, window.location.origin);
          const view = parseViewFromSearch(parsed.search);
          const tab = parseSettingsTabFromSearch(parsed.search);
          const leadId = Number(parsed.searchParams.get("lead")) || undefined;
          const quoteId = Number(parsed.searchParams.get("quote")) || undefined;
          const projectId = Number(parsed.searchParams.get("project")) || undefined;
          navigateWithUrl(view, undefined, { tab });
          if (quoteId) setPreviewQuoteId(quoteId);
          else if (projectId) setProjectLeadId(projectId);
          else if (leadId) {
            setSelectedId(leadId);
            if (view !== "dashboard") setDrawerOpen(true);
          }
        } catch {
          // ignore malformed url
        }
      }
    };

    window.addEventListener("popstate", onPopState);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }
    return () => {
      window.removeEventListener("popstate", onPopState);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
    };
  }, [navigateWithUrl]);

  const handleNotificationClickRef = useRef<(n: AppNotification) => void>(() => {});

  const handleNotificationClick = useCallback(
    (n: AppNotification) => {
      if (!n.isRead) {
        void notifRef.current?.markRead(n.id);
      }
      if (n.targetView === "settings") {
        const nextTab = VALID_SETTINGS_TABS.includes(n.targetTab as SettingsTab) ? (n.targetTab as SettingsTab) : "workspace";
        navigateWithUrl("settings", undefined, { tab: nextTab });
        return;
      }
      if (n.entityType === "quotation" && n.entityId) {
        if (quotations.some((q) => q.id === n.entityId)) {
          navigateWithUrl("quotations");
          setPreviewQuoteId(n.entityId);
        } else {
          pendingDeepLinkRef.current = { quote: n.entityId };
          navigateWithUrl("quotations");
          void loadBootstrap().catch(() => {});
        }
        return;
      }
      if (n.entityType === "project" && n.entityId) {
        if (leads.some((l) => l.id === n.entityId)) {
          navigateWithUrl("clients");
          setProjectLeadId(n.entityId);
        } else {
          pendingDeepLinkRef.current = { project: n.entityId };
          navigateWithUrl("clients");
          void loadBootstrap().catch(() => {});
        }
        return;
      }
      if (n.entityType === "lead" && n.entityId) {
        const dest = n.targetView || "leads";
        if (leads.some((l) => l.id === n.entityId)) {
          navigateWithUrl(dest);
          setSelectedId(n.entityId);
          if (dest === "dashboard") {
            window.setTimeout(() => document.getElementById("detailPanel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
          } else {
            setDrawerOpen(true);
          }
        } else {
          pendingDeepLinkRef.current = { lead: n.entityId };
          navigateWithUrl(dest);
          void loadBootstrap().catch(() => {});
        }
        return;
      }
      navigateWithUrl(n.targetView || "dashboard");
    },
    [leads, quotations, navigateWithUrl, loadBootstrap]
  );

  useEffect(() => {
    handleNotificationClickRef.current = handleNotificationClick;
  }, [handleNotificationClick]);

  const notificationsHook = useNotifications({
    userId: currentUser?.id ?? null,
    enabled: authState === "authenticated",
    onIncoming: (n) => {
      showToast(`${n.title} — ${n.body}`, false, {
        label: "View",
        onClick: () => handleNotificationClickRef.current(n),
      });
    },
    onRefreshWorkspace: () => {
      void loadBootstrap().catch(() => {
        // silent background sync
      });
    },
  });

  const notifRef = useRef<typeof notificationsHook | null>(null);
  useEffect(() => {
    notifRef.current = notificationsHook;
  }, [notificationsHook]);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const queryParams = new URLSearchParams(window.location.search);
    const errDesc = hashParams.get("error_description") || queryParams.get("error_description");
    if (errDesc) {
      showToast(errDesc.replace(/\+/g, " "), true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    void checkAuth();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setCurrentUser(null);
        setAuthState("guest");
      } else if (event === "PASSWORD_RECOVERY") {
        setAuthState("recovery");
      } else if (event === "SIGNED_IN" && window.location.hash.includes("type=signup")) {
        window.history.replaceState({}, document.title, window.location.pathname);
        void checkAuth();
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [checkAuth, showToast]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (confirmOpts) return setConfirmOpts(null);
        if (previewQuoteId !== null) return setPreviewQuoteId(null);
        if (projectLeadId !== null) return setProjectLeadId(null);
        if (quoteModal.open) return setQuoteModal({ open: false, quote: null, preselectLeadId: null });
        if (followupModal.open) return setFollowupModal({ open: false, mode: "schedule", lead: null });
        if (leadModal.open) return setLeadModal({ open: false, lead: null });
        if (drawerOpen) setDrawerOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [confirmOpts, previewQuoteId, projectLeadId, quoteModal.open, followupModal.open, leadModal.open, drawerOpen]);

  const replaceLead = useCallback((updated: Lead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  }, []);

  const searchMatches = useCallback(
    (l: Lead) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const hay = `${l.name} ${l.biz} ${l.phone} ${l.email} ${l.req} ${l.source} ${l.cat}`.toLowerCase();
      if (hay.includes(q)) return true;
      if (l.notes.some((n) => n.text.toLowerCase().includes(q))) return true;
      if (quotations.some((qt) => qt.leadId === l.id && `${qt.qNo} ${qt.title}`.toLowerCase().includes(q))) return true;
      return false;
    },
    [searchQuery, quotations]
  );

  const selectedLead = useMemo(() => leads.find((l) => l.id === selectedId) || leads[0] || null, [leads, selectedId]);
  const previewQuote = useMemo(() => quotations.find((q) => q.id === previewQuoteId) || null, [quotations, previewQuoteId]);
  const projectLead = useMemo(() => leads.find((l) => l.id === projectLeadId) || null, [leads, projectLeadId]);

  const fuStats = useMemo(() => {
    const todayItems = leads.filter((l) => {
      const b = followState(l).bucket;
      return b === "overdue" || b === "today";
    });
    return {
      total: todayItems.length,
      overdue: todayItems.filter((l) => followState(l).bucket === "overdue").length,
    };
  }, [leads]);

  const wonThisMonth = useMemo(
    () =>
      leads
        .filter((l) => l.stage === "Won" && inCurrentMonth(l.wonAt || l.updatedAt))
        .reduce((s, l) => s + effectiveDealValue(l, quotations), 0),
    [leads, quotations]
  );

  const clientCount = useMemo(() => leads.filter((l) => l.stage === "Won").length, [leads]);

  function handleNavigate(view: ViewName, presetStage?: string, opts?: { tab?: SettingsTab }) {
    navigateWithUrl(view, presetStage, opts);
  }

  function handleCycleTheme() {
    const next: ThemeMode = theme === "system" ? "light" : theme === "light" ? "dark" : "system";
    setTheme(next);
    showToast(`Theme: ${next === "system" ? "System default" : next === "dark" ? "Dark mode" : "Light mode"}`);
  }

  function handleSelectLead(id: number) {
    setSelectedId(id);
    if (activeView === "dashboard") {
      if (window.innerWidth <= 1180) {
        document.getElementById("detailPanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } else {
      setDrawerOpen(true);
    }
  }

  async function handleLogout() {
    await api.logout();
    setCurrentUser(null);
    setAuthState("guest");
    setDrawerOpen(false);
  }

  async function handleCall(lead: Lead) {
    const tel = sanitizePhoneForTel(lead.phone);
    if (!tel) {
      setConfirmOpts({
        title: "Add a real phone number",
        message: `“${lead.phone || "Empty"}” is masked or incomplete. Edit ${lead.name} to add their real number for calling.`,
        okLabel: "Edit lead",
        okClass: "primary",
        onConfirm: () => setLeadModal({ open: true, lead, focusPhone: true }),
      });
      return;
    }
    try {
      const res = await api.addNote(lead.id, "call", `Initiated phone call to ${lead.phone}.`);
      replaceLead(res.lead);
    } catch {
      // ignore logging failure
    }
    window.location.href = `tel:${tel}`;
    showToast(`Dialing ${lead.name} · Call logged`);
  }

  async function handleWhatsApp(lead: Lead, customText?: string) {
    const wa = sanitizePhoneForWA(lead.phone);
    if (!wa) {
      setConfirmOpts({
        title: "Add a real WhatsApp number",
        message: `“${lead.phone || "Empty"}” is masked or incomplete. Edit ${lead.name} to add a valid 10+ digit number.`,
        okLabel: "Edit lead",
        okClass: "primary",
        onConfirm: () => setLeadModal({ open: true, lead, focusPhone: true }),
      });
      return;
    }
    const first = lead.name.split(/\s+/)[0] || "there";
    const msg =
      customText ||
      `Hi ${first}, this is ${currentUser?.name || "our team"} from ${settings?.brandName || "Nexford Technologies"}. Following up regarding ${lead.req} for ${lead.biz}. Let me know a good time to connect!`;
    try {
      const res = await api.addNote(
        lead.id,
        "whatsapp",
        customText ? "Opened WhatsApp with quotation summary." : "Opened WhatsApp follow-up message."
      );
      replaceLead(res.lead);
    } catch {
      // ignore log failure
    }
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    showToast(`WhatsApp opened for ${lead.name}`);
  }

  async function handleSaveLead(payload: {
    id?: number;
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
  }) {
    try {
      if (payload.id) {
        const res = await api.updateLead(payload.id, payload);
        replaceLead(res.lead);
        setSelectedId(res.lead.id);
        showToast(`Updated ${res.lead.name}`);
      } else {
        const res = await api.createLead(payload);
        setLeads((prev) => [res.lead, ...prev]);
        setSelectedId(res.lead.id);
        showToast(`${res.lead.name} added to ${res.lead.stage}`);
      }
      setLeadModal({ open: false, lead: null });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save lead", true);
    }
  }

  async function handleMoveStage(lead: Lead, stage: Stage) {
    try {
      const res = await api.updateLead(lead.id, { stage });
      replaceLead(res.lead);
      setSelectedId(res.lead.id);
      showToast(`${lead.name} moved to ${stage}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Stage update failed", true);
    }
  }

  async function handleAssigneeChange(lead: Lead, userId: string | null) {
    try {
      const res = await api.updateLead(lead.id, { assignedTo: userId });
      replaceLead(res.lead);
      showToast("Owner updated");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not reassign lead", true);
    }
  }

  function handleMarkLost(lead: Lead) {
    setConfirmOpts({
      title: `Mark ${lead.name} as Lost?`,
      message: "Moves the lead out of the active pipeline while keeping all notes and history searchable under Lost.",
      okLabel: "Mark as Lost",
      okClass: "danger",
      inputLabel: "Lost reason (optional)",
      inputPlaceholder: "e.g. Budget constraint, chose another agency",
      onConfirm: async (reason) => {
        try {
          const res = await api.updateLead(lead.id, { stage: "Lost", lostReason: reason, stageNote: reason });
          replaceLead(res.lead);
          showToast(`${lead.name} marked as Lost`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Update failed", true);
        }
      },
    });
  }

  async function handleReopenLead(lead: Lead) {
    try {
      const res = await api.updateLead(lead.id, { stage: "Interested", stageNote: "Reopened" });
      replaceLead(res.lead);
      showToast(`${lead.name} reopened in Interested`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not reopen lead", true);
    }
  }

  function handleDeleteLead(lead: Lead) {
    const qCnt = quotations.filter((q) => q.leadId === lead.id).length;
    setConfirmOpts({
      title: `Delete ${lead.name}?`,
      message: `Permanently deletes ${lead.biz}, its notes, project${qCnt ? `, and ${qCnt} linked quotation${qCnt === 1 ? "" : "s"}` : ""}.`,
      okLabel: "Delete lead",
      okClass: "danger",
      onConfirm: async () => {
        try {
          await api.deleteLead(lead.id);
          setLeads((prev) => {
            const next = prev.filter((l) => l.id !== lead.id);
            if (selectedId === lead.id) setSelectedId(next[0]?.id ?? null);
            return next;
          });
          setQuotations((prev) => prev.filter((q) => q.leadId !== lead.id));
          setDrawerOpen(false);
          showToast(`Deleted ${lead.name}`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Delete failed", true);
        }
      },
    });
  }

  async function handleAddNote(lead: Lead, type: NoteType, text: string) {
    try {
      const res = await api.addNote(lead.id, type, text);
      replaceLead(res.lead);
      showToast("Note saved");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save note", true);
    }
  }

  async function handleDeleteNote(lead: Lead, noteId: number) {
    try {
      const res = await api.deleteNote(lead.id, noteId);
      replaceLead(res.lead);
      showToast("Note deleted");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete note", true);
    }
  }

  async function handleScheduleFollowup(leadId: number, payload: { followDate: string; followTime: string; followReason: string }) {
    try {
      const res = await api.scheduleFollowup(leadId, payload);
      replaceLead(res.lead);
      setFollowupModal({ open: false, mode: "schedule", lead: null });
      showToast(`Follow-up scheduled for ${res.lead.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not schedule follow-up", true);
    }
  }

  async function handleCompleteFollowup(
    leadId: number,
    payload: { outcome: string; newStage?: Stage; scheduleNext: boolean; nextDate?: string; nextTime?: string; nextReason?: string }
  ) {
    try {
      const res = await api.completeFollowup(leadId, payload);
      replaceLead(res.lead);
      setFollowupModal({ open: false, mode: "complete", lead: null });
      showToast(`Follow-up logged for ${res.lead.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not complete follow-up", true);
    }
  }

  async function handleSaveQuote(payload: {
    id?: number;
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
  }) {
    try {
      if (payload.id) {
        const res = await api.updateQuote(payload.id, payload);
        setQuotations((prev) => prev.map((q) => (q.id === res.quotation.id ? res.quotation : q)));
        replaceLead(res.lead);
        setQuoteModal({ open: false, quote: null, preselectLeadId: null });
        showToast(`Updated ${res.quotation.qNo}`);
      } else {
        const res = await api.createQuote(payload);
        setQuotations((prev) => [res.quotation, ...prev]);
        replaceLead(res.lead);
        setSettings((prev) => (prev ? { ...prev, nextQuoteSeq: Math.max(prev.nextQuoteSeq, res.nextQuoteSeq) } : prev));
        setQuoteModal({ open: false, quote: null, preselectLeadId: null });
        setPreviewQuoteId(res.quotation.id);
        showToast(`Created ${res.quotation.qNo}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save quotation", true);
    }
  }

  async function handleQuoteStatusChange(q: Quotation, status: QuoteStatus) {
    try {
      const res = await api.updateQuote(q.id, { status, syncStage: true });
      setQuotations((prev) => prev.map((x) => (x.id === res.quotation.id ? res.quotation : x)));
      replaceLead(res.lead);
      showToast(`${q.qNo} marked ${status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Status update failed", true);
    }
  }

  async function handleAcceptQuote(q: Quotation) {
    try {
      const res = await api.acceptQuote(q.id);
      setQuotations((prev) => prev.map((x) => (x.id === res.quotation.id ? res.quotation : x)));
      replaceLead(res.lead);
      showToast(`${q.qNo} accepted · ${res.lead.name} moved to Won!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Accept failed", true);
    }
  }

  function handleDeleteQuote(q: Quotation) {
    setConfirmOpts({
      title: `Delete ${q.qNo}?`,
      message: "Remove this quotation permanently? The lead record will stay intact.",
      okLabel: "Delete quotation",
      okClass: "danger",
      onConfirm: async () => {
        try {
          await api.deleteQuote(q.id);
          setQuotations((prev) => prev.filter((x) => x.id !== q.id));
          if (previewQuoteId === q.id) setPreviewQuoteId(null);
          showToast(`Deleted ${q.qNo}`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Delete failed", true);
        }
      },
    });
  }

  async function handleSaveProject(
    leadId: number,
    payload: { name: string; status: ProjectStatus; progress: number; kickoffDate: string; dueDate: string; amountPaid: number; summary: string }
  ) {
    try {
      const res = await api.updateProject(leadId, payload);
      replaceLead(res.lead);
      showToast(`Project saved for ${res.lead.biz}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save project", true);
    }
  }

  async function handleAddPayment(
    leadId: number,
    payload: { amount: number; method: PaymentMethod; reference: string; paidDate: string; note: string }
  ) {
    try {
      const res = await api.addPayment(leadId, payload);
      replaceLead(res.lead);
      showToast(`Recorded payment for ${res.lead.biz}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not record payment", true);
    }
  }

  async function handleDeletePayment(leadId: number, paymentId: number) {
    try {
      const res = await api.deletePayment(leadId, paymentId);
      replaceLead(res.lead);
      showToast("Payment entry removed");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete payment", true);
    }
  }

  function handleCopyText(text: string) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast("Quotation text copied!"))
        .catch(() => showToast("Copy failed — please select text manually", true));
    } else {
      showToast("Clipboard unavailable", true);
    }
  }

  if (authState === "loading") {
    return (
      <SplashScreen
        brandName={settings?.brandName || authInfo?.workspace.brandName || "Nexford Technologies"}
        brandMark={settings?.brandMark || authInfo?.workspace.brandMark || "NF"}
      />
    );
  }

  const splashOverlay = showSplash ? (
    <SplashScreen
      brandName={settings?.brandName || authInfo?.workspace.brandName || "Nexford Technologies"}
      brandMark={settings?.brandMark || authInfo?.workspace.brandMark || "NF"}
      fading={splashFading}
    />
  ) : null;

  if (authState === "pending" && currentUser) {
    return (
      <>
        {splashOverlay}
        <div className="boot-loader">
          <div className="auth-card" style={{ textAlign: "center" }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
              <BrandMark mark="NF" size={48} />
            </div>
            <ShieldAlert size={34} style={{ color: "var(--amber)", margin: "0 auto 10px" }} />
            <h2>Approval pending</h2>
            <p className="sub">
              Hi <b>{currentUser.name}</b> ({currentUser.email}), your account is created and waiting for a workspace owner or admin to activate access in <b>Settings &rarr; Team</b>.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn primary" onClick={() => void checkAuth()}>
                <RefreshCw size={15} /> Check status
              </button>
              <button type="button" className="btn" onClick={() => void handleLogout()}>
                <LogOut size={15} /> Sign out
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (authState === "recovery") {
    return (
      <>
        {splashOverlay}
        <AuthScreen
          workspace={authInfo?.workspace || { brandName: "Nexford Technologies", brandMark: "NF" }}
          initialMode="reset"
          onAuthenticated={async () => {
            await checkAuth();
          }}
          onResetComplete={() => {
            window.history.replaceState({}, document.title, window.location.pathname);
            void checkAuth();
          }}
        />
      </>
    );
  }

  if (authState === "guest" || !currentUser || !settings) {
    return (
      <>
        {splashOverlay}
        <AuthScreen
          workspace={authInfo?.workspace || { brandName: "Nexford Technologies", brandMark: "NF" }}
          onAuthenticated={async (user) => {
            setCurrentUser(user);
            if (!user.isActive) {
              setAuthState("pending");
              return;
            }
            await loadBootstrap();
            setAuthState("authenticated");
            showToast(`Welcome, ${user.name.split(/\s+/)[0]}!`);
          }}
        />
      </>
    );
  }

  const bootstrapData: BootstrapPayload = { settings, users, leads, quotations };

  const detailNode = (
    <LeadDetail
      lead={selectedLead}
      quotations={quotations}
      users={users}
      onEditLead={(l) => setLeadModal({ open: true, lead: l })}
      onDeleteLead={handleDeleteLead}
      onStageChange={handleMoveStage}
      onAssigneeChange={handleAssigneeChange}
      onMarkLost={handleMarkLost}
      onReopenLead={handleReopenLead}
      onAddNote={handleAddNote}
      onDeleteNote={handleDeleteNote}
      onCall={handleCall}
      onWhatsApp={handleWhatsApp}
      onReschedule={(l) => setFollowupModal({ open: true, mode: "schedule", lead: l })}
      onCompleteFollowup={(l) => setFollowupModal({ open: true, mode: "complete", lead: l })}
      onNewQuote={(l) => setQuoteModal({ open: true, quote: null, preselectLeadId: l.id })}
      onViewQuote={(qid) => setPreviewQuoteId(qid)}
      onManageProject={(l) => setProjectLeadId(l.id)}
    />
  );

  return (
    <div className="app">
      {splashOverlay}
      <Sidebar
        activeView={activeView}
        onNavigate={(v, opts) => handleNavigate(v, undefined, opts)}
        settings={settings}
        user={currentUser}
        leadCount={leads.length}
        fuCount={fuStats.total}
        overdueCount={fuStats.overdue}
        quoteCount={quotations.length}
        clientCount={clientCount}
        wonThisMonth={wonThisMonth}
        theme={theme}
        onCycleTheme={handleCycleTheme}
        onLogout={() => void handleLogout()}
        canInstall={pwa.canInstall}
        onInstall={() => void pwa.promptInstall()}
      />

      <main className="main">
        <PwaBanners isOffline={pwa.isOffline} updateAvailable={pwa.updateAvailable} onApplyUpdate={pwa.applyUpdate} />
        <Topbar
          activeView={activeView}
          user={currentUser}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
          leads={leads}
          quotations={quotations}
          notifications={notificationsHook.notifications}
          unreadCount={notificationsHook.unreadCount}
          browserPermission={notificationsHook.browserPermission}
          onEnableBrowserAlerts={async () => {
            const res = await notificationsHook.enableBrowserAlerts();
            if (res === "granted") showToast("Device notifications enabled");
            else if (res === "denied") showToast("Permission blocked in browser settings", true);
            return res;
          }}
          onNotificationClick={handleNotificationClick}
          onMarkAllRead={() => void notificationsHook.markAllRead()}
          onClearRead={() => void notificationsHook.clearRead()}
          onDeleteNotification={(id) => void notificationsHook.removeNotification(id)}
          onAddLead={() => setLeadModal({ open: true, lead: null })}
          onOpenLead={handleSelectLead}
          onCompleteFollowup={(lid) => {
            const l = leads.find((x) => x.id === lid) || null;
            if (l) setFollowupModal({ open: true, mode: "complete", lead: l });
          }}
          onOpenQuote={(qid) => setPreviewQuoteId(qid)}
          onNavigate={(v) => handleNavigate(v)}
        />

        {activeView === "dashboard" && (
          <DashboardView
            leads={leads}
            quotations={quotations}
            selectedId={selectedId}
            searchMatches={searchMatches}
            onSelectLead={handleSelectLead}
            onMoveStage={handleMoveStage}
            onNavigate={handleNavigate}
            onScheduleNew={() => setFollowupModal({ open: true, mode: "schedule", lead: null })}
            onCompleteFollowup={(l) => setFollowupModal({ open: true, mode: "complete", lead: l })}
            onRescheduleFollowup={(l) => setFollowupModal({ open: true, mode: "schedule", lead: l })}
            onCall={handleCall}
            onWhatsApp={handleWhatsApp}
            detailNode={detailNode}
          />
        )}

        {activeView === "leads" && (
          <LeadsView
            leads={leads}
            quotations={quotations}
            users={users}
            selectedId={selectedId}
            stageFilter={leadStageFilter}
            onStageFilterChange={setLeadStageFilter}
            searchQuery={searchQuery}
            searchMatches={searchMatches}
            onClearSearch={() => setSearchQuery("")}
            onSelectLead={handleSelectLead}
            onMoveStage={handleMoveStage}
            onEditLead={(l) => setLeadModal({ open: true, lead: l })}
            onAddLead={() => setLeadModal({ open: true, lead: null })}
            onCall={handleCall}
            onWhatsApp={handleWhatsApp}
          />
        )}

        {activeView === "followups" && (
          <FollowupsView
            leads={leads}
            searchMatches={searchMatches}
            onSelectLead={handleSelectLead}
            onScheduleNew={() => setFollowupModal({ open: true, mode: "schedule", lead: null })}
            onComplete={(l) => setFollowupModal({ open: true, mode: "complete", lead: l })}
            onReschedule={(l) => setFollowupModal({ open: true, mode: "schedule", lead: l })}
            onCall={handleCall}
            onWhatsApp={handleWhatsApp}
          />
        )}

        {activeView === "quotations" && (
          <QuotationsView
            quotations={quotations}
            leads={leads}
            searchQuery={searchQuery}
            onNewQuote={() => {
              if (!leads.length) {
                showToast("Add a lead first before creating a quotation.", true);
                return;
              }
              setQuoteModal({ open: true, quote: null, preselectLeadId: selectedId });
            }}
            onViewQuote={(qid) => setPreviewQuoteId(qid)}
            onEditQuote={(q) => setQuoteModal({ open: true, quote: q, preselectLeadId: q.leadId })}
            onStatusChange={handleQuoteStatusChange}
            onAcceptQuote={handleAcceptQuote}
            onWhatsAppQuote={(q) => {
              const l = leads.find((x) => x.id === q.leadId);
              if (l) void handleWhatsApp(l, buildQuotePlainText(q, l, settings.brandName));
            }}
            onDeleteQuote={handleDeleteQuote}
          />
        )}

        {activeView === "clients" && (
          <ClientsView
            leads={leads}
            quotations={quotations}
            searchMatches={searchMatches}
            onManageProject={(l) => setProjectLeadId(l.id)}
            onSelectLead={handleSelectLead}
            onViewQuote={(qid) => setPreviewQuoteId(qid)}
            onWhatsApp={handleWhatsApp}
          />
        )}

        {activeView === "reports" && <ReportsView data={bootstrapData} />}

        {activeView === "settings" && (
          <SettingsView
            data={bootstrapData}
            currentUser={currentUser}
            theme={theme}
            onThemeChange={setTheme}
            onSettingsUpdated={(s) => {
              setSettings(s);
              document.title = `${s.brandName} — Sales CRM`;
            }}
            onUsersUpdated={(nextUsers) => {
              setUsers(nextUsers);
              const me = nextUsers.find((u) => u.id === currentUser.id);
              if (me) setCurrentUser(me);
            }}
            onBootstrapReplaced={applyBootstrap}
            onToast={showToast}
            onConfirm={setConfirmOpts}
            canInstall={pwa.canInstall}
            isInstalled={pwa.isInstalled}
            isIosInstallable={pwa.isIosInstallable}
            onInstall={() => void pwa.promptInstall()}
            onLogout={() => void handleLogout()}
            activeTab={settingsTab}
            onTabChange={(nextTab) => {
              setSettingsTab(nextTab);
              const params = new URLSearchParams();
              params.set("view", "settings");
              if (nextTab !== "workspace") params.set("tab", nextTab);
              window.history.replaceState({ view: "settings", tab: nextTab }, "", `${window.location.pathname}?${params.toString()}`);
            }}
            browserPermission={notificationsHook.browserPermission}
            browserAlertsEnabled={notificationsHook.browserAlertsEnabled}
            onEnableBrowserAlerts={notificationsHook.enableBrowserAlerts}
            onToggleBrowserAlerts={notificationsHook.toggleBrowserAlerts}
            onSendTestNotification={notificationsHook.sendTestNotification}
            notificationCount={notificationsHook.notifications.length}
            unreadNotificationCount={notificationsHook.unreadCount}
          />
        )}
      </main>

      {drawerOpen && (
        <div className="drawer-overlay" onClick={(e) => e.target === e.currentTarget && setDrawerOpen(false)}>
          <div className="drawer" role="dialog" aria-modal="true" aria-label="Lead details">
            <div className="drawer-bar">
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setDrawerOpen(false);
                  navigateWithUrl("dashboard", undefined, { skipScroll: true });
                  window.setTimeout(() => document.getElementById("detailPanel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 90);
                }}
              >
                Open in Pipeline
              </button>
              <button type="button" className="close-x" onClick={() => setDrawerOpen(false)} aria-label="Close">
                &times;
              </button>
            </div>
            {detailNode}
          </div>
        </div>
      )}

      {leadModal.open && (
        <LeadModal
          lead={leadModal.lead}
          users={users}
          currentUserId={currentUser.id}
          focusPhone={leadModal.focusPhone}
          onClose={() => setLeadModal({ open: false, lead: null })}
          onSave={handleSaveLead}
        />
      )}

      {followupModal.open && (
        <FollowupModal
          mode={followupModal.mode}
          lead={followupModal.lead}
          leads={leads}
          onClose={() => setFollowupModal({ open: false, mode: "schedule", lead: null })}
          onSchedule={handleScheduleFollowup}
          onComplete={handleCompleteFollowup}
        />
      )}

      {quoteModal.open && (
        <QuoteModal
          quote={quoteModal.quote}
          leads={leads}
          settings={settings}
          preselectLeadId={quoteModal.preselectLeadId}
          onClose={() => setQuoteModal({ open: false, quote: null, preselectLeadId: null })}
          onSave={handleSaveQuote}
        />
      )}

      {previewQuote && (
        <QuotePreviewModal
          quote={previewQuote}
          lead={leads.find((l) => l.id === previewQuote.leadId)}
          settings={settings}
          owner={currentUser}
          onClose={() => setPreviewQuoteId(null)}
          onEdit={() => {
            const q = previewQuote;
            setPreviewQuoteId(null);
            setQuoteModal({ open: true, quote: q, preselectLeadId: q.leadId });
          }}
          onAccept={() => void handleAcceptQuote(previewQuote)}
          onWhatsApp={(text) => {
            const l = leads.find((x) => x.id === previewQuote.leadId);
            if (l) void handleWhatsApp(l, text);
          }}
          onCopy={handleCopyText}
        />
      )}

      {projectLead && (
        <ProjectModal
          lead={projectLead}
          dealValue={effectiveDealValue(projectLead, quotations)}
          onClose={() => setProjectLeadId(null)}
          onSaveProject={(p) => handleSaveProject(projectLead.id, p)}
          onAddPayment={(p) => handleAddPayment(projectLead.id, p)}
          onDeletePayment={(pid) => handleDeletePayment(projectLead.id, pid)}
        />
      )}

      {confirmOpts && <ConfirmModal options={confirmOpts} onClose={() => setConfirmOpts(null)} />}

      {toast && (
        <div className={`toast${toast.isError ? " error" : ""}`} role="status" aria-live="polite">
          <span className="toast-msg">{toast.msg}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-act"
              onClick={() => {
                const fn = toast.onAction;
                setToast(null);
                fn?.();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
