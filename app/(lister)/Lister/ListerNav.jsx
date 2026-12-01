"use client";

import { useState } from "react";
import { useNotifications } from "@/app/hooks/useNotifications";
import { useSearchParams, useRouter } from "next/navigation";
import styles from "./css/ListerNav.module.css";
import { INBOX_CATEGORIES, LISTER_CATEGORY_IDS, DEFAULT_CATEGORY } from "@/app/(admin)/Admin/inboxCategories";

const TABS = [
  { id: "listings", label: "Listings", iconName: "building-06" },
  { id: "add", label: "Add Listing", iconName: "add-circle" },
  { id: "analytics", label: "Analytics", iconName: "analytics-up" },
  { id: "account", label: "Account", iconName: "user-circle" },
  { id: "pricing", label: "Pricing", iconName: "dollar-circle" },
  { id: "inbox", label: "Inbox", iconName: "mail-02" },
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

export default function ListerNav({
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
  const { sections } = useNotifications();
  const searchParams = useSearchParams();
  const router = useRouter();

  const currentActive = controlledTab ?? active;
  const currentCat = searchParams.get("cat");

  const getTabBadgeCount = (id) => {
    if (id === "inbox") {
      let sum = 0;
      for (const key of Object.keys(sections)) {
        if (key === "inbox" || key.startsWith("inbox.")) {
          sum += sections[key] ?? 0;
        }
      }
      return sum;
    }
    return sections[id] ?? 0;
  };

  const selectTab = (id) => {
    if (disabled) return;

    setActive(id);
    if (id === "inbox") {
      if (currentActive !== "inbox") {
        router.push("/Lister?tab=inbox", { scroll: false });
      }
    } else {
      onTabChange?.(id);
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
            const count = getTabBadgeCount(id);
            const showBadge = count > 0;
            const badgeCount = count > 9 ? "9+" : count;
            const ariaLabel = showBadge ? `${label}, ${count} unread` : label;
            const isTabActive = currentActive === id;
            const isInbox = id === "inbox";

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

                {isInbox && (
                  <div className={styles.navSubWrap}>
                    <ul className={styles.navSubList}>
                    {LISTER_CATEGORY_IDS.map((catId) => {
                      const cat = INBOX_CATEGORIES.find((c) => c.id === catId);
                      if (!cat) return null;
                      const count = sections[cat.sectionKey] ?? 0;
                      const showBadge = count > 0;
                      const badgeCount = count > 9 ? "9+" : count;
                      const isActive =
                        currentActive === "inbox" &&
                        (currentCat || DEFAULT_CATEGORY) === cat.id;
                      return (
                        <li key={cat.id}>
                          <button
                            type="button"
                            className={`${styles.navSubItem} ${
                              isActive ? styles.navSubItemActive : ""
                            }`}
                            onClick={() => {
                              router.push(
                                `/Lister?tab=inbox&cat=${cat.id}`,
                                { scroll: false }
                              );
                            }}>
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
