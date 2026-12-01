"use client";

import { useState } from "react";
import { useNotifications } from "@/app/hooks/useNotifications";
import { INBOX_CATEGORIES, DEFAULT_CATEGORY } from "./inboxCategories";
import { useSearchParams, useRouter } from "next/navigation";
import styles from "./css/AdminNav.module.css";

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
  const searchParams = useSearchParams();
  const router = useRouter();

  const currentActive = controlledTab ?? active;
  const currentCat = searchParams.get("cat");
  const activeCat = currentCat || DEFAULT_CATEGORY;
  const isInboxActive = currentActive === "inbox";

  const sectionForTab = (tabId) => {
    if (tabId === "overview") return "general";
    if (tabId === "inbox") return "inbox";
    return tabId;
  };

  const getTabBadgeCount = (tabId) => {
    if (tabId === "inbox") {
      let sum = 0;
      for (const key of Object.keys(sections)) {
        if (key === "inbox" || key.startsWith("inbox.")) {
          sum += sections[key] ?? 0;
        }
      }
      return sum;
    }
    const section = sectionForTab(tabId);
    return sections[section] ?? 0;
  };

  const selectTab = (id) => {
    if (disabled) return;

    setActive(id);
    onTabChange?.(id);

    if (id === "overview") {
      markSeen(["overview", "general"]);
    } else if (id !== "inbox") {
      markSeen([id]);
    }
  };

  const handleCategorySelect = (catId) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "inbox");
    params.set("cat", catId);
    router.push(`/Admin?${params.toString()}`, { scroll: false });
  };

  const TABS = [
    { id: "overview", label: "Overview", iconName: "dashboard-circle" },
    { id: "inbox", label: "Inbox", iconName: "mail-02" },
    { id: "transactions", label: "Transactions", iconName: "money-exchange-02" },
    { id: "pricing", label: "Pricing", iconName: "dollar-circle" },
    { id: "listings", label: "Listings", iconName: "building-06" },
    { id: "account", label: "Account", iconName: "user-circle" },
    { id: "help", label: "Documentation", iconName: "important-book" },
  ];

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
            const count = getTabBadgeCount(id);
            const showBadge = count > 0;
            const badgeCount = count > 99 ? "99+" : count;
            const ariaLabel = showBadge ? `${label}, ${count} unread` : label;
            const isInbox = id === "inbox";
            const isTabActive = currentActive === id;

            return (
              <div key={id} className={styles.navItemWrapper}>
                <button
                  type="button"
                  className={`${styles.navItem} ${
    isTabActive
      ? isInbox
        ? styles.navItemActiveText
        : styles.navItemActive
      : ""
  }`}
                  onClick={() => {
                    if (isInbox) {
                      setActive("inbox");
                      if (currentActive !== "inbox") {
                        router.push(`/Admin?tab=inbox`, { scroll: false });
                      }
                    } else {
                      selectTab(id);
                    }
                  }}
                  aria-label={ariaLabel}
                  title={label}
                  aria-current={currentActive === id ? "page" : undefined}
                  >
                  <span className={styles.navIcon}>
                    <HugeIcon name={iconName} size={20} />
                    {showBadge && (
                      <span className={styles.navBadge}>{badgeCount}</span>
                    )}
                  </span>
                  <span className={styles.navLabel}>{label}</span>
                </button>

                {isInbox && (
                  <div className={styles.navSubWrap}>
                    <ul className={styles.navSubList}>
                    {INBOX_CATEGORIES.map((cat) => {
                      const count = sections[cat.sectionKey] ?? 0;
                      const showBadge = count > 0;
                      const badgeCount = count > 99 ? "99+" : count;
                      const isActive = isInboxActive && activeCat === cat.id;
                      return (
                        <li key={cat.id}>
                          <button
                            type="button"
                            className={`${styles.navSubItem} ${
                              isActive ? styles.navSubItemActive : ""
                            }`}
                            onClick={() => handleCategorySelect(cat.id)}
                            aria-label={`${cat.label}${showBadge ? `, ${count} unread` : ""}`}>
                            <span className={styles.navIcon}>
                              <HugeIcon name={cat.iconName} size={20} />
                              {showBadge && (
                                <span className={styles.navBadge}>{badgeCount}</span>
                              )}
                            </span>
                            <span className={styles.navLabel}>{cat.label}</span>
                          </button>
                        </li>
                      );
                    })}
                    </ul>
                  </div>
                )}
              </div>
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
