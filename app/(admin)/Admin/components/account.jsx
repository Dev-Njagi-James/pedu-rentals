"use client";

import { useState, useCallback, useEffect } from "react";
import { useRefresh } from "@/components/RefreshProvider";
import { useUser } from "@clerk/nextjs";
import { toast } from "sonner";
import styles from "../css/account.module.css";
import Avatar from "@/components/Avatar";
import UsageWidget from "./UsageWidget";

const ICON_PATHS = {
  edit: (
    <>
      <circle cx="9.5" cy="7.5" r="3.5" />
      <path d="M3 20c.3-3.3 2.8-5.5 6.5-5.5 1 0 1.9.2 2.8.5" />
      <path d="M13.5 20.5l.7-3.2 6-6a1.7 1.7 0 0 1 2.4 2.4l-6 6z" />
    </>
  ),
  save: (
    <>
      <rect x="4" y="4.5" width="14" height="17" rx="2.5" />
      <path d="M8 2.5v4M14 2.5v4M8 11h6M8 15h3" />
      <path d="m13.5 17.5 2 2 4-4.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c.5-3.2 2.8-5 7-5s6.5 1.8 7 5" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9m-3 3 3 3m-6 0 3 3" />
    </>
  ),
  storage: (
    <>
      <path d="M6 2.5h8l4 4V21H6z" />
      <path d="M14 2.5v5h5M9 12h6M9 16h6" />
    </>
  ),
  toggleOn: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m8 12 2.5 2.5L16 9" />
    </>
  ),
  toggleOff: (
    <circle cx="12" cy="12" r="10" />
  ),
  alert: (
    <>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4M12 17h.01" />
    </>
  ),
};

