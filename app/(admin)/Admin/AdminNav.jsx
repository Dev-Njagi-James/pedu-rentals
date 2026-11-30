"use client";

import { useState } from "react";
import { useNotifications } from "@/app/hooks/useNotifications";
import styles from "./css/AdminNav.module.css";

const TABS = [
  { id: "overview", label: "Overview", iconName: "dashboard-circle" },
  { id: "inbox", label: "Inbox", iconName: "mail-02" },
  { id: "transactions", label: "Transactions", iconName: "money-exchange-02" },
  { id: "pricing", label: "Pricing", iconName: "dollar-circle" },
  { id: "listings", label: "Listings", iconName: "building-06" },
  { id: "account", label: "Account", iconName: "user-circle" },
  { id: "help", label: "Documentation", iconName: "important-book" },
];


const DefaultPanel = ({ label }) => (
  <div
    style={{
      padding: "32px 24px",
      background: "#fafafa",
      borderRadius: 8,
      border: "1px dashed #ddd",
      color: "#666",
      fontSize: 14,
    }}>
    <strong>{label}</strong> panel — replace with your component.
  </div>
);

/* Hugeicons web icon font — stylesheet loaded globally in app/layout.jsx
   (https://cdn.hugeicons.com/font/hgi-stroke-rounded.css).
   Renders one glyph given its icon name; size via font-size. */
const HugeIcon = ({ name, size = 20 }) => (
  <span
    className={`hgi-stroke hgi-${name}`}
    style={{ fontSize: size, lineHeight: 1 }}
    aria-hidden="true"
  />
);

export default function AdminNav({
  panels = {},
  defaultTab = "listings",
  activeTab: controlledTab,
  onTabChange,
  orgImage,
  orgName,
  onOrgImageChange,
  disabled = false,
}) {
  const [active, setActive] = useState(defaultTab);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const { sections, markSeen } = useNotifications();

  const currentActive = controlledTab ?? active;

  const sectionForTab = (tabId) => (tabId === "overview" ? "general" : tabId);

  const selectTab = (id) => {
    if (disabled) return;

    setActive(id);
    onTabChange?.(id);

    if (id === "overview") {
      markSeen(["overview", "general"]);
    } else {
      markSeen([id]);
    }
  };

  return (
    <div className={styles.root}>
      {/* ── DESKTOP / TABLET SIDEBAR ── */}
      <aside
        className={`${styles.sidebar} ${sidebarHovered ? styles.sidebarExpanded : ""} ${disabled ? styles.sidebarDisabled : ""}`}
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        onFocus={() => setSidebarHovered(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setSidebarHovered(false);
          }
        }}>
        {/* main tabs */}
        <nav className={styles.nav} aria-label="Main navigation">
          {TABS.map(({ id, label, iconName }) => {
            const section = sectionForTab(id);
            const count = sections[section] ?? 0;
            const showBadge = count > 0;
            const badgeCount = count > 99 ? "99+" : count;
            const ariaLabel = showBadge ? `${label}, ${count} unread` : label;
            return (
              <button
                key={id}
                type="button"
                className={`${styles.navItem} ${currentActive === id ? styles.navItemActive : ""}`}
                onClick={() => selectTab(id)}
                aria-label={ariaLabel}
                title={label}
                aria-current={currentActive === id ? "page" : undefined}>
                <span className={styles.navIcon}>
                  <HugeIcon name={iconName} size={20} />
                  {showBadge && (
                    <span className={styles.navBadge}>{badgeCount}</span>
                  )}
                </span>
                <span className={styles.navLabel}>{label}</span>
              </button>
            );
          })}
        </nav>       
      </aside>

      {/* ── CONTENT ── */}
      <div className={styles.content}>
        {/* panel */}
        <div className={styles.panelWrap}>
          {panels[currentActive] ?? <DefaultPanel label={currentActive} />}
        </div>
      </div>
    </div>
  );
}
