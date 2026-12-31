import { useState, type ReactNode } from "react";
import { Calendar, Check, Clock, FileText, IndianRupee, MessageCircle, Phone, Users } from "lucide-react";
import type { Category, Lead, Quotation, Stage, ViewName } from "../types";
import {
  ACTIVE_STAGES,
  STAGE_STYLE,
  avColor,
  effectiveDealValue,
  followState,
  inCurrentMonth,
  initials,
  inr,
  inrShort,
  isWithinDays,
} from "../utils";

interface Props {
  leads: Lead[];
  quotations: Quotation[];
  selectedId: number | null;
  searchMatches: (l: Lead) => boolean;
  onSelectLead: (id: number) => void;
  onMoveStage: (lead: Lead, stage: Stage) => void;
  onNavigate: (view: ViewName, presetStage?: string) => void;
  onScheduleNew: () => void;
  onCompleteFollowup: (lead: Lead) => void;
  onRescheduleFollowup: (lead: Lead) => void;
  onCall: (lead: Lead) => void;
  onWhatsApp: (lead: Lead) => void;
  detailNode: ReactNode;
}

const CAT_CHIPS: { key: "All" | Category; label: string }[] = [
  { key: "All", label: "All" },
  { key: "Website", label: "Website" },
  { key: "Ads", label: "Ads" },
  { key: "Social", label: "Social Media" },
  { key: "E-commerce", label: "E-commerce" },
];

