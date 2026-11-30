"use client";

import { useNotificationContext } from "@/components/NotificationProvider";

export function useNotifications() {
  const { total, sections, markSeen } = useNotificationContext();
  return { count: total, sections, markSeen };
}
