import { useState, type FormEvent } from "react";
import type { Lead, Stage } from "../../types";
import { ALL_STAGES, addDaysStr, pad2, toLocalISODate, todayStr } from "../../utils";

interface Props {
  mode: "schedule" | "complete";
  lead: Lead | null;
  leads: Lead[];
  onClose: () => void;
  onSchedule: (leadId: number, payload: { followDate: string; followTime: string; followReason: string }) => Promise<void>;
  onComplete: (
    leadId: number,
    payload: { outcome: string; newStage?: Stage; scheduleNext: boolean; nextDate?: string; nextTime?: string; nextReason?: string }
  ) => Promise<void>;
}

export default function FollowupModal({ mode, lead, leads, onClose, onSchedule, onComplete }: Props) {
  const activeLeads = leads.filter((l) => l.stage !== "Lost");
  const initialLead = lead || activeLeads[0];

  const [selectedLeadId, setSelectedLeadId] = useState(initialLead ? String(initialLead.id) : "");
  const [outcome, setOutcome] = useState("");
  const [newStage, setNewStage] = useState<string>("");
  const [scheduleNext, setScheduleNext] = useState(mode === "complete" ? initialLead?.stage !== "Won" : true);
  const [date, setDate] = useState(mode === "complete" ? addDaysStr(2) : lead?.followDate || addDaysStr(1));
  const [time, setTime] = useState(mode === "complete" ? "11:00" : lead?.followTime || "11:00");
  const [reason, setReason] = useState(mode === "complete" ? "" : lead?.followReason || "");
  const [busy, setBusy] = useState(false);

  function applyPreset(kind: "1h" | "today5" | "tom11" | "plus2" | "mon") {
    const now = new Date();
    if (kind === "1h") {
      const d = new Date(now.getTime() + 60 * 60 * 1000);
      setDate(toLocalISODate(d));
      setTime(`${pad2(d.getHours())}:${pad2(Math.floor(d.getMinutes() / 5) * 5)}`);
    } else if (kind === "today5") {
      setDate(todayStr());
      setTime("17:00");
    } else if (kind === "tom11") {
      setDate(addDaysStr(1));
      setTime("11:00");
    } else if (kind === "plus2") {
      setDate(addDaysStr(2));
      setTime("11:00");
    } else {
      const day = now.getDay();
      setDate(addDaysStr(day === 0 ? 1 : 8 - day));
      setTime("11:00");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const lid = Number(lead?.id || selectedLeadId);
    if (!lid) return;
    setBusy(true);
    try {
      if (mode === "complete") {
        await onComplete(lid, {
          outcome: outcome.trim(),
          newStage: newStage ? (newStage as Stage) : undefined,
          scheduleNext: scheduleNext && newStage !== "Won" && newStage !== "Lost",
          nextDate: date,
          nextTime: time,
          nextReason: reason.trim(),
        });
      } else {
        await onSchedule(lid, {
          followDate: date,
          followTime: time,
          followReason: reason.trim(),
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const targetLead = lead || leads.find((l) => l.id === Number(selectedLeadId)) || null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head">
          <div>
            <h2>{mode === "complete" ? "Complete follow-up" : lead ? "Reschedule follow-up" : "Schedule follow-up"}</h2>
            <p className="sub">
              {targetLead ? `${targetLead.name} · ${targetLead.biz}` : "Choose a lead, date, time, and call agenda."}
            </p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            {mode === "schedule" && !lead && (
              <div className="field full">
                <label htmlFor="fuLead">Lead *</label>
                <select id="fuLead" value={selectedLeadId} onChange={(e) => setSelectedLeadId(e.target.value)} required>
                  {activeLeads.map((l) => (
                    <option key={l.id} value={String(l.id)}>
                      {l.name} — {l.biz} ({l.stage})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === "complete" && (
              <>
                <div className="field full">
                  <label htmlFor="fuOutcome">Call outcome / note</label>
                  <textarea
                    id="fuOutcome"
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value)}
                    placeholder="e.g. Spoke with client, liked demo, asked for final pricing…"
                  />
                </div>
                <div className="field full">
                  <label htmlFor="fuNewStage">Update stage (optional)</label>
                  <select id="fuNewStage" value={newStage} onChange={(e) => setNewStage(e.target.value)}>
                    <option value="">Keep current stage ({targetLead?.stage})</option>
                    {ALL_STAGES.filter((s) => s !== targetLead?.stage).map((s) => (
                      <option key={s} value={s}>
                        Move to {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field full">
                  <label className="checkbox-row">
                    <input type="checkbox" checked={scheduleNext} onChange={(e) => setScheduleNext(e.target.checked)} />
                    Schedule next follow-up
                  </label>
                </div>
              </>
            )}

            {(mode === "schedule" || scheduleNext) && (
              <>
                <div className="field full">
                  <label>Quick presets</label>
                  <div className="quick-dates">
                    <button type="button" className="qdate-btn" onClick={() => applyPreset("1h")}>+1 hour</button>
                    <button type="button" className="qdate-btn" onClick={() => applyPreset("today5")}>Today 5 PM</button>
                    <button type="button" className="qdate-btn" onClick={() => applyPreset("tom11")}>Tomorrow 11 AM</button>
                    <button type="button" className="qdate-btn" onClick={() => applyPreset("plus2")}>+2 days</button>
                    <button type="button" className="qdate-btn" onClick={() => applyPreset("mon")}>Next Monday</button>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="fuDate">Date *</label>
                  <input id="fuDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="fuTime">Time</label>
                  <input id="fuTime" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
                <div className="field full">
                  <label htmlFor="fuReason">Reason / agenda</label>
                  <input id="fuReason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Share updated quotation and confirm start date" />
                </div>
              </>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Saving…" : mode === "complete" ? "Save & complete" : "Save follow-up"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