export default function DashboardView({
  leads,
  quotations,
  selectedId,
  searchMatches,
  onSelectLead,
  onMoveStage,
  onNavigate,
  onScheduleNew,
  onCompleteFollowup,
  onRescheduleFollowup,
  onCall,
  onWhatsApp,
  detailNode,
}: Props) {
  const [activeCat, setActiveCat] = useState<"All" | Category>("All");
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dropStage, setDropStage] = useState<Stage | null>(null);

  const boardMatches = (l: Lead) => (activeCat === "All" || l.cat === activeCat) && searchMatches(l);

  const pendingToday = leads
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
  const overdueCount = pendingToday.filter((l) => followState(l).bucket === "overdue").length;
  const addedThisWeek = leads.filter((l) => isWithinDays(l.createdAt, 7)).length;
  const sentQuotes = quotations.filter((q) => q.status !== "Draft");
  const totalQuoted = sentQuotes.reduce((s, q) => s + q.total, 0);
  const wonLeads = leads.filter((l) => l.stage === "Won");
  const wonMonthVal = wonLeads
    .filter((l) => inCurrentMonth(l.wonAt || l.updatedAt))
    .reduce((s, l) => s + effectiveDealValue(l, quotations), 0);
  const openLeads = leads.filter((l) => l.stage !== "Won" && l.stage !== "Lost");
  const pipelineVal = openLeads.reduce((s, l) => s + l.budget, 0);
  const lostCount = leads.filter((l) => l.stage === "Lost").length;

  const recentLeads = leads
    .filter(boardMatches)
    .slice()
    .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt) || b.id - a.id)
    .slice(0, 6);

  return (
    <div className="view-enter">
      <div className="kpis">
        <button type="button" className="kpi" onClick={() => onNavigate("leads", "All")}>
          <div className="kpi-top">
            <span className="label">Total Leads</span>
            <span className="badge t-indigo"><Users size={18} /></span>
          </div>
          <div className="value">{leads.length}</div>
          <p className="delta">
            <b>+{addedThisWeek}</b> added this week{lostCount > 0 ? ` · ${lostCount} lost` : ""}
          </p>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate("followups")}>
          <div className="kpi-top">
            <span className="label">Follow-ups Today</span>
            <span className="badge t-amber"><Phone size={18} /></span>
          </div>
          <div className="value">{pendingToday.length}</div>
          <p className="delta">
            {pendingToday.length === 0 ? (
              <b>All caught up!</b>
            ) : overdueCount > 0 ? (
              <>
                <b className="warn">{overdueCount} overdue</b> &middot; {pendingToday.length - overdueCount} due today
              </>
            ) : (
              "All on track today"
            )}
          </p>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate("quotations")}>
          <div className="kpi-top">
            <span className="label">Quotations Sent</span>
            <span className="badge t-teal"><FileText size={18} /></span>
          </div>
          <div className="value">{sentQuotes.length}</div>
          <p className="delta">{inrShort(totalQuoted)} total quoted</p>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate("clients")}>
          <div className="kpi-top">
            <span className="label">Won Deals</span>
            <span className="badge t-green"><Check size={18} /></span>
          </div>
          <div className="value">{wonLeads.length}</div>
          <p className="delta">
            <b>{inrShort(wonMonthVal)}</b> closed this month
          </p>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate("leads", "Open")}>
          <div className="kpi-top">
            <span className="label">Pipeline Value</span>
            <span className="badge t-violet"><IndianRupee size={18} /></span>
          </div>
          <div className="value">{inrShort(pipelineVal)}</div>
          <p className="delta">
            {openLeads.length} open deal{openLeads.length === 1 ? "" : "s"}
          </p>
        </button>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Sales Pipeline</h2>
            <p className="hint">Drag cards between stages to move deals, or tap a card to manage details below.</p>
          </div>
          <div className="spacer" />
          {lostCount > 0 && (
            <button type="button" className="link-btn" onClick={() => onNavigate("leads", "Lost")}>
              {lostCount} lost lead{lostCount === 1 ? "" : "s"}
            </button>
          )}
          <div className="chips">
            {CAT_CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`chip${activeCat === c.key ? " active" : ""}`}
                onClick={() => setActiveCat(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="board">
          {ACTIVE_STAGES.map((stage) => {
            const items = leads.filter((l) => l.stage === stage && boardMatches(l));
            const sum = items.reduce((s, l) => s + (stage === "Won" ? effectiveDealValue(l, quotations) : l.budget), 0);
            const st = STAGE_STYLE[stage];
            return (
              <div
                key={stage}
                className={`stage${dropStage === stage ? " drag-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dropStage !== stage) setDropStage(stage);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropStage(null);
                  const id = draggedId ?? Number(e.dataTransfer.getData("text/plain"));
                  const lead = leads.find((l) => l.id === id);
                  if (lead && lead.stage !== stage) onMoveStage(lead, stage);
                  setDraggedId(null);
                }}
              >
                <div className="stage-head">
                  <span className="dot" style={{ background: st.dot }} />
                  <b>{stage}</b>
                  <span className="n">{items.length}</span>
                  <span className="sum">{sum > 0 ? inrShort(sum) : ""}</span>
                </div>
                {items.length === 0 ? (
                  <div className="empty">Drop a lead here</div>
                ) : (
                  items.map((l) => {
                    const fs = followState(l);
                    const val = stage === "Won" ? effectiveDealValue(l, quotations) : l.budget;
                    return (
                      <div
                        key={l.id}
                        className={`lead-card${l.id === selectedId ? " selected" : ""}${draggedId === l.id ? " dragging" : ""}`}
                        draggable
                        tabIndex={0}
                        role="button"
                        onDragStart={(e) => {
                          setDraggedId(l.id);
                          e.dataTransfer.setData("text/plain", String(l.id));
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropStage(null);
                        }}
                        onClick={() => onSelectLead(l.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectLead(l.id);
                          }
                        }}
                      >
                        <span className="row1">
                          <span className="avatar" style={{ background: avColor(l.id) }}>
                            {initials(l.name)}
                          </span>
                          <span className="who">
                            <b>{l.name}</b>
                            <span>{l.biz}</span>
                          </span>
                          <span className="budget">{inrShort(val)}</span>
                        </span>
                        <span className="req">{l.req}</span>
                        <span className="meta">
                          <span className="tag" style={{ background: st.bg, color: st.fg }}>
                            {l.stage}
                          </span>
                          <span className={`due ${fs.bucket}`}>
                            <Clock size={13} /> {fs.label}
                          </span>
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="split">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Follow-ups Today</h2>
              <p className="hint">
                {pendingToday.length > 0
                  ? `${pendingToday.length} pending${overdueCount ? ` · ${overdueCount} overdue` : ""}`
                  : "Zero pending calls today"}
              </p>
            </div>
            <div className="spacer" />
            <button type="button" className="btn sm" onClick={onScheduleNew}>
              + Schedule
            </button>
            <button type="button" className="link-btn" onClick={() => onNavigate("followups")}>
              View all
            </button>
          </div>
          <div className="fu-list">
            {pendingToday.length === 0 ? (
              <div className="empty">All caught up! No pending follow-ups for today.</div>
            ) : (
              pendingToday.map((l) => {
                const fs = followState(l);
                const st = STAGE_STYLE[l.stage];
                return (
                  <div key={l.id} className={`fu${fs.bucket === "overdue" ? " is-overdue" : ""}`}>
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
                      <button type="button" className="mini-btn ok" title="Mark done" onClick={() => onCompleteFollowup(l)}>
                        <Check size={14} />
                      </button>
                      <button type="button" className="mini-btn" title="Reschedule" onClick={() => onRescheduleFollowup(l)}>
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
              })
            )}
          </div>
        </div>

        <div className="panel" id="detailPanel">
          {detailNode}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Recent Leads</h2>
            <p className="hint">Latest updated sales calls and enquiries</p>
          </div>
          <div className="spacer" />
          <button type="button" className="link-btn" onClick={() => onNavigate("leads")}>
            View all leads
          </button>
        </div>
        <div className="table-wrap">
          <table className="leads-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Phone</th>
                <th>Requirement</th>
                <th>Budget</th>
                <th>Status</th>
                <th>Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {recentLeads.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", color: "var(--muted)", padding: 26 }}>
                    No leads match your current filter.
                  </td>
                </tr>
              ) : (
                recentLeads.map((l) => {
                  const st = STAGE_STYLE[l.stage];
                  const fs = followState(l);
                  const val = l.stage === "Won" ? effectiveDealValue(l, quotations) : l.budget;
                  return (
                    <tr
                      key={l.id}
                      className={`row-click${l.id === selectedId ? " selected" : ""}`}
                      tabIndex={0}
                      onClick={() => onSelectLead(l.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectLead(l.id);
                        }
                      }}
                    >
                      <td>
                        <span className="person">
                          <span className="avatar" style={{ background: avColor(l.id) }}>
                            {initials(l.name)}
                          </span>
                          <span>
                            <b>{l.name}</b>
                            <span>{l.biz}</span>
                          </span>
                        </span>
                      </td>
                      <td data-label="Phone"><span className="phone">{l.phone || "—"}</span></td>
                      <td data-label="Requirement">
                        <span className="reqcell">
                          {l.req}
                          <small>via {l.source}</small>
                        </span>
                      </td>
                      <td data-label="Budget"><span className="money">{inr(val)}</span></td>
                      <td data-label="Status">
                        <span className="pill" style={{ background: st.bg, color: st.fg }}>
                          {l.stage}
                        </span>
                      </td>
                      <td data-label="Follow-up">
                        <span className={`due ${fs.bucket}`}>
                          <Clock size={13} /> {fs.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
