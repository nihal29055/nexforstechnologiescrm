import { useState } from "react";
import { Eye, Plus, Trash2 } from "lucide-react";
import type { Lead, QuoteStatus, Quotation } from "../types";
import { QUOTE_STATUSES, QUOTE_STYLE, formatShortDate, inr, inrShort, isQuoteExpired } from "../utils";

interface Props {
  quotations: Quotation[];
  leads: Lead[];
  searchQuery: string;
  onNewQuote: () => void;
  onViewQuote: (id: number) => void;
  onEditQuote: (q: Quotation) => void;
  onStatusChange: (q: Quotation, status: QuoteStatus) => void;
  onAcceptQuote: (q: Quotation) => void;
  onWhatsAppQuote: (q: Quotation) => void;
  onDeleteQuote: (q: Quotation) => void;
}

export default function QuotationsView({
  quotations,
  leads,
  searchQuery,
  onNewQuote,
  onViewQuote,
  onEditQuote,
  onStatusChange,
  onAcceptQuote,
  onWhatsAppQuote,
  onDeleteQuote,
}: Props) {
  const [filter, setFilter] = useState<"All" | QuoteStatus>("All");

  const leadMap = new Map(leads.map((l) => [l.id, l]));
  const searchable = quotations.filter((q) => {
    if (!searchQuery) return true;
    const lead = leadMap.get(q.leadId);
    const hay = `${q.qNo} ${q.title} ${lead ? `${lead.name} ${lead.biz} ${lead.req}` : ""}`.toLowerCase();
    return hay.includes(searchQuery.toLowerCase());
  });

  const totalQuoted = quotations.reduce((s, q) => s + q.total, 0);
  const acceptedVal = quotations.filter((q) => q.status === "Accepted").reduce((s, q) => s + q.total, 0);
  const awaitingVal = quotations
    .filter((q) => q.status === "Sent" || q.status === "Viewed" || q.status === "Negotiating")
    .reduce((s, q) => s + q.total, 0);
  const draftCount = quotations.filter((q) => q.status === "Draft").length;

  const list = searchable.filter((q) => filter === "All" || q.status === filter);

  return (
    <div className="panel view-enter">
      <div className="panel-head">
        <div>
          <h2>Quotations</h2>
          <p className="hint">
            {quotations.length} quotation{quotations.length === 1 ? "" : "s"} &middot; {inr(totalQuoted)} total value
          </p>
        </div>
        <div className="spacer" />
        <button type="button" className="btn sm primary" onClick={onNewQuote}>
          <Plus size={14} /> New Quotation
        </button>
      </div>

      <div className="summary-strip">
        <div className="sum-box">
          <span>Total quoted</span>
          <b>{inrShort(totalQuoted)}</b>
        </div>
        <div className="sum-box">
          <span>Accepted value</span>
          <b style={{ color: "var(--green)" }}>{inrShort(acceptedVal)}</b>
        </div>
        <div className="sum-box">
          <span>Awaiting response</span>
          <b style={{ color: "var(--amber)" }}>{inrShort(awaitingVal)}</b>
        </div>
        <div className="sum-box">
          <span>Drafts</span>
          <b>{draftCount}</b>
        </div>
      </div>

      <div className="chips" style={{ marginBottom: 16 }}>
        {(["All", ...QUOTE_STATUSES] as ("All" | QuoteStatus)[]).map((st) => {
          const count = st === "All" ? searchable.length : searchable.filter((q) => q.status === st).length;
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
          No quotations match this filter. Click <b>+ New Quotation</b> to create one.
        </div>
      ) : (
        <div className="cards-grid">
          {list.map((q) => {
            const lead = leadMap.get(q.leadId);
            const qs = QUOTE_STYLE[q.status];
            const expired = isQuoteExpired(q);
            return (
              <div key={q.id} className="q-card">
                <div className="q-top">
                  <span className="q-no">{q.qNo}</span>
                  <select
                    className="stage-select"
                    style={{ background: qs.bg, color: qs.fg }}
                    value={q.status}
                    onChange={(e) => onStatusChange(q, e.target.value as QuoteStatus)}
                    aria-label={`Status for ${q.qNo}`}
                  >
                    {QUOTE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <h3>{lead ? lead.name : "Client"}</h3>
                <p className="biz">
                  {lead ? `${lead.biz} · ` : ""}
                  {q.title}
                </p>
                <p className="amt">{inr(q.total)}</p>
                <p className="biz">
                  {lead ? `Lead budget ${inr(lead.budget)}` : ""}
                  {q.discount > 0 ? ` · Disc ${inr(q.discount)}` : ""}
                  {q.taxPct > 0 ? ` · incl. ${q.taxPct}% GST` : ""}
                </p>
                <div className="q-meta">
                  <span>Sent {formatShortDate(q.sentDate) || "—"}</span>
                  <span className={expired ? "expired-tag" : ""}>
                    {q.status === "Accepted"
                      ? "Accepted"
                      : expired
                        ? `Expired ${formatShortDate(q.validTill)}`
                        : `Valid till ${formatShortDate(q.validTill) || "—"}`}
                  </span>
                </div>
                <div className="card-acts">
                  <button type="button" className="btn sm primary" onClick={() => onViewQuote(q.id)}>
                    <Eye size={14} /> View / Print
                  </button>
                  <button type="button" className="btn sm" onClick={() => onEditQuote(q)}>
                    Edit
                  </button>
                  <button type="button" className="btn sm wa" onClick={() => onWhatsAppQuote(q)}>
                    WhatsApp
                  </button>
                  {q.status !== "Accepted" && (
                    <button type="button" className="btn sm" onClick={() => onAcceptQuote(q)}>
                      Accept
                    </button>
                  )}
                  <button
                    type="button"
                    className="mini-btn del"
                    style={{ marginLeft: "auto" }}
                    title="Delete quotation"
                    onClick={() => onDeleteQuote(q)}
                  >
                    <Trash2 size={14} />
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
