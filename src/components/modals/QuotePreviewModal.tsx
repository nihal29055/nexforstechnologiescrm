import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { Lead, Quotation, Settings, User } from "../../types";
import { buildQuotePlainText, formatLongDate, inr } from "../../utils";
import BrandMark from "../BrandMark";

interface Props {
  quote: Quotation;
  lead: Lead | undefined;
  settings: Settings;
  owner: User;
  onClose: () => void;
  onEdit: () => void;
  onAccept: () => void;
  onWhatsApp: (text: string) => void;
  onCopy: (text: string) => void;
}

function QuoteSheet({ quote, lead, settings, owner }: { quote: Quotation; lead: Lead | undefined; settings: Settings; owner: User }) {
  return (
    <div className="quote-sheet">
      <div className="qs-head">
        <div className="qs-brand">
          <BrandMark mark={settings.brandMark} size={44} className="bm" />
          <div className="qs-wordmark">
            <b>{settings.brandName === "Nexford Technologies" ? "Nexford" : settings.brandName}</b>
            <span>
              {settings.brandName === "Nexford Technologies" ? "TECHNOLOGIES" : owner.name}
              {settings.brandName === "Nexford Technologies" && owner.name ? ` · ${owner.name}` : ""}
            </span>
          </div>
        </div>
        <div className="qs-title">
          <h3>QUOTATION</h3>
          <p>{quote.qNo}</p>
          <p>Status: {quote.status}</p>
        </div>
      </div>

      <div className="qs-meta">
        <div>
          <span>Prepared for</span>
          <b>{lead ? lead.name : "Client"}</b>
          <p>{lead?.biz || ""}</p>
          {lead?.phone && <p>{lead.phone}</p>}
          {lead?.email && <p>{lead.email}</p>}
        </div>
        <div className="qs-meta-right">
          <span>Proposal details</span>
          <b>{quote.title}</b>
          <p>Issue date: {formatLongDate(quote.sentDate)}</p>
          <p>Valid till: {formatLongDate(quote.validTill)}</p>
        </div>
      </div>

      <div className="qs-table-wrap">
        <table className="qs-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Description</th>
              <th className="r">Qty</th>
              <th className="r">Rate</th>
              <th className="r">Amount</th>
            </tr>
          </thead>
          <tbody>
            {quote.items.map((it, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{it.desc}</td>
                <td className="r">{it.qty}</td>
                <td className="r">{inr(it.rate)}</td>
                <td className="r">{inr(Math.round(it.qty * it.rate))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="qs-sum">
        <div>
          <span>Subtotal</span>
          <span>{inr(quote.subtotal)}</span>
        </div>
        {quote.discount > 0 && (
          <div>
            <span>Discount</span>
            <span>−{inr(quote.discount)}</span>
          </div>
        )}
        {quote.taxPct > 0 && (
          <div>
            <span>GST ({quote.taxPct}%)</span>
            <span>{inr(quote.taxAmount)}</span>
          </div>
        )}
        <div className="tot">
          <span>Total</span>
          <span>{inr(quote.total)}</span>
        </div>
      </div>

      {quote.notes && (
        <div className="qs-notes">
          <b>Terms &amp; notes</b>
          {"\n"}
          {quote.notes}
        </div>
      )}

      <div className="qs-foot">
        <span>Thank you for considering {settings.brandName}!</span>
        <div className="qs-sig">
          <b>{owner.name}</b>
          <span>{settings.brandName}</span>
        </div>
      </div>
    </div>
  );
}

export default function QuotePreviewModal({ quote, lead, settings, owner, onClose, onEdit, onAccept, onWhatsApp, onCopy }: Props) {
  const plainText = buildQuotePlainText(quote, lead, settings.brandName);
  const printRoot = document.getElementById("printRoot");

  useEffect(() => {
    return () => {
      // ensure portal unmounts cleanly
    };
  }, []);

  return (
    <>
      <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="modal wide">
          <div className="modal-head">
            <div>
              <h2>Quotation preview</h2>
              <p className="sub">Print or save as PDF, copy text, or share directly on WhatsApp.</p>
            </div>
            <button type="button" className="close-x" onClick={onClose} aria-label="Close">
              &times;
            </button>
          </div>

          <QuoteSheet quote={quote} lead={lead} settings={settings} owner={owner} />

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onEdit}>
              Edit
            </button>
            <button type="button" className="btn" onClick={() => onCopy(plainText)}>
              Copy text
            </button>
            <button type="button" className="btn wa" onClick={() => onWhatsApp(plainText)}>
              WhatsApp
            </button>
            <button type="button" className="btn primary" onClick={() => window.print()}>
              Print / Save PDF
            </button>
            {quote.status !== "Accepted" && (
              <button type="button" className="btn success" onClick={onAccept}>
                Accept &amp; Mark Won
              </button>
            )}
          </div>
        </div>
      </div>

      {printRoot && createPortal(<QuoteSheet quote={quote} lead={lead} settings={settings} owner={owner} />, printRoot)}
    </>
  );
}
