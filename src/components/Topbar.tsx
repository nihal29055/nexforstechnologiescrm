import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  Briefcase,
  Check,
  CheckCheck,
  FileText,
  IndianRupee,
  Phone,
  Plus,
  Search,
  Settings as SettingsIcon,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { AppNotification, Lead, NotificationCategory, Quotation, User, ViewName } from "../types";
import { followState, formatRelativeTime, formatShortDate, inrShort, isQuoteExpiringSoon } from "../utils";

interface Props {
  activeView: ViewName;
  user: User;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  leads: Lead[];
  quotations: Quotation[];
  notifications: AppNotification[];
  unreadCount: number;
  browserPermission: NotificationPermission | "unsupported";
  onEnableBrowserAlerts: () => Promise<NotificationPermission | "unsupported">;
  onNotificationClick: (n: AppNotification) => void;
  onMarkAllRead: () => void;
  onClearRead: () => void;
  onDeleteNotification: (id: number) => void;
  onAddLead: () => void;
  onOpenLead: (leadId: number) => void;
  onCompleteFollowup: (leadId: number) => void;
  onOpenQuote: (quoteId: number) => void;
  onNavigate: (view: ViewName) => void;
}

const VIEW_TITLES: Record<Exclude<ViewName, "dashboard">, [string, string]> = {
  leads: ["Leads", "Every sales call and enquiry in one place."],
  followups: ["Follow-ups", "Stay on top of calls and messages day by day."],
  quotations: ["Quotations", "Create, print, share, and track client proposals."],
  clients: ["Clients", "Won deals, project delivery progress, and payment ledger."],
  reports: ["Reports", "Conversion funnel, monthly revenue trends, and team performance."],
  settings: ["Settings", "Workspace configuration, team accounts, notifications, and backups."],
};

function CategoryIcon({ cat }: { cat: NotificationCategory }) {
  switch (cat) {
    case "followup":
      return <Phone size={14} />;
    case "quote":
      return <FileText size={14} />;
    case "client":
      return <Briefcase size={14} />;
    case "payment":
      return <IndianRupee size={14} />;
    case "team":
      return <UserPlus size={14} />;
    case "settings":
      return <SettingsIcon size={14} />;
    default:
      return <Users size={14} />;
  }
}

