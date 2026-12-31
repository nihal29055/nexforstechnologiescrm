import { useMemo, useState } from "react";
import { Clock, Download, MessageCircle, Pencil, Phone, Plus } from "lucide-react";
import type { Category, Lead, Quotation, Stage, User } from "../types";
import { downloadLeadsCsv } from "../exports";
import {
  ALL_STAGES,
  CATEGORIES,
  STAGE_STYLE,
  avColor,
  effectiveDealValue,
  followState,
  initials,
  inr,
  timeToMins,
} from "../utils";

interface Props {
  leads: Lead[];
  quotations: Quotation[];
  users: User[];
  selectedId: number | null;
  stageFilter: string;
  onStageFilterChange: (stage: string) => void;
  searchQuery: string;
  searchMatches: (l: Lead) => boolean;
  onClearSearch: () => void;
  onSelectLead: (id: number) => void;
  onMoveStage: (lead: Lead, stage: Stage) => void;
  onEditLead: (lead: Lead) => void;
  onAddLead: () => void;
  onCall: (lead: Lead) => void;
  onWhatsApp: (lead: Lead) => void;
}

export default function LeadsView({
  leads,
  quotations,
  users,
  selectedId,
  stageFilter,
  onStageFilterChange,
  searchQuery,
  searchMatches,
  onClearSearch,
  onSelectLead,
  onMoveStage,
  onEditLead,
  onAddLead,
  onCall,
  onWhatsApp,
}: Props) {
  const [catFilter, setCatFilter] = useState<"All" | Category>("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [ownerFilter, setOwnerFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");

  const sources = useMemo(() => Array.from(new Set(leads.map((l) => l.source).filter(Boolean))).sort(), [leads]);

  const filtered = useMemo(() => {
    const list = leads.filter((l) => {
      if (!searchMatches(l)) return false;
      if (stageFilter === "Open" && (l.stage === "Won" || l.stage === "Lost")) return false;
      if (stageFilter !== "All" && stageFilter !== "Open" && l.stage !== stageFilter) return false;
      if (catFilter !== "All" && l.cat !== catFilter) return false;
      if (sourceFilter !== "All" && l.source !== sourceFilter) return false;
      if (ownerFilter !== "All" && String(l.assignedTo ?? "") !== ownerFilter) return false;
      return true;
    });
    const copy = list.slice();
    if (sortBy === "budget_desc") copy.sort((a, b) => b.budget - a.budget);
    else if (sortBy === "budget_asc") copy.sort((a, b) => a.budget - b.budget);
    else if (sortBy === "name") copy.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === "followup") {
      const rank = { overdue: 0, today: 1, tomorrow: 2, upcoming: 3, none: 4, done: 5 };
      copy.sort((a, b) => {
        const fa = followState(a);
        const fb = followState(b);
        if (rank[fa.bucket] !== rank[fb.bucket]) return rank[fa.bucket] - rank[fb.bucket];
        if (a.followDate !== b.followDate) return (a.followDate || "9999").localeCompare(b.followDate || "9999");
        return timeToMins(a.followTime) - timeToMins(b.followTime);
      });
    } else {
      copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
    }
    return copy;
  }, [leads, searchMatches, stageFilter, catFilter, sourceFilter, ownerFilter, sortBy]);

  const hasFilters = stageFilter !== "All" || catFilter !== "All" || sourceFilter !== "All" || ownerFilter !== "All" || Boolean(searchQuery);

  const stageChips = ["All", "Open", ...ALL_STAGES];

  return (
    <div className="panel view-enter">
      <div className="panel-head">
        <div>
          <h2>All Leads</h2>
          <p className="hint">
            {filtered.length} of {leads.length} leads shown
          </p>
        </div>
        <div className="spacer" />
        <div className="panel-tools">
          <button type="button" className="btn sm" onClick={() => downloadLeadsCsv(filtered, quotations, users)}>
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className="btn sm primary" onClick={onAddLead}>
            <Plus size={14} /> Add Lead
          </button>
        </div>
      </div>

      <div className="chips" style={{ marginBottom: 12 }}>
        {stageChips.map((s) => {
          const count =
            s === "All"
              ? leads.length
              : s === "Open"
                ? leads.filter((l) => l.stage !== "Won" && l.stage !== "Lost").length
                : leads.filter((l) => l.stage === s).length;
          return (
            <button
              key={s}
              type="button"
              className={`chip${stageFilter === s ? " active" : ""}`}
              onClick={() => onStageFilterChange(s)}
            >
              {s}
              <span className="cn">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="filter-bar">
        <select className="filter-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value as "All" | Category)}>
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === "Social" ? "Social Media" : c}
            </option>
          ))}
        </select>

        <select className="filter-select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
          <option value="All">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select className="filter-select" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)}>
          <option value="All">All owners</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>
              {u.name}
            </option>
          ))}
        </select>

        <select className="filter-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="newest">Sort: Newest first</option>
          <option value="budget_desc">Sort: Budget high → low</option>
          <option value="budget_asc">Sort: Budget low → high</option>
          <option value="followup">Sort: Next follow-up</option>
          <option value="name">Sort: Name A–Z</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              onStageFilterChange("All");
              setCatFilter("All");
              setSourceFilter("All");
              setOwnerFilter("All");
              onClearSearch();
            }}
          >
            Clear filters
          </button>
        )}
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
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", color: "var(--muted)", padding: 28 }}>
                  No leads match these filters. Try clearing filters or adding a new lead.
                </td>
              </tr>
            ) : (
              filtered.map((l) => {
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
                    <td data-label="Status" onClick={(e) => e.stopPropagation()}>
                      <select
                        className="stage-select"
                        style={{ background: st.bg, color: st.fg }}
                        value={l.stage}
                        onChange={(e) => onMoveStage(l, e.target.value as Stage)}
                        aria-label={`Stage for ${l.name}`}
                      >
                        {ALL_STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Follow-up">
                      <span className={`due ${fs.bucket}`}>
                        <Clock size={13} /> {fs.label}
                      </span>
                    </td>
                    <td data-label="Actions" onClick={(e) => e.stopPropagation()}>
                      <div className="row-acts">
                        <button type="button" className="mini-btn" title="Call" onClick={() => onCall(l)}>
                          <Phone size={14} />
                        </button>
                        <button type="button" className="mini-btn wa" title="WhatsApp" onClick={() => onWhatsApp(l)}>
                          <MessageCircle size={14} />
                        </button>
                        <button type="button" className="mini-btn" title="Edit" onClick={() => onEditLead(l)}>
                          <Pencil size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
