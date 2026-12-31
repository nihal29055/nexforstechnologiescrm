import { useState, type FormEvent } from "react";
import { Check, MessageCircle, Pencil, Phone, Trash2 } from "lucide-react";
import type { Lead, NoteType, Quotation, Stage, User } from "../types";
import {
  ACTIVE_STAGES,
  QUOTE_STYLE,
  STAGE_STYLE,
  avColor,
  followState,
  formatNoteTs,
  initials,
  inr,
  isMaskedPhone,
  primaryQuoteForLead,
} from "../utils";

interface Props {
  lead: Lead | null;
  quotations: Quotation[];
  users: User[];
  onEditLead: (lead: Lead) => void;
  onDeleteLead: (lead: Lead) => void;
  onStageChange: (lead: Lead, stage: Stage) => void;
  onAssigneeChange: (lead: Lead, userId: string | null) => void;
  onMarkLost: (lead: Lead) => void;
  onReopenLead: (lead: Lead) => void;
  onAddNote: (lead: Lead, type: NoteType, text: string) => Promise<void>;
  onDeleteNote: (lead: Lead, noteId: number) => void;
  onCall: (lead: Lead) => void;
  onWhatsApp: (lead: Lead) => void;
  onReschedule: (lead: Lead) => void;
  onCompleteFollowup: (lead: Lead) => void;
  onNewQuote: (lead: Lead) => void;
  onViewQuote: (quoteId: number) => void;
  onManageProject: (lead: Lead) => void;
}

const NOTE_COMPOSER_TYPES: NoteType[] = ["note", "call", "whatsapp", "meeting"];

