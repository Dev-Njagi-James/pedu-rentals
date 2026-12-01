"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useNotifications } from "@/app/hooks/useNotifications";
import styles from "../css/inbox.module.css";
import { INBOX_CATEGORIES, DEFAULT_CATEGORY } from "../inboxCategories";

const HugeIcon = ({ name, size = 20, className = "" }) => (
  <i
    className={`hgi hgi-stroke hgi-rounded hgi-${name} ${className}`}
    style={{ fontSize: size, lineHeight: 1, display: "inline-block" }}
    aria-hidden="true"
  />
);

const SAMPLE_MAIL = [
  {
    id: "m1",
    type: "received",
    unread: true,
    from: "John Doe",
    fromEmail: "john.doe@example.com",
    to: null,
    subject: "Question about listing #4521",
    preview: "Hi, I'm interested in the property at 123 Main St. Is it still available?",
    time: Date.now() - 2 * 60 * 60 * 1000,
    body: `
      <p>Hi,</p>
      <p>I'm interested in the property at 123 Main St. Is it still available?</p>
      <p>Best regards,<br>John Doe</p>
    `,
  },
  {
    id: "m2",
    type: "received",
    unread: true,
    from: "Jane Smith",
    fromEmail: "jane.smith@company.com",
    to: null,
    subject: "Invoice #INV-2024-001",
    preview: "Please find attached the invoice for your recent subscription renewal.",
    time: Date.now() - 5 * 60 * 60 * 1000,
    body: `
      <p>Dear Customer,</p>
      <p>Please find attached the invoice for your recent subscription renewal.</p>
      <h3>Invoice Details</h3>
      <ul>
        <li>Plan: Premium</li>
        <li>Amount: $49.99</li>
        <li>Date: ${new Date().toLocaleDateString()}</li>
      </ul>
      <p><a href="https://example.com/invoice">View Invoice</a></p>
      <p><img src="https://via.placeholder.com/300x150" alt="Invoice preview" /></p>
      <p>Thank you for your business!</p>
    `,
  },
  {
    id: "m3",
    type: "received",
    unread: true,
    from: "Support Team",
    fromEmail: "support@pedurentals.com",
    to: null,
    subject: "Welcome to Pedu Rentals!",
    preview: "Welcome to our platform! Here's a quick guide to get you started.",
    time: Date.now() - 24 * 60 * 60 * 1000,
    body: `
      <h2>Welcome to Pedu Rentals!</h2>
      <p>We're excited to have you on board. Here's a quick guide to get you started:</p>
      <ol>
        <li>Complete your profile</li>
        <li>Add your first listing</li>
        <li>Set up payment methods</li>
      </ol>
      <p>If you have any questions, feel free to reach out to our support team.</p>
    `,
  },
  {
    id: "m4",
    type: "received",
    unread: false,
    from: "Marketing Team",
    fromEmail: "marketing@pedurentals.com",
    to: null,
    subject: "New features announcement",
    preview: "Check out the new analytics dashboard and improved search filters.",
    time: Date.now() - 3 * 24 * 60 * 60 * 1000,
    body: `
      <h2>New Features!</h2>
      <p>We've launched several new features:</p>
      <ul>
        <li>Analytics dashboard</li>
        <li>Improved search filters</li>
        <li>Mobile app updates</li>
      </ul>
      <p><a href="https://blog.pedurentals.com/new-features">Read more</a></p>
    `,
  },
  {
    id: "m5",
    type: "sent",
    unread: false,
    from: "You",
    fromEmail: "admin@pedurentals.com",
    to: "lister1@example.com",
    subject: "Re-list reminder: Your listing expires in 3 days",
    preview: "Your listing \"Cozy Apartment Downtown\" expires on Dec 15. Click to renew.",
    time: Date.now() - 4 * 24 * 60 * 60 * 1000,
    body: `
      <p>Hello,</p>
      <p>Your listing <strong>"Cozy Apartment Downtown"</strong> expires on <strong>Dec 15, 2024</strong>.</p>
      <p><a href="https://pedurentals.com/Lister?tab=listings">Renew now</a> to keep it active.</p>
      <hr />
      <p><small>This is an automated reminder from Pedu Rentals.</small></p>
    `,
  },
  {
    id: "m6",
    type: "sent",
    unread: false,
    from: "You",
    fromEmail: "admin@pedurentals.com",
    to: "lister2@example.com",
    subject: "Re-list reminder: Your listing expires tomorrow",
    preview: "Your listing \"Modern Studio\" expires tomorrow. Don't let it lapse!",
    time: Date.now() - 5 * 24 * 60 * 60 * 1000,
    body: `
      <p>Hello,</p>
      <p>Your listing <strong>"Modern Studio"</strong> expires <strong>tomorrow</strong>.</p>
      <p><a href="https://pedurentals.com/Lister?tab=listings">Renew now</a> to keep it active.</p>
      <hr />
      <p><small>This is an automated reminder from Pedu Rentals.</small></p>
    `,
  },
];

function formatRelativeTime(ts) {
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 7) return `${days}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatFullDateTime(ts) {
  return new Date(ts).toLocaleString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(name) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function hashColor(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 65%, 45%)`;
}

