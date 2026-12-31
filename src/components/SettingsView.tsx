import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Bell, BellRing, Download, LogOut, Trash2, Upload } from "lucide-react";
import { api } from "../api";
import { downloadJsonBackup, downloadLeadsCsv } from "../exports";
import type { BootstrapPayload, ConfirmOptions, Settings, SettingsTab, ThemeMode, User } from "../types";
import { initials } from "../utils";

interface Props {
  data: BootstrapPayload;
  currentUser: User;
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  onSettingsUpdated: (s: Settings) => void;
  onUsersUpdated: (users: User[]) => void;
  onBootstrapReplaced: (data: BootstrapPayload) => void;
  onToast: (msg: string, isError?: boolean) => void;
  onConfirm: (opts: ConfirmOptions) => void;
  canInstall: boolean;
  isInstalled: boolean;
  isIosInstallable: boolean;
  onInstall: () => void;
  onLogout: () => void;
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
  browserPermission: NotificationPermission | "unsupported";
  browserAlertsEnabled: boolean;
  onEnableBrowserAlerts: () => Promise<NotificationPermission | "unsupported">;
  onToggleBrowserAlerts: (enabled: boolean) => void;
  onSendTestNotification: () => void;
  notificationCount: number;
  unreadNotificationCount: number;
}

