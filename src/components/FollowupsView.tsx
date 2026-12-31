import { useState } from "react";
import { Calendar, Check, MessageCircle, Phone, Plus } from "lucide-react";
import type { Lead } from "../types";
import { STAGE_STYLE, followState, inrShort, timeToMins } from "../utils";

interface Props {
  leads: Lead[];
  searchMatches: (l: Lead) => boolean;
  onSelectLead: (id: number) => void;
  onScheduleNew: () => void;
  onComplete: (lead: Lead) => void;
  onReschedule: (lead: Lead) => void;
  onCall: (lead: Lead) => void;
  onWhatsApp: (lead: Lead) => void;
}

type FuFilter = "pending" | "overdue" | "today" | "upcoming" | "completed" | "all";

function bySchedule(a: Lead, b: Lead) {
  const da = a.followDate || "9999-99-99";
  const db = b.followDate || "9999-99-99";
  if (da !== db) return da.localeCompare(db);
  return timeToMins(a.followTime) - timeToMins(b.followTime);
}

export default function FollowupsView({
  leads,
  searchMatches,
  onSelectLead,
  onScheduleNew,
  onComplete,
  onReschedule,
  onCall,
  onWhatsApp,
}: Props) {
  const [filter, setFilter] = useState<FuFilter>("pending");

  const searchable = leads.filter(searchMatches);
  const overdue = searchable.filter((l) => followState(l).bucket === "overdue").sort(bySchedule);
  const today = searchable.filter((l) => followState(l).bucket === "today").sort(bySchedule);
  const tomorrow = searchable.filter((l) => followState(l).bucket === "tomorrow").sort(bySchedule);
  const upcoming = searchable.filter((l) => followState(l).bucket === "upcoming").sort(bySchedule);
  const completed = searchable
    .filter((l) => l.followDone && l.stage !== "Lost")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const unscheduled = searchable.filter((l) => followState(l).bucket === "none" && l.stage !== "Lost");

  const tabs: { key: FuFilter; label: string; count: number }[] = [
    { key: "pending", label: "Pending", count: overdue.length + today.length + tomorrow.length + upcoming.length },
    { key: "overdue", label: "Overdue", count: overdue.length },
    { key: "today", label: "Today", count: today.length },
    { key: "upcoming", label: "Upcoming", count: tomorrow.length + upcoming.length },
    { key: "completed", label: "Completed", count: completed.length },
    { key: "all", label: "All Active", count: overdue.length + today.length + tomorrow.length + upcoming.length + unscheduled.length },
  ];

  const groups: { title: string; items: Lead[]; cls: string }[] =
    filter === "pending"
      ? [
          { title: "Overdue", items: overdue, cls: "overdue" },
          { title: "Today", items: today, cls: "" },
          { title: "Tomorrow", items: tomorrow, cls: "" },
          { title: "Later", items: upcoming, cls: "" },
        ]
      : filter === "overdue"
        ? [{ title: "Overdue", items: overdue, cls: "overdue" }]
        : filter === "today"
          ? [{ title: "Today", items: today, cls: "" }]
          : filter === "upcoming"
            ? [
                { title: "Tomorrow", items: tomorrow, cls: "" },
                { title: "Later", items: upcoming, cls: "" },
              ]
            : filter === "completed"
              ? [{ title: "Completed & Won", items: completed, cls: "" }]
              : [
                  { title: "Overdue", items: overdue, cls: "overdue" },
                  { title: "Today", items: today, cls: "" },
                  { title: "Tomorrow", items: tomorrow, cls: "" },
                  { title: "Later", items: upcoming, cls: "" },
                  { title: "Unscheduled", items: unscheduled, cls: "" },
                ];

  const visibleGroups = groups.filter((g) => g.items.length > 0);

  return (
    <div className="panel view-enter">
      <div className="panel-head">
        <div>
          <h2>Follow-up Schedule</h2>
          <p className="hint">Calls and messages lined up in chronological order.</p>
        </div>
        <div className="spacer" />
        <button type="button" className="btn sm primary" onClick={onScheduleNew}>
          <Plus size={14} /> Schedule Follow-up
        </button>
      </div>

      <div className="chips" style={{ marginBottom: 16 }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`chip${filter === t.key ? " active" : ""}`}
            onClick={() => setFilter(t.key)}
          >
            {t.label}
            <span className="cn">{t.count}</span>
          </button>
        ))}
      </div>

      {visibleGroups.length === 0 ? (
        <div className="empty">No follow-ups in this filter.</div>
      ) : (
        visibleGroups.map((g) => (
          <div key={g.title}>
            <p className={`group-label ${g.cls}`}>
              {g.title} &middot; {g.items.length}
            </p>
            <div className="fu-list">
              {g.items.map((l) => {
                const fs = followState(l);
                const st = STAGE_STYLE[l.stage];
                const done = fs.bucket === "done";
                return (
                  <div key={l.id} className={`fu${fs.bucket === "overdue" ? " is-overdue" : ""}${done ? " done-item" : ""}`}>
                    <div className="time">
                      <b>{fs.timeText}</b>
                      <span className={fs.bucket}>{fs.dateText}</span>
                    </div>
                    <div className="rail">
                      <i />
                    </div>
                    <div className="body" onClick={() => onSelectLead(l.id)}>
                      <b>{l.name}</b> <span className="biz">&middot; {l.biz}</span>
                      <p>{l.followReason || `Follow up regarding ${l.req}`}</p>
                      <div className="fu-tags">
                        <span className="tag" style={{ background: st.bg, color: st.fg }}>
                          {l.stage}
                        </span>
                        <span className="tag" style={{ background: "var(--surface2)", color: "var(--muted)" }}>
                          {inrShort(l.budget)}
                        </span>
                      </div>
                    </div>
                    <div className="acts">
                      {!done && (
                        <button type="button" className="mini-btn ok" title="Complete & log outcome" onClick={() => onComplete(l)}>
                          <Check size={14} />
                        </button>
                      )}
                      <button type="button" className="mini-btn" title={done ? "Schedule next" : "Reschedule"} onClick={() => onReschedule(l)}>
                        <Calendar size={14} />
                      </button>
                      <button type="button" className="mini-btn" title="Call" onClick={() => onCall(l)}>
                        <Phone size={14} />
                      </button>
                      <button type="button" className="mini-btn wa" title="WhatsApp" onClick={() => onWhatsApp(l)}>
                        <MessageCircle size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