export default function LeadDetail({
  lead,
  quotations,
  users,
  onEditLead,
  onDeleteLead,
  onStageChange,
  onAssigneeChange,
  onMarkLost,
  onReopenLead,
  onAddNote,
  onDeleteNote,
  onCall,
  onWhatsApp,
  onReschedule,
  onCompleteFollowup,
  onNewQuote,
  onViewQuote,
  onManageProject,
}: Props) {
  const [noteText, setNoteText] = useState("");
  const [noteType, setNoteType] = useState<NoteType>("note");
  const [savingNote, setSavingNote] = useState(false);

  if (!lead) {
    return (
      <div className="empty" style={{ padding: "40px 20px" }}>
        No leads yet. Click <b>Add Lead</b> to create your first lead.
      </div>
    );
  }

  const st = STAGE_STYLE[lead.stage];
  const idx = ACTIVE_STAGES.indexOf(lead.stage as (typeof ACTIVE_STAGES)[number]);
  const fs = followState(lead);
  const leadQuotes = quotations.filter((q) => q.leadId === lead.id).sort((a, b) => b.id - a.id);
  const latestQ = primaryQuoteForLead(quotations, lead.id);
  const masked = isMaskedPhone(lead.phone);

  async function handleNoteSubmit(e: FormEvent) {
    e.preventDefault();
    if (!lead || !noteText.trim() || savingNote) return;
    setSavingNote(true);
    try {
      await onAddNote(lead, noteType, noteText.trim());
      setNoteText("");
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <>
      <div className="panel-head" style={{ marginBottom: 4 }}>
        <div>
          <h2>Lead Detail</h2>
        </div>
        <div className="spacer" />
        <div className="detail-top-actions">
          <select
            className="filter-select"
            style={{ minHeight: 32, padding: "2px 8px", fontSize: 12 }}
            value={lead.assignedTo ?? ""}
            onChange={(e) => onAssigneeChange(lead, e.target.value || null)}
            aria-label="Assigned owner"
          >
            <option value="">Unassigned</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <span className="pill" style={{ background: st.bg, color: st.fg }}>
            {lead.stage}
          </span>
          <button type="button" className="mini-btn" title="Edit lead" aria-label="Edit lead" onClick={() => onEditLead(lead)}>
            <Pencil size={15} />
          </button>
        </div>
      </div>

      <div className="detail-head">
        <span className="avatar" style={{ background: avColor(lead.id) }}>
          {initials(lead.name)}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3>{lead.name}</h3>
          <p className="biz">
            {lead.biz} &middot; {lead.phone || "No phone"}
            {masked && <span style={{ fontSize: 11.5, color: "var(--amber)", marginLeft: 6 }}>(sample masked)</span>}
          </p>
          {lead.email && <p className="meta-line">{lead.email}</p>}
        </div>
      </div>

      {lead.stage === "Lost" && (
        <div className="lost-banner">
          <div>
            <b>This lead is marked as Lost.</b>
            {lead.lostReason && <p>Reason: {lead.lostReason}</p>}
          </div>
          <button type="button" className="btn sm primary" onClick={() => onReopenLead(lead)}>
            Reopen lead
          </button>
        </div>
      )}

      <div className="stepper" role="group" aria-label="Pipeline stage">
        {ACTIVE_STAGES.map((stage, i) => {
          const cls = idx === -1 ? "" : i < idx ? "done" : i === idx ? "now" : "";
          return (
            <button
              key={stage}
              type="button"
              className={`step ${cls}`}
              title={`Move to ${stage}`}
              onClick={() => stage !== lead.stage && onStageChange(lead, stage)}
            >
              <i />
              <span>{stage}</span>
            </button>
          );
        })}
      </div>

      <div className="info-grid">
        <div className="info">
          <span>Requirement</span>
          <b>{lead.req}</b>
          <small>
            {lead.cat} &middot; via {lead.source}
          </small>
        </div>
        <div className="info">
          <span>Budget</span>
          <b>{inr(lead.budget)}</b>
          <small>Client&rsquo;s estimated budget</small>
        </div>
        <div className="info">
          <span>Quotation</span>
          <b>{latestQ ? inr(latestQ.total) : "Not sent yet"}</b>
          <small>{latestQ ? `${latestQ.qNo} · ${latestQ.status}` : "Create when scope is ready"}</small>
          {latestQ ? (
            <button type="button" className="info-link" onClick={() => onViewQuote(latestQ.id)}>
              Preview quote
            </button>
          ) : (
            <button type="button" className="info-link" onClick={() => onNewQuote(lead)}>
              + Create quote
            </button>
          )}
        </div>
        <div className="info">
          <span>Next follow-up</span>
          <b>{fs.label}</b>
          <small>{(lead.followReason || "No agenda set").slice(0, 68)}</small>
          {lead.stage !== "Won" && lead.stage !== "Lost" && (
            <button type="button" className="info-link" onClick={() => onReschedule(lead)}>
              Reschedule
            </button>
          )}
        </div>
        <div className="info">
          <span>Phone / WhatsApp</span>
          <b>{lead.phone || "—"}</b>
          <small>{masked ? "Update with real number" : "Tap Call or WhatsApp below"}</small>
        </div>
        <div className="info">
          <span>Stage</span>
          <b>{lead.stage}</b>
          <small>{idx >= 0 && idx < 5 ? `Next: ${ACTIVE_STAGES[idx + 1]}` : lead.stage === "Won" ? "Live client project" : "Closed"}</small>
        </div>
      </div>

      {leadQuotes.length > 0 && (
        <>
          <p className="notes-title" style={{ marginBottom: 8 }}>
            Quotations ({leadQuotes.length})
          </p>
          <div className="mini-quotes">
            {leadQuotes.map((q) => {
              const qs = QUOTE_STYLE[q.status];
              return (
                <div key={q.id} className="mini-quote-row">
                  <div>
                    <b>{q.qNo}</b> &middot; <span className="sub">{q.title}</span>
                  </div>
                  <span className="pill" style={{ background: qs.bg, color: qs.fg, fontSize: 11, padding: "2px 8px" }}>
                    {q.status}
                  </span>
                  <span className="amt">{inr(q.total)}</span>
                  <button type="button" className="btn sm" onClick={() => onViewQuote(q.id)}>
                    View
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="notes-head">
        <p className="notes-title">Call notes &amp; activity ({lead.notes.length})</p>
      </div>

      <form className="note-form" onSubmit={handleNoteSubmit}>
        <textarea
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Add a call note, client feedback, or next step… (Ctrl+Enter to save)"
          required
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              void handleNoteSubmit(e);
            }
          }}
        />
        <div className="note-form-bar">
          <div className="note-types">
            {NOTE_COMPOSER_TYPES.map((tp) => (
              <button
                key={tp}
                type="button"
                className={`note-type-btn${noteType === tp ? " active" : ""}`}
                onClick={() => setNoteType(tp)}
              >
                {tp === "whatsapp" ? "WhatsApp" : tp.charAt(0).toUpperCase() + tp.slice(1)}
              </button>
            ))}
          </div>
          <button type="submit" className="btn sm primary" disabled={savingNote}>
            {savingNote ? "Saving…" : "Add note"}
          </button>
        </div>
      </form>

      <div className="note-list">
        {lead.notes.length === 0 ? (
          <p style={{ color: "var(--muted)", fontSize: 13, padding: "8px 0" }}>
            No notes yet. Log a call, WhatsApp update, or meeting note above.
          </p>
        ) : (
          lead.notes.map((n) => (
            <div key={n.id} className="note">
              <span className="when">
                {formatNoteTs(n.ts)}
                <span className="ntype">{n.type}</span>
              </span>
              <p>
                {n.text}
                {n.authorName && <span className="author">by {n.authorName}</span>}
              </p>
              <button
                type="button"
                className="note-del"
                title="Delete note"
                aria-label="Delete note"
                onClick={() => onDeleteNote(lead, n.id)}
              >
                &times;
              </button>
            </div>
          ))
        )}
      </div>

      <div className="detail-actions">
        <button type="button" className="btn" onClick={() => onCall(lead)}>
          <Phone size={15} /> Call now
        </button>
        <button type="button" className="btn wa" onClick={() => onWhatsApp(lead)}>
          <MessageCircle size={15} /> WhatsApp
        </button>
        {lead.stage !== "Won" && lead.stage !== "Lost" && (
          <button type="button" className="btn" onClick={() => onCompleteFollowup(lead)}>
            <Check size={15} /> Log follow-up
          </button>
        )}
        {latestQ ? (
          <button type="button" className="btn primary" onClick={() => onViewQuote(latestQ.id)}>
            View quotation
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => onNewQuote(lead)}>
            Create quotation
          </button>
        )}
      </div>

      <div className="detail-secondary">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {lead.stage === "Won" && (
            <button type="button" className="btn sm" onClick={() => onManageProject(lead)}>
              Manage project &amp; payments
            </button>
          )}
          {lead.stage !== "Lost" ? (
            <button type="button" className="btn sm" onClick={() => onMarkLost(lead)}>
              Mark as Lost
            </button>
          ) : (
            <button type="button" className="btn sm" onClick={() => onReopenLead(lead)}>
              Reopen lead
            </button>
          )}
          {latestQ && (
            <button type="button" className="btn sm" onClick={() => onNewQuote(lead)}>
              + New quote
            </button>
          )}
        </div>
        <button type="button" className="btn sm danger" onClick={() => onDeleteLead(lead)}>
          <Trash2 size={14} /> Delete lead
        </button>
      </div>
    </>
  );
}
