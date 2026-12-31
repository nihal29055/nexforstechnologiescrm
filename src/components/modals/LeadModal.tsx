import { useEffect, useState, type FormEvent } from "react";
import type { Category, Lead, Stage, User } from "../../types";
import { ALL_STAGES, CATEGORIES, todayStr } from "../../utils";

interface Props {
  lead: Lead | null;
  users: User[];
  currentUserId: string;
  focusPhone?: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: number;
    name: string;
    biz: string;
    phone: string;
    email: string;
    req: string;
    cat: Category;
    budget: number;
    stage: Stage;
    source: string;
    assignedTo: string | null;
    followDate: string;
    followTime: string;
    followReason: string;
  }) => Promise<void>;
}

export default function LeadModal({ lead, users, currentUserId, focusPhone, onClose, onSave }: Props) {
  const [name, setName] = useState(lead?.name || "");
  const [biz, setBiz] = useState(lead?.biz || "");
  const [phone, setPhone] = useState(lead?.phone || "");
  const [email, setEmail] = useState(lead?.email || "");
  const [budget, setBudget] = useState(String(lead?.budget ?? ""));
  const [cat, setCat] = useState<Category>(lead?.cat || "Website");
  const [req, setReq] = useState(lead?.req || "");
  const [source, setSource] = useState(lead?.source || "");
  const [stage, setStage] = useState<Stage>(lead?.stage || "New");
  const [assignedTo, setAssignedTo] = useState<string>(lead?.assignedTo ?? currentUserId);
  const [followDate, setFollowDate] = useState(lead ? lead.followDate : todayStr());
  const [followTime, setFollowTime] = useState(lead ? lead.followTime : "16:00");
  const [followReason, setFollowReason] = useState(lead?.followReason || "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = focusPhone ? "fPhone" : "fName";
    setTimeout(() => document.getElementById(id)?.focus(), 40);
  }, [focusPhone]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !biz.trim() || !req.trim()) return;
    setBusy(true);
    try {
      await onSave({
        id: lead?.id,
        name: name.trim(),
        biz: biz.trim(),
        phone: phone.trim(),
        email: email.trim(),
        req: req.trim(),
        cat,
        budget: Math.max(0, Number(budget) || 0),
        stage,
        source: source.trim() || "Manual entry",
        assignedTo: assignedTo || null,
        followDate,
        followTime,
        followReason: followReason.trim(),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head">
          <div>
            <h2>{lead ? "Edit lead" : "Add a new lead"}</h2>
            <p className="sub">Add contact details, requirement, budget, and next follow-up.</p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="fName">Lead name *</label>
              <input id="fName" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Full name" />
            </div>
            <div className="field">
              <label htmlFor="fBiz">Business name *</label>
              <input id="fBiz" value={biz} onChange={(e) => setBiz(e.target.value)} required placeholder="Company or business name" />
            </div>
            <div className="field">
              <label htmlFor="fPhone">Phone / WhatsApp</label>
              <input id="fPhone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 …" />
            </div>
            <div className="field">
              <label htmlFor="fEmail">Email</label>
              <input id="fEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
            </div>
            <div className="field">
              <label htmlFor="fBudget">Estimated budget (₹)</label>
              <input id="fBudget" type="number" min="0" step="500" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="50000" />
            </div>
            <div className="field">
              <label htmlFor="fCat">Category</label>
              <select id="fCat" value={cat} onChange={(e) => setCat(e.target.value as Category)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === "Social" ? "Social Media" : c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="fReq">Requirement *</label>
              <input id="fReq" list="reqPresets" value={req} onChange={(e) => setReq(e.target.value)} required placeholder="Website Development" />
              <datalist id="reqPresets">
                <option value="Website Development" />
                <option value="E-commerce Website" />
                <option value="Landing Page + Meta Ads" />
                <option value="Meta Ads Campaign" />
                <option value="Social Media Management" />
                <option value="Website + Google Ads" />
                <option value="Portfolio Website" />
                <option value="SEO & Local Listing" />
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="fSource">Lead source</label>
              <input id="fSource" list="sourcePresets" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Instagram DM" />
              <datalist id="sourcePresets">
                <option value="Instagram DM" />
                <option value="WhatsApp enquiry" />
                <option value="Referral" />
                <option value="Google search" />
                <option value="Website form" />
                <option value="Walk-in referral" />
                <option value="Cold call" />
                <option value="LinkedIn" />
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="fStage">Pipeline stage</label>
              <select id="fStage" value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
                {ALL_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="fOwner">Assigned owner</label>
              <select id="fOwner" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="fFollowDate">Next follow-up date</label>
              <input id="fFollowDate" type="date" value={followDate} onChange={(e) => setFollowDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="fFollowTime">Follow-up time</label>
              <input id="fFollowTime" type="time" value={followTime} onChange={(e) => setFollowTime(e.target.value)} />
            </div>
            <div className="field full">
              <label htmlFor="fFollowReason">Follow-up agenda / initial note</label>
              <textarea id="fFollowReason" value={followReason} onChange={(e) => setFollowReason(e.target.value)} placeholder="What to discuss on the next call…" />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Saving…" : lead ? "Save changes" : "Add to pipeline"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
