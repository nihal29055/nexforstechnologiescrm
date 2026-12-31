import { useEffect, useRef, useState } from "react";
import { Bell, Check, Plus, Search } from "lucide-react";
import type { Lead, Quotation, User, ViewName } from "../types";
import { followState, formatShortDate, inrShort, isQuoteExpiringSoon } from "../utils";

interface Props {
  activeView: ViewName;
  user: User;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  leads: Lead[];
  quotations: Quotation[];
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
  settings: ["Settings", "Workspace configuration, team accounts, security, and backups."],
};

export default function Topbar({
  activeView,
  user,
  searchQuery,
  onSearchChange,
  searchInputRef,
  leads,
  quotations,
  onAddLead,
  onOpenLead,
  onCompleteFollowup,
  onOpenQuote,
  onNavigate,
}: Props) {
  const [popoverOpen, setPopoverOpen] = useState(false);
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
  const totalAlerts = pendingFollowups.length + expiringQuotes.length;

  return (
    <header className="topbar">
      <div className="titles">
        <h1>{title}</h1>
        <p className="sub">{sub}</p>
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
            className="icon-btn"
            aria-label="Notifications"
            aria-expanded={popoverOpen}
            onClick={() => setPopoverOpen((v) => !v)}
          >
            <Bell size={18} />
            {totalAlerts > 0 && <span className="badge-num">{totalAlerts > 99 ? "99+" : totalAlerts}</span>}
          </button>

          {popoverOpen && (
            <div className="popover" role="region" aria-label="Reminders">
              <div className="popover-head">
                <b>Reminders</b>
                <button
                  type="button"
                  className="link-btn"
                  style={{ fontSize: 12.5, minHeight: 28, padding: "2px 6px" }}
                  onClick={() => {
                    setPopoverOpen(false);
                    onNavigate("followups");
                  }}
                >
                  All follow-ups
                </button>
              </div>
              <div className="popover-list">
                {totalAlerts === 0 ? (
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