export default function Topbar({
  activeView,
  user,
  searchQuery,
  onSearchChange,
  searchInputRef,
  leads,
  quotations,
  notifications,
  unreadCount,
  browserPermission,
  onEnableBrowserAlerts,
  onNotificationClick,
  onMarkAllRead,
  onClearRead,
  onDeleteNotification,
  onAddLead,
  onOpenLead,
  onCompleteFollowup,
  onOpenQuote,
  onNavigate,
}: Props) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popTab, setPopTab] = useState<"activity" | "reminders">("activity");
  const popWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popWrapRef.current && !popWrapRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setPopoverOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const hour = new Date().getHours();
  const greeting = `${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, ${user.name.split(/\s+/)[0]}`;
  const title = activeView === "dashboard" ? greeting : VIEW_TITLES[activeView][0];
  const sub =
    activeView === "dashboard"
      ? `${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · Here is your sales pipeline at a glance.`
      : VIEW_TITLES[activeView][1];

  const pendingFollowups = leads
    .filter((l) => {
      const b = followState(l).bucket;
      return b === "overdue" || b === "today";
    })
    .sort((a, b) => {
      const fa = followState(a);
      const fb = followState(b);
      if (fa.bucket !== fb.bucket) return fa.bucket === "overdue" ? -1 : 1;
      return (a.followTime || "99:99").localeCompare(b.followTime || "99:99");
    });

  const expiringQuotes = quotations.filter(isQuoteExpiringSoon);
  const reminderCount = pendingFollowups.length + expiringQuotes.length;
  const totalBadge = unreadCount + reminderCount;
  const hasReadItems = notifications.some((n) => n.isRead);
  const searchIgnoredView = (activeView === "reports" || activeView === "settings") && searchQuery.trim().length > 0;

  return (
    <header className="topbar">
      <div className="titles">
        <h1>{title}</h1>
        <p className="sub">{sub}</p>
        {searchIgnoredView && (
          <button type="button" className="search-jump-pill" onClick={() => onNavigate("leads")}>
            Search &ldquo;{searchQuery.trim()}&rdquo; in Leads &rarr;
          </button>
        )}
      </div>

      <div className="actions">
        <label className="search">
          <Search size={17} />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search leads, quotes… (Ctrl+K)"
            aria-label="Search leads and quotations"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => {
                onSearchChange("");
                searchInputRef.current?.focus();
              }}
            >
              &times;
            </button>
          )}
        </label>

        <div className="popover-wrap" ref={popWrapRef}>
          <button
            type="button"
            className={`icon-btn${unreadCount > 0 ? " has-unread" : ""}`}
            aria-label={`Notifications (${totalBadge})`}
            aria-expanded={popoverOpen}
            onClick={() => {
              const next = !popoverOpen;
              setPopoverOpen(next);
              if (next) {
                setPopTab(unreadCount > 0 || reminderCount === 0 ? "activity" : "reminders");
              }
            }}
          >
            <Bell size={18} />
            {totalBadge > 0 && <span className="badge-num">{totalBadge > 99 ? "99+" : totalBadge}</span>}
          </button>

          {popoverOpen && (
            <div className="popover" role="region" aria-label="Notifications">
              <div className="popover-head">
                <b>Notifications</b>
                <div className="popover-head-acts">
                  {popTab === "activity" && unreadCount > 0 && (
                    <button type="button" className="pop-action-btn" onClick={onMarkAllRead} title="Mark all read">
                      <CheckCheck size={14} /> Read all
                    </button>
                  )}
                  {popTab === "activity" && hasReadItems && unreadCount === 0 && (
                    <button type="button" className="pop-action-btn" onClick={onClearRead} title="Clear read items">
                      <Trash2 size={13} /> Clear
                    </button>
                  )}
                  <button
                    type="button"
                    className="pop-close-btn"
                    aria-label="Close notifications"
                    onClick={() => setPopoverOpen(false)}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="popover-tabs">
                <button
                  type="button"
                  className={popTab === "activity" ? "active" : ""}
                  onClick={() => setPopTab("activity")}
                >
                  Team Activity
                  {unreadCount > 0 && <span className="pt-badge">{unreadCount}</span>}
                </button>
                <button
                  type="button"
                  className={popTab === "reminders" ? "active" : ""}
                  onClick={() => setPopTab("reminders")}
                >
                  Reminders
                  {reminderCount > 0 && <span className="pt-badge warn">{reminderCount}</span>}
                </button>
              </div>

              {popTab === "activity" && browserPermission === "default" && (
                <div className="pop-alert-cta">
                  <span>
                    <BellRing size={14} /> Turn on device alerts for instant updates
                  </span>
                  <button
                    type="button"
                    className="btn sm primary"
                    onClick={() => void onEnableBrowserAlerts()}
                  >
                    Enable
                  </button>
                </div>
              )}

              <div className="popover-list">
                {popTab === "activity" ? (
                  notifications.length === 0 ? (
                    <div className="notif-empty">
                      No team activity yet. New leads, stage updates, quotes, payments, and team changes will show up here live.
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const isSelf = n.actorId === user.id;
                      return (
                        <div
                          key={`act-${n.id}`}
                          className={`notif-item${!n.isRead ? " is-unread" : ""}`}
                          onClick={() => {
                            setPopoverOpen(false);
                            onNotificationClick(n);
                          }}
                        >
                          <span className={`notif-icon cat-${n.category}`}>
                            <CategoryIcon cat={n.category} />
                          </span>
                          <div className="notif-body">
                            <div className="notif-title-row">
                              <b>{n.title}</b>
                              {!n.isRead && <span className="notif-unread-dot" aria-label="Unread" />}
                            </div>
                            <span>{n.body}</span>
                            <div className="notif-meta">
                              <small>{formatRelativeTime(n.createdAt)}</small>
                              {isSelf && <span className="notif-you">You</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="notif-del-btn"
                            title="Dismiss"
                            aria-label="Dismiss notification"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteNotification(n.id);
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })
                  )
                ) : reminderCount === 0 ? (
                  <div className="notif-empty">All caught up! No overdue follow-ups or expiring quotes.</div>
                ) : (
                  <>
                    {pendingFollowups.map((l) => {
                      const fs = followState(l);
                      return (
                        <div
                          key={`fu-${l.id}`}
                          className="notif-item"
                          onClick={() => {
                            setPopoverOpen(false);
                            onOpenLead(l.id);
                          }}
                        >
                          <span className={`notif-dot${fs.bucket === "overdue" ? " overdue" : ""}`} />
                          <div className="notif-body">
                            <b>
                              {l.name} &middot; {l.biz}
                            </b>
                            <span>
                              {fs.bucket === "overdue" ? "Overdue · " : "Today · "}
                              {fs.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="mini-btn ok"
                            title="Complete follow-up"
                            aria-label="Complete follow-up"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPopoverOpen(false);
                              onCompleteFollowup(l.id);
                            }}
                          >
                            <Check size={14} />
                          </button>
                        </div>
                      );
                    })}
                    {expiringQuotes.map((q) => {
                      const lead = leads.find((l) => l.id === q.leadId);
                      return (
                        <div
                          key={`q-${q.id}`}
                          className="notif-item"
                          onClick={() => {
                            setPopoverOpen(false);
                            onOpenQuote(q.id);
                          }}
                        >
                          <span className="notif-dot quote" />
                          <div className="notif-body">
                            <b>{q.qNo} expiring soon</b>
                            <span>
                              {lead ? lead.name : "Client"} &middot; Valid till {formatShortDate(q.validTill)} &middot;{" "}
                              {inrShort(q.total)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div className="pop-foot-link">
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          setPopoverOpen(false);
                          onNavigate("followups");
                        }}
                      >
                        Open all follow-ups &rarr;
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <button type="button" className="btn primary" onClick={onAddLead}>
          <Plus size={17} /> Add Lead
        </button>
      </div>
    </header>
  );
}
