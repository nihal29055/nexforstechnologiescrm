import { useState } from "react";
import { MessageCircle } from "lucide-react";
import type { Lead, ProjectStatus, Quotation } from "../types";
import {
  PROJECT_STATUSES,
  PROJECT_STYLE,
  avColor,
  effectiveDealValue,
  formatShortDate,
  initials,
  inr,
  inrShort,
  primaryQuoteForLead,
} from "../utils";

interface Props {
  leads: Lead[];
  quotations: Quotation[];
  searchMatches: (l: Lead) => boolean;
  onManageProject: (lead: Lead) => void;
  onSelectLead: (id: number) => void;
  onViewQuote: (quoteId: number) => void;
  onWhatsApp: (lead: Lead) => void;
}

export default function ClientsView({
  leads,
  quotations,
  searchMatches,
  onManageProject,
  onSelectLead,
  onViewQuote,
  onWhatsApp,
}: Props) {
  const [filter, setFilter] = useState<"All" | ProjectStatus>("All");

  const wonAll = leads.filter((l) => l.stage === "Won");
  const searchable = wonAll.filter(searchMatches);

  const totalDeal = wonAll.reduce((s, l) => s + effectiveDealValue(l, quotations), 0);
  const totalPaid = wonAll.reduce((s, l) => s + (l.project?.amountPaid || 0), 0);
  const totalPending = Math.max(0, totalDeal - totalPaid);
  const activeProjects = wonAll.filter((l) => (l.project?.status || "Onboarding") !== "Completed").length;

  const list = searchable.filter((l) => filter === "All" || (l.project?.status || "Onboarding") === filter);

  return (
    <div className="panel view-enter">
      <div className="panel-head">
        <div>
          <h2>Clients</h2>
          <p className="hint">
            {wonAll.length} client{wonAll.length === 1 ? "" : "s"} &middot; {activeProjects} active project
            {activeProjects === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <div className="summary-strip">
        <div className="sum-box">
          <span>Total clients</span>
          <b>{wonAll.length}</b>
        </div>
        <div className="sum-box">
          <span>Total deal value</span>
          <b>{inrShort(totalDeal)}</b>
        </div>
        <div className="sum-box">
          <span>Collected</span>
          <b style={{ color: "var(--green)" }}>{inrShort(totalPaid)}</b>
        </div>
        <div className="sum-box">
          <span>Balance pending</span>
          <b style={{ color: totalPending > 0 ? "var(--amber)" : "var(--green)" }}>{inrShort(totalPending)}</b>
        </div>
      </div>

      <div className="chips" style={{ marginBottom: 16 }}>
        {(["All", ...PROJECT_STATUSES] as ("All" | ProjectStatus)[]).map((st) => {
          const count = st === "All" ? searchable.length : searchable.filter((l) => (l.project?.status || "Onboarding") === st).length;
          return (
            <button
              key={st}
              type="button"
              className={`chip${filter === st ? " active" : ""}`}
              onClick={() => setFilter(st)}
            >
              {st}
              <span className="cn">{count}</span>
            </button>
          );
        })}
      </div>

      {list.length === 0 ? (
        <div className="empty">
          No clients in this status yet. Move a lead to <b>Won</b> to track its delivery and payments here.
        </div>
      ) : (
        <div className="cards-grid">
          {list.map((l) => {
            const proj = l.project || {
              name: l.req,
              status: "Onboarding" as ProjectStatus,
              progress: 10,
              kickoffDate: "",
              dueDate: "",
              amountPaid: 0,
              summary: "",
            };
            const ps = PROJECT_STYLE[proj.status];
            const dv = effectiveDealValue(l, quotations);
            const paid = proj.amountPaid || 0;
            const bal = Math.max(0, dv - paid);
            const q = primaryQuoteForLead(quotations, l.id);

            return (
              <div key={l.id} className="q-card">
                <div className="client-card-head">
                  <span className="avatar" style={{ background: avColor(l.id) }}>
                    {initials(l.name)}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <h3 style={{ margin: 0 }}>{l.biz}</h3>
                      <span className="pill" style={{ background: ps.bg, color: ps.fg, fontSize: 11, padding: "3px 9px" }}>
                        {proj.status}
                      </span>
                    </div>
                    <p className="biz">
                      {l.name} &middot; {l.req}
                    </p>
                  </div>
                </div>

                <div className="client-pay-row">
                  <div>
                    <span>Deal value</span>
                    <b>{inr(dv)}</b>
                  </div>
                  <div>
                    <span>Received</span>
                    <b style={{ color: "var(--green)" }}>{inr(paid)}</b>
                  </div>
                  <div>
                    <span>Balance</span>
                    <b style={{ color: bal > 0 ? "var(--amber)" : "var(--green)" }}>{inr(bal)}</b>
                  </div>
                </div>

                <div className="progress">
                  <i style={{ width: `${Math.min(100, Math.max(0, proj.progress))}%` }} />
                </div>
                <p className="biz">
                  <b>{proj.name}</b> &middot; {proj.progress}% complete
                </p>
                {(proj.kickoffDate || proj.dueDate) && (
                  <p className="biz" style={{ fontSize: 12, marginTop: 4 }}>
                    {proj.kickoffDate ? `Kickoff ${formatShortDate(proj.kickoffDate)}` : ""}
                    {proj.kickoffDate && proj.dueDate ? " · " : ""}
                    {proj.dueDate ? `Due ${formatShortDate(proj.dueDate)}` : ""}
                  </p>
                )}

                <div className="card-acts">
                  <button type="button" className="btn sm primary" onClick={() => onManageProject(l)}>
                    Project &amp; Payments
                  </button>
                  <button type="button" className="btn sm" onClick={() => onSelectLead(l.id)}>
                    Lead
                  </button>
                  {q && (
                    <button type="button" className="btn sm" onClick={() => onViewQuote(q.id)}>
                      Quote
                    </button>
                  )}
                  <button type="button" className="mini-btn wa" title="WhatsApp" onClick={() => onWhatsApp(l)}>
                    <MessageCircle size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