export default function Inbox() {
  const { sections, markSeen } = useNotifications();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [mailRows, setMailRows] = useState(SAMPLE_MAIL);
  const [selectedMail, setSelectedMail] = useState(null);

  const catParam = searchParams.get("cat");
  const activeCategory = INBOX_CATEGORIES.find((c) => c.id === catParam) ? catParam : DEFAULT_CATEGORY;
  const currentCategory = INBOX_CATEGORIES.find((c) => c.id === activeCategory);

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const cat of INBOX_CATEGORIES) {
      counts[cat.id] = sections[cat.sectionKey] ?? 0;
    }
    return counts;
  }, [sections]);

  // Stable ref to markSeen to avoid re-running effect when markSeen identity changes
  const markSeenRef = useRef(markSeen);
  markSeenRef.current = markSeen;

  // Mark category as seen when it changes — depend only on sectionKey
  useEffect(() => {
    if (currentCategory) {
      markSeenRef.current([currentCategory.sectionKey]);
    }
  }, [currentCategory?.sectionKey]);

  const handleMarkAllRead = () => {
    setMailRows((prev) => prev.map((m) => ({ ...m, unread: false })));
    markSeen(["inbox.mail"]);
  };

  const handleRowClick = (mail) => {
    if (mail.unread) {
      setMailRows((prev) =>
        prev.map((m) => (m.id === mail.id ? { ...m, unread: false } : m))
      );
    }
    setSelectedMail(mail);
  };

  const handleBack = () => {
    setSelectedMail(null);
  };

  const handleCategoryChange = (newCat) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("cat", newCat);
    router.push(`/Admin?${params.toString()}`, { scroll: false });
  };

  return (
    <div className={styles.inbox}>
      <div className={styles.panel}>
        <div className={styles.toolbar}>
          <h2 className={styles.panelTitle}>{currentCategory?.label ?? "Mail"}</h2>
          <button
            type="button"
            className={styles.toolbarBtn}
            onClick={handleMarkAllRead}
            aria-label="Mark all as read"
            title="Mark all as read">
            <HugeIcon name="mail-validation-01" size={18} />
          </button>
        </div>

        {activeCategory === "mail" ? (
          <div className={styles.mailPanel}>

            {selectedMail ? (
              <div className={styles.viewer}>
                <div className={styles.viewerHeader}>
                  <button
                    type="button"
                    className={styles.backBtn}
                    onClick={handleBack}
                    aria-label="Back to list"
                  >
                    <HugeIcon name="arrow-left-01" size={18} />
                  </button>
                  <div className={styles.viewerMeta}>
                    <h3 className={styles.viewerSubject}>{selectedMail.subject}</h3>
                    <div className={styles.viewerFrom}>
                      {selectedMail.type === "received" ? (
                        <>
                          <span>{selectedMail.from}</span>
                          <span className={styles.viewerSeparator}>{"<"}</span>
                          <a href={`mailto:${selectedMail.fromEmail}`}>{selectedMail.fromEmail}</a>
                          <span className={styles.viewerSeparator}>{">"}</span>
                        </>
                      ) : (
                        <>
                          <span>To:</span>
                          <a href={`mailto:${selectedMail.to}`}>{selectedMail.to}</a>
                          <span className={styles.sentTag}>Sent</span>
                        </>
                      )}
                    </div>
                    <div className={styles.viewerDate}>{formatFullDateTime(selectedMail.time)}</div>
                  </div>
                </div>
                <div className={styles.viewerBody}>
                  <iframe
                    className={styles.viewerIframe}
                    sandbox=""
                    srcDoc={`
                      <!DOCTYPE html>
                      <html>
                        <head>
                          <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline';">
                          <style>
                            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; padding: 16px; margin: 0; color: #1a1a2e; font-size: 14px; }
                            a { color: var(--admin-primary, #3b82f6); text-decoration: none; }
                            a:hover { text-decoration: underline; }
                            h1, h2, h3 { margin-top: 1.5em; margin-bottom: 0.5em; color: #1a1a2e; }
                            p { margin: 0.5em 0; }
                            ul, ol { padding-left: 1.5em; margin: 0.5em 0; }
                            img { max-width: 100%; height: auto; border-radius: 4px; }
                            hr { border: none; border-top: 1px solid #e8e8ed; margin: 1em 0; }
                            small { color: #6b6b7a; }
                          </style>
                        </head>
                        <body>${selectedMail.body}</body>
                      </html>
                    `}
                    title="Email content"
                  />
                </div>
                <div className={styles.viewerFooter}>
                  <button
                    type="button"
                    className={styles.replyBtn}
                    disabled
                    title="Coming soon"
                  >
                    Reply
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.list} role="list" aria-label="Mail messages">
                {mailRows.map((mail) => (
                  <article
                    key={mail.id}
                    className={`${styles.row} ${mail.unread ? styles.rowUnread : ""}`}
                    onClick={() => handleRowClick(mail)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleRowClick(mail);
                      }
                    }}
                  >
                    <div className={styles.rowAvatar} style={{ backgroundColor: hashColor(mail.fromEmail) }}>
                      {getInitials(mail.from)}
                    </div>
                    <div className={styles.rowContent}>
                      <div className={styles.rowHeader}>
                        <span className={`${styles.rowSender} ${mail.unread ? styles.rowSenderUnread : ""}`}>
                          {mail.type === "received" ? mail.from : `To: ${mail.to}`}
                          {mail.type === "sent" && <span className={styles.sentTagSmall}>Sent</span>}
                        </span>
                        <time className={styles.rowTime} dateTime={new Date(mail.time).toISOString()} suppressHydrationWarning>
                          {formatRelativeTime(mail.time)}
                        </time>
                      </div>
                      <div className={styles.rowSubject}>
                        <span className={`${styles.rowSubjectText} ${mail.unread ? styles.rowSubjectUnread : ""}`}>
                          {mail.subject}
                        </span>
                      </div>
                      <div className={`${styles.rowPreview} ${mail.unread ? styles.rowPreviewUnread : ""}`}>
                        {mail.preview}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <HugeIcon name={currentCategory?.iconName || "inbox"} size={48} />
            <p>Nothing here yet</p>
          </div>
        )}
      </div>
    </div>
  );
}