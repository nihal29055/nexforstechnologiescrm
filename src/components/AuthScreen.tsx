import { useState, type FormEvent } from "react";
import { Check, ShieldCheck, BarChart3, FileText } from "lucide-react";
import { api } from "../api";
import type { User } from "../types";
import BrandMark from "./BrandMark";

interface Props {
  workspace: { brandName: string; brandMark: string };
  initialMode?: "signin" | "signup" | "forgot" | "reset";
  onAuthenticated: (user: User) => void;
  onResetComplete?: () => void;
}

export default function AuthScreen({ workspace, initialMode = "signin", onAuthenticated, onResetComplete }: Props) {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot" | "reset">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [brandName, setBrandName] = useState(workspace.brandName || "Nexford Technologies");
  const [brandMark, setBrandMark] = useState(workspace.brandMark || "NF");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      if (mode === "reset") {
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        await api.changePassword(password);
        setInfo("Password updated! Taking you to your workspace…");
        onResetComplete?.();
        return;
      }
      if (mode === "forgot") {
        await api.resetPassword(email);
        setInfo("Password reset link sent! Check your email inbox (and spam folder).");
        return;
      }
      if (mode === "signup") {
        const res = await api.signUp({
          name: name.trim(),
          email: email.trim(),
          password,
          brandName: brandName.trim() || "Nexford Technologies",
          brandMark: brandMark.trim().toUpperCase() || "NF",
        });
        if (res.needsEmailConfirmation) {
          setInfo("Account created! Check your email to confirm your address, then sign in here.");
          setMode("signin");
          setPassword("");
          return;
        }
        if (res.user) onAuthenticated(res.user);
      } else {
        const res = await api.login(email.trim(), password);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError("Enter your email address first to resend the confirmation link.");
      return;
    }
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await api.resendConfirmation(email);
      setInfo("Confirmation email sent! Check your inbox.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend confirmation email");
    } finally {
      setBusy(false);
    }
  }

  const showUnconfirmedHelp = error.toLowerCase().includes("confirm your email");

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div className="brand" style={{ padding: 0 }}>
          <BrandMark mark={workspace.brandMark} size={42} />
          <div className="brand-wordmark">
            <b>{workspace.brandName === "Nexford Technologies" ? "Nexford" : workspace.brandName}</b>
            <span>{workspace.brandName === "Nexford Technologies" ? "TECHNOLOGIES" : "SALES CRM"}</span>
          </div>
        </div>

        <div className="auth-hero-copy">
          <h1>Close more deals without losing a single follow-up.</h1>
          <p>
            Track leads, send itemized GST quotations, record payments, and monitor your
            team&rsquo;s sales pipeline in one place.
          </p>
          <div className="auth-features">
            <div className="auth-feature">
              <span><Check size={15} /></span>
              Drag-and-drop sales pipeline &amp; automated stage logs
            </div>
            <div className="auth-feature">
              <span><FileText size={15} /></span>
              Itemized quotations with GST, WhatsApp share &amp; print PDF
            </div>
            <div className="auth-feature">
              <span><BarChart3 size={15} /></span>
              Live funnel reports, revenue trends &amp; payment ledger
            </div>
            <div className="auth-feature">
              <span><ShieldCheck size={15} /></span>
              Role-based team access &amp; admin-approved signups
            </div>
          </div>
        </div>

        <div className="auth-foot">&copy; {new Date().getFullYear()} {workspace.brandName} &middot; Sales CRM</div>
      </div>

      <div className="auth-pane">
        <div className="auth-card">
          <div className="mobile-auth-brand">
            <BrandMark mark={workspace.brandMark} size={38} />
            <div className="brand-wordmark">
              <b>{workspace.brandName === "Nexford Technologies" ? "Nexford" : workspace.brandName}</b>
              <span>{workspace.brandName === "Nexford Technologies" ? "TECHNOLOGIES" : "SALES CRM"}</span>
            </div>
          </div>
          {mode !== "reset" && (
            <div className="tabs" style={{ marginBottom: 18 }}>
              <button
                type="button"
                className={`tab-btn${mode === "signin" || mode === "forgot" ? " active" : ""}`}
                onClick={() => {
                  setMode("signin");
                  setError("");
                  setInfo("");
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className={`tab-btn${mode === "signup" ? " active" : ""}`}
                onClick={() => {
                  setMode("signup");
                  setError("");
                  setInfo("");
                }}
              >
                Create account
              </button>
            </div>
          )}

          <h2>
            {mode === "signup"
              ? "Create account"
              : mode === "forgot"
                ? "Reset password"
                : mode === "reset"
                  ? "Set new password"
                  : "Welcome back"}
          </h2>
          <p className="sub">
            {mode === "signup"
              ? "The first account created becomes the workspace Owner. Additional team members await admin approval."
              : mode === "forgot"
                ? "Enter your email and we will send you a password reset link."
                : mode === "reset"
                  ? "Choose a new password for your account."
                  : `Sign in to manage ${workspace.brandName} leads, quotes, and clients.`}
          </p>

          {error && (
            <div className="auth-error">
              {error}
              {showUnconfirmedHelp && (
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ color: "inherit", textDecoration: "underline", padding: 0, minHeight: "auto" }}
                    onClick={() => void handleResend()}
                  >
                    Resend confirmation email
                  </button>
                </div>
              )}
            </div>
          )}
          {info && (
            <div
              className="auth-hint"
              style={{ marginTop: 0, marginBottom: 14, background: "var(--green-soft)", borderColor: "var(--green)", color: "var(--green)" }}
            >
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="form-grid">
            {mode === "signup" && (
              <>
                <div className="field full">
                  <label htmlFor="authName">Your name *</label>
                  <input id="authName" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Full name" />
                </div>
                <div className="field">
                  <label htmlFor="authBrand">Workspace name</label>
                  <input id="authBrand" value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Nexford Technologies" />
                </div>
                <div className="field">
                  <label htmlFor="authMark">Short mark</label>
                  <input id="authMark" value={brandMark} maxLength={3} onChange={(e) => setBrandMark(e.target.value)} placeholder="NF" />
                </div>
              </>
            )}

            {mode !== "reset" && (
              <div className="field full">
                <label htmlFor="authEmail">Email *</label>
                <input
                  id="authEmail"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@company.com"
                />
              </div>
            )}

            {mode !== "forgot" && (
              <div className="field full">
                <label htmlFor="authPass">{mode === "reset" ? "New password *" : "Password *"}</label>
                <input
                  id="authPass"
                  type="password"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={mode === "signin" ? 1 : 6}
                  placeholder={mode === "signin" ? "Enter password" : "At least 6 characters"}
                />
              </div>
            )}

            {mode === "reset" && (
              <div className="field full">
                <label htmlFor="authPassConfirm">Confirm new password *</label>
                <input
                  id="authPassConfirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Repeat new password"
                />
              </div>
            )}

            {mode === "signin" && (
              <div className="field full" style={{ alignItems: "flex-end", marginTop: -4 }}>
                <button
                  type="button"
                  className="link-btn"
                  style={{ fontSize: 13, minHeight: 28, padding: "2px 4px" }}
                  onClick={() => {
                    setMode("forgot");
                    setError("");
                    setInfo("");
                  }}
                >
                  Forgot password?
                </button>
              </div>
            )}

            <div className="field full" style={{ marginTop: 4 }}>
              <button type="submit" className="btn primary" disabled={busy} style={{ width: "100%", minHeight: 46 }}>
                {busy
                  ? "Please wait…"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : mode === "reset"
                        ? "Update password"
                        : "Sign in"}
              </button>
            </div>

            {mode === "forgot" && (
              <div className="field full" style={{ textAlign: "center" }}>
                <button
                  type="button"
                  className="link-btn"
                  style={{ fontSize: 13, justifyContent: "center" }}
                  onClick={() => {
                    setMode("signin");
                    setError("");
                    setInfo("");
                  }}
                >
                  Back to sign in
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
