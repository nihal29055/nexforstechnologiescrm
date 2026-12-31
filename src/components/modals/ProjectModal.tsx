import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Lead, PaymentMethod, ProjectStatus } from "../../types";
import { PAYMENT_METHODS, PROJECT_STATUSES, formatShortDate, inr, todayStr } from "../../utils";

interface Props {
  lead: Lead;
  dealValue: number;
  onClose: () => void;
  onSaveProject: (payload: {
    name: string;
    status: ProjectStatus;
    progress: number;
    kickoffDate: string;
    dueDate: string;
    amountPaid: number;
    summary: string;
  }) => Promise<void>;
  onAddPayment: (payload: {
    amount: number;
    method: PaymentMethod;
    reference: string;
    paidDate: string;
    note: string;
  }) => Promise<void>;
  onDeletePayment: (paymentId: number) => Promise<void>;
}

export default function ProjectModal({ lead, dealValue, onClose, onSaveProject, onAddPayment, onDeletePayment }: Props) {
  const proj = lead.project;
  const [name, setName] = useState(proj?.name || lead.req || "Client project");
  const [status, setStatus] = useState<ProjectStatus>(proj?.status || "Onboarding");
  const [progress, setProgress] = useState(proj?.progress ?? 10);
  const [kickoffDate, setKickoffDate] = useState(proj?.kickoffDate || "");
  const [dueDate, setDueDate] = useState(proj?.dueDate || "");
  const [amountPaid, setAmountPaid] = useState(String(proj?.amountPaid ?? 0));
  const [summary, setSummary] = useState(proj?.summary || "");
  const [savingProj, setSavingProj] = useState(false);

  // Payment ledger form
  const [payAmt, setPayAmt] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("UPI");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState(todayStr());
  const [payNote, setPayNote] = useState("");
  const [addingPay, setAddingPay] = useState(false);

  const paid = lead.project?.amountPaid ?? (Number(amountPaid) || 0);
  const balance = Math.max(0, dealValue - paid);

  async function submitProject(e: FormEvent) {
    e.preventDefault();
    setSavingProj(true);
    try {
      await onSaveProject({
        name: name.trim() || "Client project",
        status,
        progress,
        kickoffDate,
        dueDate,
        amountPaid: Math.max(0, Number(amountPaid) || 0),
        summary: summary.trim(),
      });
    } finally {
      setSavingProj(false);
    }
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    const amt = Math.round(Number(payAmt) || 0);
    if (amt <= 0) return;
    setAddingPay(true);
    try {
      await onAddPayment({
        amount: amt,
        method: payMethod,
        reference: payRef.trim(),
        paidDate: payDate || todayStr(),
        note: payNote.trim(),
      });
      setPayAmt("");
      setPayRef("");
      setPayNote("");
      setAmountPaid(String((lead.project?.amountPaid || 0) + amt));
    } finally {
      setAddingPay(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide">
        <div className="modal-head">
          <div>
            <h2>{lead.biz}</h2>
            <p className="sub">
              {lead.name} &middot; Deal value {inr(dealValue)} &middot;{" "}
              {balance > 0 ? `Balance ${inr(balance)}` : "Paid in full"}
            </p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <form onSubmit={submitProject}>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="pName">Project name / milestone</label>
              <input id="pName" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="pStatus">Status</label>
              <select id="pStatus" value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pPaid">Total received (₹)</label>
              <input
                id="pPaid"
                type="number"
                min="0"
                step="500"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
              />
              <small style={{ color: "var(--muted)", fontSize: 12 }}>
                Auto-synced whenever payments are recorded below.
              </small>
            </div>
            <div className="field full">
              <label htmlFor="pProg">Progress: {progress}%</label>
              <input id="pProg" type="range" min="0" max="100" step="5" value={progress} onChange={(e) => setProgress(Number(e.target.value))} />
            </div>
            <div className="field">
              <label htmlFor="pKick">Kickoff date</label>
              <input id="pKick" type="date" value={kickoffDate} onChange={(e) => setKickoffDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pDue">Target delivery</label>
              <input id="pDue" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="field full">
              <label htmlFor="pSummary">Delivery notes / next milestone</label>
              <textarea id="pSummary" value={summary} onChange={(e) => setSummary(e.target.value)} />
            </div>
          </div>
          <div className="modal-actions" style={{ marginTop: 14 }}>
            <button type="submit" className="btn primary" disabled={savingProj}>
              {savingProj ? "Saving…" : "Save project details"}
            </button>
          </div>
        </form>

        <div className="divider-label">Payment Ledger ({lead.payments.length})</div>

        <form onSubmit={submitPayment} style={{ background: "var(--surface2)", border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="payAmt">Amount (₹) *</label>
              <input id="payAmt" type="number" min="1" step="100" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} required placeholder="e.g. 24000" />
            </div>
            <div className="field">
              <label htmlFor="payMethod">Method</label>
              <select id="payMethod" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="payDate">Paid date</label>
              <input id="payDate" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="payRef">Reference / UTR</label>
              <input id="payRef" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional ref ID" />
            </div>
            <div className="field full">
              <label htmlFor="payNote">Note</label>
              <input id="payNote" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="e.g. Final milestone payment" />
            </div>
          </div>
          <button type="submit" className="btn sm success" style={{ marginTop: 10 }} disabled={addingPay}>
            <Plus size={14} /> {addingPay ? "Recording…" : "Record payment"}
          </button>
        </form>

        <div className="payment-list">
          {lead.payments.length === 0 ? (
            <p style={{ color: "var(--muted)", fontSize: 13 }}>No payments recorded yet.</p>
          ) : (
            lead.payments.map((p) => (
              <div key={p.id} className="payment-row">
                <b>{inr(p.amount)}</b>
                <span>
                  {p.method} &middot; {formatShortDate(p.paidDate)}
                  {p.reference ? ` · ${p.reference}` : ""}
                  {p.note ? ` — ${p.note}` : ""}
                </span>
                <button
                  type="button"
                  className="mini-btn del"
                  style={{ marginLeft: "auto" }}
                  title="Delete payment"
                  onClick={() => void onDeletePayment(p.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
