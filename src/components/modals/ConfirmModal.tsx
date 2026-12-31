import { useState } from "react";
import type { ConfirmOptions } from "../../types";

interface Props {
  options: ConfirmOptions;
  onClose: () => void;
}

export default function ConfirmModal({ options, onClose }: Props) {
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    setBusy(true);
    try {
      await options.onConfirm(val.trim());
    } finally {
      setBusy(false);
      onClose();
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: "min(440px, 100%)" }}>
        <div className="modal-head">
          <div>
            <h2>{options.title}</h2>
            <p className="sub">{options.message}</p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        {options.inputLabel && (
          <div className="field" style={{ marginBottom: 6 }}>
            <label htmlFor="confirmInput">{options.inputLabel}</label>
            <input
              id="confirmInput"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={options.inputPlaceholder || "Optional note…"}
              autoFocus
            />
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${options.okClass || "danger"}`}
            disabled={busy}
            onClick={() => void handleConfirm()}
          >
            {busy ? "Working…" : options.okLabel || "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