function Icon({ name, size = 18, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={`${styles.adminIcon} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[name] || ICON_PATHS.key}
    </svg>
  );
}

function SectionHeader({ title, description, children }) {
  return (
    <div className={styles.sectionHeader}>
      <div>
        <h2 className={styles.sectionTitle}>{title}</h2>
        {description && <p className={styles.sectionDesc}>{description}</p>}
      </div>
      {children && <div className={styles.sectionActions}>{children}</div>}
    </div>
  );
}

function InputField({ label, children, error, fullWidth = false }) {
  return (
    <label className={`${styles.inputField} ${fullWidth ? styles.fullWidth : ""}`}>
      <span className={styles.inputLabel}>{label}</span>
      <div className={styles.inputWrap}>{children}</div>
      {error && <span className={styles.fieldError}>{error}</span>}
    </label>
  );
}

function ConfirmDialog({ isOpen, title, message, onConfirm, onCancel, confirmLabel = "Confirm", variant = "danger" }) {
  if (!isOpen) return null;
  return (
    <div className={styles.overlay} onClick={onCancel}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h3 className={styles.dialogTitle}>{title}</h3>
        <p className={styles.dialogMessage}>{message}</p>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.btnSecondary} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={`${styles.btnPrimary} ${styles[variant]}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function PasswordDialog({ isOpen, requireCurrent, onClose, onSubmit }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (requireCurrent && !current) return setError("Enter your old password");
    if (next.length < 8) return setError("New password must be at least 8 characters");
    if (next !== confirm) return setError("Passwords do not match");
    setError("");
    setSaving(true);
    try {
      await onSubmit({ currentPassword: current, newPassword: next });
    } catch (err) {
      setError(err?.errors?.[0]?.longMessage || err?.message || "Failed to update password");
      setSaving(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={saving ? undefined : onClose}>
      <form
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pw-title">
        <h3 id="pw-title" className={styles.dialogTitle}>Authentication Change</h3>
        <div className={styles.dialogForm}>
          {requireCurrent && (
            <InputField label="Old password">
              <input type="password" className={styles.input} value={current}
                onChange={(e) => { setCurrent(e.target.value); setError(""); }}
                autoComplete="current-password" autoFocus disabled={saving} />
            </InputField>
          )}
          <InputField label="New password">
            <input type="password" className={styles.input} value={next}
              onChange={(e) => { setNext(e.target.value); setError(""); }}
              autoComplete="new-password" disabled={saving} />
          </InputField>
          <InputField label="Confirm password">
            <input type="password" className={styles.input} value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setError(""); }}
              autoComplete="new-password" disabled={saving} />
          </InputField>
          {error && <span className={styles.dialogError}>{error}</span>}
        </div>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.btnSecondary} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className={`${styles.btnPrimary} ${styles.primary}`} disabled={saving}>
            {saving ? "Saving..." : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
}

function formatDuration(minutes) {
  if (minutes % 1440 === 0) {
    const d = minutes / 1440;
    return d === 1 ? "24 hours" : `${d} days`;
  }
  if (minutes % 60 === 0) return `${minutes / 60} hours`;
  return `${minutes} min`;
}

function formatPrice(kes) {
  return kes === 0 ? "Free" : `KES ${kes.toLocaleString()}`;
}

function Toggle({ on, onClick, label, disabled = false }) {
  return (
    <button
      type="button"
      className={`${styles.toggle} ${on ? styles.toggleOn : styles.toggleOff}`}
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}>
      <span className={styles.toggleThumb} />
    </button>
  );
}

export default function AccountSecurityDashboard() {
  const { user, isLoaded } = useUser();
  const { tick } = useRefresh();
  const [pwOpen, setPwOpen] = useState(false);
  const passwordEnabled = user?.passwordEnabled ?? true;

  const handleChangePassword = useCallback(
    async ({ currentPassword, newPassword }) => {
      if (!user) throw new Error("User not loaded");
      const args = passwordEnabled
        ? { currentPassword, newPassword, signOutOfOtherSessions: true }
        : { newPassword };
      await user.updatePassword(args);
      toast.success("Password updated");
      setPwOpen(false);
    },
    [passwordEnabled, user],
  );

  // Feature toggles state
  const [featureToggles, setFeatureToggles] = useState({
    userPaymentAccess: false,
  });
  const [showPaymentAccessConfirm, setShowPaymentAccessConfirm] = useState(false);
  const [pendingPlanId, setPendingPlanId] = useState(null);

  const [plans, setPlans] = useState([]);
  const [configLoading, setConfigLoading] = useState(true);
  const [configBusy, setConfigBusy] = useState(false);

  const applyConfig = useCallback((cfg) => {
    setFeatureToggles((prev) => ({ ...prev, userPaymentAccess: !!cfg.gate?.enabled }));
    setPlans(cfg.plans || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/v1/admin/access-config", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load access settings");
        if (!cancelled) applyConfig(await res.json());
      } catch (err) {
        if (!cancelled) toast.error(err.message);
      } finally {
        if (!cancelled) setConfigLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [applyConfig, tick]);

  const patchConfig = useCallback(async (body) => {
    if (configBusy) return false;
    setConfigBusy(true);
    try {
      const res = await fetch("/api/v1/admin/access-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Update failed");
        return false;
      }
      applyConfig(data);
      return true;
    } catch {
      toast.error("Update failed");
      return false;
    } finally {
      setConfigBusy(false);
    }
  }, [applyConfig, configBusy]);

  const handleTogglePlan = useCallback((plan) => {
    if (plan.is_active) return;
    if (plan.price_kes > 0) {
      setPendingPlanId(plan.plan_id);
      setShowPaymentAccessConfirm(true);
    } else {
      patchConfig({ activePlanId: plan.plan_id });
    }
  }, [patchConfig]);

  // Display name, email, username from Clerk
  const displayName = user?.fullName || user?.firstName || "Admin Account";
  const email = user?.primaryEmailAddress?.emailAddress || "";
  const hasImage = user?.hasImage || false;
  const imageUrl = hasImage ? user?.imageUrl : null;
  const clerkUsername = user?.username || null;
  const handle = clerkUsername || user?.firstName?.toLowerCase() || null;

  const handleTogglePaymentAccess = useCallback((value) => {
    if (value) {
      setPendingPlanId(null);
      setShowPaymentAccessConfirm(true);
    } else {
      patchConfig({ gate: false });
    }
  }, [patchConfig]);

  const handleConfirmPaymentAccess = useCallback(async () => {
    await patchConfig(pendingPlanId ? { activePlanId: pendingPlanId } : { gate: true });
    setShowPaymentAccessConfirm(false);
    setPendingPlanId(null);
  }, [patchConfig, pendingPlanId]);

  const handleCancelPaymentAccess = useCallback(() => {
    setShowPaymentAccessConfirm(false);
    setPendingPlanId(null);
  }, []);

  if (!isLoaded) {
    return (
      <div className={styles.skeleton}>
        <div className={styles.skeletonHeader}>
          <div className={styles.skeletonAvatar} />
          <div className={styles.skeletonText} />
          <div className={styles.skeletonTextShort} />
        </div>
        <div className={styles.skeletonSection} />
        <div className={styles.skeletonSection} />
        <div className={styles.skeletonSection} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* ── Header ── */}
      <header className={styles.header}>
        <div className={styles.headerAvatar}>
          <Avatar
            imageUrl={imageUrl}
            name={displayName}
            size={80}
            className={styles.avatar}
          />
        </div>
        <div className={styles.headerInfo}>
          <h1 className={styles.displayName}>Admin Account</h1>
          {email && <p className={styles.email}>{email}</p>}
          {handle && <p className={styles.username}>@{handle}</p>}
        </div>
        <button
          type="button"
          className={styles.editBtn}
          onClick={() => setPwOpen(true)}
          aria-label="Change password">
          <Icon name="edit" size={20} />
        </button>
      </header>

      {/* ── Storage Plan ── */}
      <section className={`${styles.section} ${styles.sectionFlat}`}>
        <SectionHeader
          title="Storage plan"
          description="Your platform storage allowance, current usage, and billing period. Storage is managed by Stravon Tech Labs; contact us to change your plan."
        />
        <div className={styles.storageWidget}>
          <UsageWidget />
        </div>
      </section>

      {/* ── Feature Activation ── */}
      <section className={styles.section}>
        <SectionHeader title="Feature Activation" />

        <ul className={styles.featureList}>
          {[{ key: "userPaymentAccess", label: "User Payment Access" }].map(
            (feature) => (
              <li key={feature.key} className={styles.featureRow}>
                <span className={styles.featureLabel}>{feature.label}</span>
                <Toggle
                  on={featureToggles[feature.key]}
                  onClick={() =>
                    handleTogglePaymentAccess(!featureToggles[feature.key])
                  }
                  label={`Toggle ${feature.label}`}
                  disabled={configLoading || configBusy}
                />
              </li>
            ),
          )}
        </ul>
      </section>

      {/* ── Access Plans ── */}
      <section className={styles.section}>
        <SectionHeader title="Access Plans" />
        <p className={styles.planNote}>
          The active plan sets whether users pay. A paid plan turns User Payment
          Access on; the free plan turns it off.
        </p>
        <ul className={styles.featureList}>
          {plans.map((plan) => (
            <li key={plan.plan_id} className={styles.featureRow}>
              <div className={styles.planInfo}>
                <span className={styles.featureLabel}>{plan.plan_name}</span>
                <span className={styles.planMeta}>
                  {formatDuration(plan.duration_minutes)} ·{" "}
                  {formatPrice(plan.price_kes)}
                </span>
              </div>
              <Toggle
                on={plan.is_active}
                onClick={() => handleTogglePlan(plan)}
                label={
                  plan.is_active
                    ? `${plan.plan_name} plan is active`
                    : `Switch to ${plan.plan_name} plan`
                }
                disabled={configLoading || configBusy || plan.is_active}
              />
            </li>
          ))}
        </ul>
      </section>

      {/* Confirm dialog for payment access */}
      <PasswordDialog
        isOpen={pwOpen}
        requireCurrent={passwordEnabled}
        onClose={() => setPwOpen(false)}
        onSubmit={handleChangePassword}
      />
      <ConfirmDialog
        isOpen={showPaymentAccessConfirm}
        title="Enable User Payment Access?"
        message="Users will be charged for contact access using this plan. Continue?"
        onConfirm={handleConfirmPaymentAccess}
        onCancel={handleCancelPaymentAccess}
        confirmLabel="Enable"
        variant="danger"
      />
    </div>
  );
}