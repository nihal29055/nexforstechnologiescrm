import {
  LayoutGrid,
  Users,
  Phone,
  FileText,
  Briefcase,
  BarChart3,
  Settings as SettingsIcon,
  Sun,
  Moon,
  Monitor,
  LogOut,
  Pencil,
  Download,
} from "lucide-react";
import type { Settings, SettingsTab, ThemeMode, User, ViewName } from "../types";
import { initials, inrShort } from "../utils";
import BrandMark from "./BrandMark";

interface Props {
  activeView: ViewName;
  onNavigate: (view: ViewName, opts?: { tab?: SettingsTab }) => void;
  settings: Settings;
  user: User;
  leadCount: number;
  fuCount: number;
  overdueCount: number;
  quoteCount: number;
  clientCount: number;
  wonThisMonth: number;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onLogout: () => void;
  canInstall: boolean;
  onInstall: () => void;
}

export default function Sidebar({
  activeView,
  onNavigate,
  settings,
  user,
  leadCount,
  fuCount,
  overdueCount,
  quoteCount,
  clientCount,
  wonThisMonth,
  theme,
  onCycleTheme,
  onLogout,
  canInstall,
  onInstall,
}: Props) {
  const target = Math.max(0, settings.monthlyTarget || 0);
  const pct = target > 0 ? Math.round((wonThisMonth / target) * 100) : 0;

  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  const themeLabel = theme === "dark" ? "Dark" : theme === "light" ? "Light" : "Auto";

  const items: { id: ViewName; label: string; icon: typeof LayoutGrid; count?: number; alert?: boolean }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
    { id: "leads", label: "Leads", icon: Users, count: leadCount },
    { id: "followups", label: "Follow-ups", icon: Phone, count: fuCount, alert: overdueCount > 0 },
    { id: "quotations", label: "Quotations", icon: FileText, count: quoteCount },
    { id: "clients", label: "Clients", icon: Briefcase, count: clientCount },
    { id: "reports", label: "Reports", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: SettingsIcon },
  ];

  const mobileItems: { id: ViewName; label: string; icon: typeof LayoutGrid; badge?: number }[] = [
    { id: "dashboard", label: "Home", icon: LayoutGrid },
    { id: "leads", label: "Leads", icon: Users },
    { id: "followups", label: "Calls", icon: Phone, badge: fuCount },
    { id: "quotations", label: "Quotes", icon: FileText },
    { id: "clients", label: "Clients", icon: Briefcase },
  ];

  return (
    <>
      <aside className="sidebar">
        <button
          type="button"
          className="brand brand-btn"
          onClick={() => onNavigate("dashboard")}
          aria-label={`${settings.brandName} — Go to dashboard`}
        >
          <BrandMark mark={settings.brandMark} size={38} />
          <div className="brand-wordmark">
            <b>{settings.brandName === "Nexford Technologies" ? "Nexford" : settings.brandName}</b>
            <span>{settings.brandName === "Nexford Technologies" ? "TECHNOLOGIES" : "SALES CRM"}</span>
          </div>
        </button>

        <nav className="nav" aria-label="CRM sections">
          <div className="nav-label">Menu</div>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={activeView === item.id ? "active" : ""}
                onClick={() => onNavigate(item.id)}
              >
                <Icon size={18} />
                {item.label}
                {item.count !== undefined && (
                  <span className={`count${item.alert ? " alert" : ""}`}>{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="side-foot">
          <div className="side-foot-top">
            <b>{settings.targetLabel}</b>
            <button
              type="button"
              className="edit-target"
              onClick={() => onNavigate("settings", { tab: "workspace" })}
              title="Edit target & settings"
              aria-label="Edit target"
            >
              <Pencil size={13} />
            </button>
          </div>
          <p>Won deals against this month&rsquo;s goal</p>
          <div className="bar">
            <i style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
          <small>
            {target > 0 ? `${inrShort(wonThisMonth)} of ${inrShort(target)} · ${pct}%` : "No goal set yet — edit in Settings"}
          </small>
        </div>

        {canInstall && (
          <button type="button" className="install-side-btn" onClick={onInstall}>
            <Download size={14} />
            Install app
          </button>
        )}

        <div className="side-tools">
          <button type="button" className="side-tool-btn" onClick={onCycleTheme} title="Switch theme">
            <ThemeIcon size={14} />
            {themeLabel}
          </button>
          <button type="button" className="side-tool-btn" onClick={onLogout} title="Sign out">
            <LogOut size={14} />
            Sign out
          </button>
        </div>

        <div className="mobile-tools">
          {canInstall && (
            <button type="button" className="side-tool-btn" onClick={onInstall} aria-label="Install app" title="Install app">
              <Download size={15} />
            </button>
          )}
          <button
            type="button"
            className={`side-tool-btn${activeView === "reports" ? " active" : ""}`}
            onClick={() => onNavigate("reports")}
            aria-label="Reports"
            aria-current={activeView === "reports" ? "page" : undefined}
          >
            <BarChart3 size={15} />
          </button>
          <button type="button" className="side-tool-btn" onClick={onCycleTheme} aria-label="Switch theme">
            <ThemeIcon size={15} />
          </button>
          <button
            type="button"
            className={`side-tool-btn${activeView === "settings" ? " active" : ""}`}
            onClick={() => onNavigate("settings")}
            aria-label="Settings"
            aria-current={activeView === "settings" ? "page" : undefined}
          >
            <SettingsIcon size={15} />
          </button>
        </div>

        <div className="user-chip">
          <div className="avatar" style={{ background: user.avatarColor }}>
            {initials(user.name)}
          </div>
          <div className="who">
            <b>{user.name}</b>
            <span>{user.title || user.role}</span>
          </div>
        </div>
      </aside>

      <nav className="bottom-nav" aria-label="Mobile CRM sections">
        {mobileItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={activeView === item.id ? "active" : ""}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={20} />
              {item.label}
              {item.badge !== undefined && item.badge > 0 && <span className="bdot">{item.badge}</span>}
            </button>
          );
        })}
      </nav>
    </>
  );
}