export default function SettingsView({
  data,
  currentUser,
  theme,
  onThemeChange,
  onSettingsUpdated,
  onUsersUpdated,
  onBootstrapReplaced,
  onToast,
  onConfirm,
  canInstall,
  isInstalled,
  isIosInstallable,
  onInstall,
  onLogout,
  activeTab,
  onTabChange,
  browserPermission,
  browserAlertsEnabled,
  onEnableBrowserAlerts,
  onToggleBrowserAlerts,
  onSendTestNotification,
  notificationCount,
  unreadNotificationCount,
}: Props) {
  const { settings, users, leads, quotations } = data;
  const isAdmin = currentUser.role === "owner" || currentUser.role === "admin";
  const [tab, setTab] = useState<SettingsTab>(activeTab || "workspace");

  useEffect(() => {
    if (activeTab && activeTab !== tab) {
      setTab(activeTab);
    }
  }, [activeTab, tab]);

  function selectTab(next: SettingsTab) {
    setTab(next);
    onTabChange?.(next);
  }

  // Workspace form
  const [brandName, setBrandName] = useState(settings.brandName);
  const [brandMark, setBrandMark] = useState(settings.brandMark);
  const [targetLabel, setTargetLabel] = useState(settings.targetLabel);
  const [monthlyTarget, setMonthlyTarget] = useState(String(settings.monthlyTarget));
  const [defaultTaxPct, setDefaultTaxPct] = useState(String(settings.defaultTaxPct || 0));
  const [defaultTerms, setDefaultTerms] = useState(settings.defaultTerms || "");
  const [savingWs, setSavingWs] = useState(false);

  // Security form
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function saveWorkspace(e: FormEvent) {
    e.preventDefault();
    setSavingWs(true);
    try {
      const res = await api.updateSettings({
        brandName: brandName.trim(),
        brandMark: brandMark.trim().toUpperCase(),
        targetLabel: targetLabel.trim(),
        monthlyTarget: Math.max(0, Number(monthlyTarget) || 0),
        defaultTaxPct: Math.max(0, Math.min(100, Number(defaultTaxPct) || 0)),
        defaultTerms: defaultTerms.trim(),
      });
      onSettingsUpdated(res.settings);
      onToast("Workspace settings saved");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to save settings", true);
    } finally {
      setSavingWs(false);
    }
  }

  async function toggleUserActive(u: User) {
    try {
      const res = await api.updateUser(u.id, { isActive: !u.isActive });
      onUsersUpdated(users.map((x) => (x.id === u.id ? res.user : x)));
      onToast(`${res.user.name} ${res.user.isActive ? "approved & activated" : "deactivated"}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update user", true);
    }
  }

  async function changeUserRole(u: User, role: "admin" | "member") {
    try {
      const res = await api.updateUser(u.id, { role });
      onUsersUpdated(users.map((x) => (x.id === u.id ? res.user : x)));
      onToast(`${res.user.name} is now ${role}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update role", true);
    }
  }

  function removeTeamMember(u: User) {
    onConfirm({
      title: `Remove ${u.name}?`,
      message: "Their CRM profile will be removed and any assigned leads will become unassigned.",
      okLabel: "Remove user",
      okClass: "danger",
      onConfirm: async () => {
        try {
          await api.deleteUser(u.id);
          onUsersUpdated(users.filter((x) => x.id !== u.id));
          onToast(`Removed ${u.name}`);
        } catch (err) {
          onToast(err instanceof Error ? err.message : "Could not delete user", true);
        }
      },
    });
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPass !== confirmPass) {
      onToast("New passwords do not match", true);
      return;
    }
    setChangingPass(true);
    try {
      await api.changePassword(newPass);
      setNewPass("");
      setConfirmPass("");
      onToast("Password updated");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Password change failed", true);
    } finally {
      setChangingPass(false);
    }
  }

  function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { leads?: unknown[]; quotations?: unknown[] };
        if (!parsed || !Array.isArray(parsed.leads)) {
          onToast("Invalid backup JSON — missing leads array", true);
          return;
        }
        onConfirm({
          title: "Import backup JSON?",
          message: `Replace current records with ${parsed.leads.length} leads and ${Array.isArray(parsed.quotations) ? parsed.quotations.length : 0} quotations from ${file.name}?`,
          okLabel: "Import & replace",
          okClass: "primary",
          onConfirm: async () => {
            try {
              const imported = await api.importBackup(parsed as { leads: []; quotations?: [] });
              onBootstrapReplaced(imported);
              onToast(`Imported ${imported.leads.length} leads`);
            } catch (err) {
              onToast(err instanceof Error ? err.message : "Backup import failed", true);
            }
          },
        });
      } catch {
        onToast("Could not parse JSON backup file", true);
      }
    };
    reader.readAsText(file);
  }

  const pendingCount = users.filter((u) => !u.isActive).length;

  return (
    <div className="panel view-enter">
      <div className="tabs">
        <button type="button" className={`tab-btn${tab === "workspace" ? " active" : ""}`} onClick={() => selectTab("workspace")}>
          Workspace
        </button>
        <button type="button" className={`tab-btn${tab === "team" ? " active" : ""}`} onClick={() => selectTab("team")}>
          Team ({users.length}){pendingCount > 0 ? ` · ${pendingCount} pending` : ""}
        </button>
        <button type="button" className={`tab-btn${tab === "notifications" ? " active" : ""}`} onClick={() => selectTab("notifications")}>
          Notifications{unreadNotificationCount > 0 ? ` (${unreadNotificationCount})` : ""}
        </button>
        <button type="button" className={`tab-btn${tab === "security" ? " active" : ""}`} onClick={() => selectTab("security")}>
          Security
        </button>
        <button type="button" className={`tab-btn${tab === "data" ? " active" : ""}`} onClick={() => selectTab("data")}>
          Backup &amp; Data
        </button>
      </div>

      {tab === "workspace" && (
        <form onSubmit={saveWorkspace} style={{ maxWidth: 680 }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="wsBrand">Brand name</label>
              <input id="wsBrand" value={brandName} onChange={(e) => setBrandName(e.target.value)} disabled={!isAdmin} required />
            </div>
            <div className="field">
              <label htmlFor="wsMark">Brand mark (2–3 chars)</label>
              <input id="wsMark" value={brandMark} maxLength={3} onChange={(e) => setBrandMark(e.target.value)} disabled={!isAdmin} required />
            </div>
            <div className="field">
              <label htmlFor="wsTargetLabel">Monthly target label</label>
              <input id="wsTargetLabel" value={targetLabel} onChange={(e) => setTargetLabel(e.target.value)} disabled={!isAdmin} required />
            </div>
            <div className="field">
              <label htmlFor="wsTargetAmt">Monthly target (₹)</label>
              <input id="wsTargetAmt" type="number" min="0" step="5000" value={monthlyTarget} onChange={(e) => setMonthlyTarget(e.target.value)} disabled={!isAdmin} />
            </div>
            <div className="field">
              <label htmlFor="wsTax">Default quotation GST (%)</label>
              <select id="wsTax" value={defaultTaxPct} onChange={(e) => setDefaultTaxPct(e.target.value)} disabled={!isAdmin}>
                <option value="0">0% (No GST)</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="wsTheme">Appearance (this device)</label>
              <select id="wsTheme" value={theme} onChange={(e) => onThemeChange(e.target.value as ThemeMode)}>
                <option value="system">System default</option>
                <option value="light">Light mode</option>
                <option value="dark">Dark mode</option>
              </select>
            </div>
            <div className="field full">
              <label htmlFor="wsTerms">Default quotation payment terms</label>
              <textarea id="wsTerms" value={defaultTerms} onChange={(e) => setDefaultTerms(e.target.value)} disabled={!isAdmin} />
            </div>
          </div>
          {isAdmin ? (
            <button type="submit" className="btn primary" style={{ marginTop: 18 }} disabled={savingWs}>
              {savingWs ? "Saving…" : "Save workspace settings"}
            </button>
          ) : (
            <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 14 }}>
              Only workspace owners and admins can modify brand and target settings.
            </p>
          )}

          <div className="pwa-install-box">
            <div className="pwa-install-copy">
              <b>{isInstalled ? "App installed" : "Install Nexford CRM"}</b>
              <span>
                {isInstalled
                  ? "Running in standalone app mode on this device."
                  : isIosInstallable
                    ? "In Safari, tap Share → Add to Home Screen to install."
                    : canInstall
                      ? "Install to your home screen or desktop for faster app-like access."
                      : "Use your browser menu (Install app / Add to Home screen) anytime."}
              </span>
            </div>
            {canInstall && (
              <button type="button" className="btn sm primary" onClick={onInstall}>
                <Download size={14} /> Install app
              </button>
            )}
          </div>
        </form>
      )}

      {tab === "team" && (
        <div>
          <p style={{ color: "var(--muted)", fontSize: 13.5, marginBottom: 16 }}>
            New teammates can register from the <b>Create account</b> tab on the sign-in screen.
            They stay pending until an owner or admin approves them below.
          </p>
          <div className="cards-grid">
            {users.map((u) => (
              <div key={u.id} className="team-card">
                <span className="avatar" style={{ background: u.avatarColor }}>
                  {initials(u.name)}
                </span>
                <div className="team-info">
                  <b>{u.name}</b>
                  <span className="team-email">{u.email}</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                    <span
                      className="tag"
                      style={{
                        background: u.isActive ? "var(--green-soft)" : "var(--amber-soft)",
                        color: u.isActive ? "var(--green)" : "var(--amber)",
                      }}
                    >
                      {u.isActive ? "Active" : "Pending approval"}
                    </span>
                    <span className="tag" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}>
                      {u.role}
                    </span>
                  </div>
                </div>
                {isAdmin && u.role !== "owner" && u.id !== currentUser.id && (
                  <div className="team-actions">
                    <select
                      className="filter-select compact"
                      value={u.role}
                      onChange={(e) => void changeUserRole(u, e.target.value as "member" | "admin")}
                    >
                      <option value="member">member</option>
                      <option value="admin">admin</option>
                    </select>
                    <button type="button" className="btn sm" onClick={() => void toggleUserActive(u)}>
                      {u.isActive ? "Deactivate" : "Approve"}
                    </button>
                    <button type="button" className="mini-btn del" title="Remove user" onClick={() => removeTeamMember(u)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "notifications" && (
        <div style={{ maxWidth: 640 }}>
          <h3 style={{ fontSize: 16, marginBottom: 6 }}>Live Team Notifications</h3>
          <p style={{ color: "var(--muted)", fontSize: 13.5, marginBottom: 18 }}>
            Every active team member automatically receives instant in-app alerts whenever someone adds, updates, assigns, or deletes leads, logs calls/notes, manages quotations, updates projects, records payments, changes team roles, or edits settings.
          </p>

          <div className="pwa-install-box" style={{ marginTop: 0, marginBottom: 14 }}>
            <div className="pwa-install-copy">
              <b>
                Device pop-up alerts &mdash;{" "}
                <span
                  style={{
                    color:
                      browserPermission === "granted" && browserAlertsEnabled
                        ? "var(--green)"
                        : browserPermission === "denied"
                          ? "var(--rose)"
                          : "var(--amber)",
                    display: "inline",
                  }}
                >
                  {browserPermission === "unsupported"
                    ? "Not supported"
                    : browserPermission === "denied"
                      ? "Blocked in browser"
                      : browserPermission === "granted"
                        ? browserAlertsEnabled
                          ? "Enabled"
                          : "Paused"
                        : "Off"}
                </span>
              </b>
              <span>
                {browserPermission === "unsupported"
                  ? "This browser does not support device notifications. In-app notifications still work live."
                  : browserPermission === "denied"
                    ? "Enable notification permission in your browser site settings to receive alerts when the tab is in the background."
                    : browserPermission === "granted"
                      ? "Show native alerts on this device when another teammate makes a change."
                      : "Tap Enable to receive real-time pop-up alerts on mobile or desktop."}
              </span>
            </div>
            {browserPermission === "default" && (
              <button
                type="button"
                className="btn sm primary"
                onClick={() => {
                  void onEnableBrowserAlerts().then((res) => {
                    if (res === "granted") onToast("Device notifications enabled");
                    else if (res === "denied") onToast("Permission blocked in browser settings", true);
                  });
                }}
              >
                <BellRing size={14} /> Enable alerts
              </button>
            )}
            {browserPermission === "granted" && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => onToggleBrowserAlerts(!browserAlertsEnabled)}
                >
                  {browserAlertsEnabled ? "Pause alerts" : "Resume alerts"}
                </button>
                <button type="button" className="btn sm primary" onClick={onSendTestNotification}>
                  <Bell size={14} /> Send test
                </button>
              </div>
            )}
          </div>

          <div className="info-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", marginTop: 12 }}>
            <div className="info">
              <span>In-app feed</span>
              <b>{notificationCount} recent</b>
              <small>{unreadNotificationCount} unread right now</small>
            </div>
            <div className="info">
              <span>Tracked actions</span>
              <b>All workspace updates</b>
              <small>Leads, follow-ups, quotes, projects, payments, team &amp; settings</small>
            </div>
          </div>
        </div>
      )}

      {tab === "security" && (
        <form onSubmit={handleChangePassword} style={{ maxWidth: 460 }}>
          <h3 style={{ fontSize: 16, marginBottom: 6 }}>Change password</h3>
          <p style={{ color: "var(--muted)", fontSize: 13.5, marginBottom: 16 }}>
            Update your sign-in password for <b>{currentUser.email}</b>.
          </p>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="secNew">New password (min 6 chars)</label>
              <input id="secNew" type="password" minLength={6} value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
            </div>
            <div className="field full">
              <label htmlFor="secConfirm">Confirm new password</label>
              <input id="secConfirm" type="password" minLength={6} value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} required />
            </div>
          </div>
          <button type="submit" className="btn primary" style={{ marginTop: 16 }} disabled={changingPass}>
            {changingPass ? "Updating…" : "Update password"}
          </button>

          <div className="divider-label" style={{ marginTop: 28 }}>Session</div>
          <div className="pwa-install-box" style={{ marginTop: 0 }}>
            <div className="pwa-install-copy">
              <b>{currentUser.name}</b>
              <span className="team-email">{currentUser.email}</span>
            </div>
            <button type="button" className="btn sm danger" onClick={onLogout}>
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </form>
      )}

      {tab === "data" && (
        <div style={{ maxWidth: 640 }}>
          <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 18 }}>
            All records are backed up and synced automatically. Export JSON or CSV anytime for offline copies.
          </p>

          <div className="data-grid">
            <button type="button" className="btn" onClick={() => downloadJsonBackup(data)}>
              <Download size={15} /> Export JSON backup
            </button>
            <button type="button" className="btn" onClick={() => downloadLeadsCsv(leads, quotations, users)}>
              <Download size={15} /> Export leads CSV
            </button>
            {isAdmin && (
              <>
                <button type="button" className="btn" style={{ gridColumn: "1 / -1" }} onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} /> Import JSON backup
                </button>
                <button
                  type="button"
                  className="btn danger"
                  style={{ gridColumn: "1 / -1" }}
                  onClick={() =>
                    onConfirm({
                      title: "Clear all leads & quotations?",
                      message: "Permanently deletes all leads, quotations, notes, projects, and payments. Team profiles and settings stay intact.",
                      okLabel: "Clear everything",
                      okClass: "danger",
                      onConfirm: async () => {
                        try {
                          const refreshed = await api.clearData();
                          onBootstrapReplaced(refreshed);
                          onToast("Workspace cleared");
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : "Clear failed", true);
                        }
                      },
                    })
                  }
                >
                  Clear all CRM records
                </button>
              </>
            )}
          </div>
          <input ref={fileInputRef} type="file" accept=".json,application/json" className="sr-only" onChange={handleImportFile} />
        </div>
      )}
    </div>
  );
}
