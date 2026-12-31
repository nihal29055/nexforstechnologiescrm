import { useState, type FormEvent } from "react";
import type { Lead, QuoteItem, QuoteStatus, Quotation, Settings } from "../../types";
import { QUOTE_STATUSES, addDaysStr, calcQuoteTotals, inr, todayStr } from "../../utils";

interface Props {
  quote: Quotation | null;
  leads: Lead[];
  settings: Settings;
  preselectLeadId: number | null;
  onClose: () => void;
  onSave: (payload: {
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
  }) => Promise<void>;
}

export default function QuoteModal({ quote, leads, settings, preselectLeadId, onClose, onSave }: Props) {
  const defaultLead =
    leads.find((l) => l.id === (quote?.leadId ?? preselectLeadId)) || leads[0];

  const [leadId, setLeadId] = useState(defaultLead ? String(defaultLead.id) : "");
  const [qNo, setQNo] = useState(quote?.qNo || `${settings.brandMark.toUpperCase()}-Q-${settings.nextQuoteSeq}`);
  const [title, setTitle] = useState(quote?.title || defaultLead?.req || "");
  const [status, setStatus] = useState<QuoteStatus>(quote?.status || "Sent");
  const [taxPct, setTaxPct] = useState(String(quote?.taxPct ?? settings.defaultTaxPct ?? 0));
  const [discount, setDiscount] = useState(String(quote?.discount ?? 0));
  const [sentDate, setSentDate] = useState(quote?.sentDate || todayStr());
  const [validTill, setValidTill] = useState(quote?.validTill || addDaysStr(14));
  const [notes, setNotes] = useState(quote?.notes || settings.defaultTerms || "50% advance to start, 50% on delivery.");
  const [syncStage, setSyncStage] = useState(!quote);
  const [items, setItems] = useState<QuoteItem[]>(
    quote?.items.length
      ? quote.items.map((it) => ({ desc: it.desc, qty: it.qty, rate: it.rate }))
      : [{ desc: defaultLead?.req || "", qty: 1, rate: defaultLead?.budget || 0 }]
  );
  const [busy, setBusy] = useState(false);

  const totals = calcQuoteTotals(items, Number(discount) || 0, Number(taxPct) || 0);

  function updateItem(idx: number, patch: Partial<QuoteItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanItems = items.filter((it) => it.desc.trim() !== "");
    if (!cleanItems.length) return;
    setBusy(true);
    try {
      await onSave({
        id: quote?.id,
        leadId: Number(leadId),
        qNo: qNo.trim(),
        title: title.trim(),
        status,
        sentDate,
        validTill,
        discount: Math.max(0, Number(discount) || 0),
        taxPct: Math.max(0, Number(taxPct) || 0),
        notes: notes.trim(),
        items: cleanItems,
        syncStage,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide">
        <div className="modal-head">
          <div>
            <h2>{quote ? `Edit quotation ${quote.qNo}` : "Create quotation"}</h2>
            <p className="sub">Itemized quote with automatic discounts and GST calculation.</p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="qLead">Client / Lead *</label>
              <select
                id="qLead"
                value={leadId}
                onChange={(e) => {
                  const id = e.target.value;
                  setLeadId(id);
                  if (!quote) {
                    const l = leads.find((x) => String(x.id) === id);
                    if (l) {
                      setTitle(l.req);
                      if (items.length === 1 && !items[0].desc) {
                        setItems([{ desc: l.req, qty: 1, rate: l.budget }]);
                      }
                    }
                  }
                }}
                required
              >
                {leads.map((l) => (
                  <option key={l.id} value={String(l.id)}>
                    {l.name} — {l.biz}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="qNo">Quotation no. *</label>
              <input id="qNo" value={qNo} onChange={(e) => setQNo(e.target.value)} required />
            </div>
            <div className="field full">
              <label htmlFor="qTitle">Proposal title *</label>
              <input id="qTitle" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. E-commerce Website & Payment Gateway Setup" />
            </div>
            <div className="field">
              <label htmlFor="qStatus">Status</label>
              <select id="qStatus" value={status} onChange={(e) => setStatus(e.target.value as QuoteStatus)}>
                {QUOTE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="qTax">GST (%)</label>
              <select id="qTax" value={taxPct} onChange={(e) => setTaxPct(e.target.value)}>
                <option value="0">0% (No GST)</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="qSentDate">Issue / sent date</label>
              <input id="qSentDate" type="date" value={sentDate} onChange={(e) => setSentDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="qValidTill">Valid till</label>
              <input id="qValidTill" type="date" value={validTill} onChange={(e) => setValidTill(e.target.value)} />
            </div>
          </div>

          <div className="divider-label">Line items</div>
          <div className="items-table-wrap">
            <table className="items-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th style={{ width: 78 }} className="num">Qty</th>
                  <th style={{ width: 120 }} className="num">Rate (₹)</th>
                  <th style={{ width: 112 }} className="num">Amount</th>
                  <th style={{ width: 38 }} />
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="item-desc-cell" data-label="Description">
                      <input
                        type="text"
                        value={it.desc}
                        onChange={(e) => updateItem(idx, { desc: e.target.value })}
                        placeholder="Deliverable or service"
                        required
                      />
                    </td>
                    <td className="item-qty-cell" data-label="Qty">
                      <input
                        type="number"
                        className="num"
                        min="0.5"
                        step="0.5"
                        value={it.qty}
                        onChange={(e) => updateItem(idx, { qty: parseFloat(e.target.value) || 0 })}
                      />
                    </td>
                    <td className="item-rate-cell" data-label="Rate (₹)">
                      <input
                        type="number"
                        className="num"
                        min="0"
                        step="100"
                        value={it.rate}
                        onChange={(e) => updateItem(idx, { rate: parseFloat(e.target.value) || 0 })}
                      />
                    </td>
                    <td className="num item-amt-cell" data-label="Amount" style={{ fontWeight: 700, whiteSpace: "nowrap", paddingRight: 6 }}>
                      {inr(Math.round((it.qty || 0) * (it.rate || 0)))}
                    </td>
                    <td className="item-del-cell">
                      <button
                        type="button"
                        className="mini-btn del"
                        disabled={items.length <= 1}
                        style={{ opacity: items.length <= 1 ? 0.35 : 1 }}
                        aria-label="Remove item"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        &times;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => setItems((prev) => [...prev, { desc: "", qty: 1, rate: 0 }])}
          >
            + Add line item
          </button>

          <div className="form-grid" style={{ marginTop: 14 }}>
            <div className="field">
              <label htmlFor="qDiscount">Discount (₹)</label>
              <input id="qDiscount" type="number" min="0" step="100" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </div>
            <div className="field">
              <div className="quote-totals">
                <div>
                  <span>Subtotal</span>
                  <b>{inr(totals.subtotal)}</b>
                </div>
                {totals.discount > 0 && (
                  <div>
                    <span>Discount</span>
                    <b>−{inr(totals.discount)}</b>
                  </div>
                )}
                {totals.taxPct > 0 && (
                  <div>
                    <span>GST ({totals.taxPct}%)</span>
                    <b>{inr(totals.taxAmount)}</b>
                  </div>
                )}
                <div className="grand">
                  <span>Grand total</span>
                  <span>{inr(totals.total)}</span>
                </div>
              </div>
            </div>
            <div className="field full">
              <label htmlFor="qNotes">Payment terms &amp; notes</label>
              <textarea id="qNotes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="field full">
              <label className="checkbox-row">
                <input type="checkbox" checked={syncStage} onChange={(e) => setSyncStage(e.target.checked)} />
                Automatically update lead pipeline stage based on quotation status
              </label>
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Saving…" : quote ? "Save changes" : "Save quotation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
