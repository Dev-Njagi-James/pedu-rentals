export const INBOX_CATEGORIES = [
  { id: "messages", label: "Messages", iconName: "message-02", sectionKey: "inbox.messages" },
  { id: "mail", label: "Mail", iconName: "mail-02", sectionKey: "inbox.mail" },
  { id: "reports", label: "Reports", iconName: "school-report-card", sectionKey: "inbox.reports" },
  { id: "approvals", label: "Approvals", iconName: "checkmark-circle-02", sectionKey: "inbox.approvals" },
  { id: "alerts", label: "System Alerts", iconName: "alert-01", sectionKey: "inbox.alerts" },
];

export const VALID_CATEGORIES = INBOX_CATEGORIES.map((c) => c.id);
export const DEFAULT_CATEGORY = "mail";
export const LISTER_CATEGORY_IDS = INBOX_CATEGORIES.map((c) => c.id);