"use client";

import { useState, useCallback, createContext, useContext } from "react";
import { invalidateAdminCache } from "@/lib/cache/adminCache";
import { NotificationProvider, useNotificationContext } from "./NotificationProvider";

const RefreshContext = createContext(null);

export function useRefresh() {
  const ctx = useContext(RefreshContext);
  if (!ctx) return null;
  return ctx;
}

export function RefreshProvider({ children }) {
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const { refresh: notifyRefresh } = useNotificationContext();

  const refresh = useCallback(async () => {
    invalidateAdminCache();
    setTick((t) => t + 1);
    await notifyRefresh();
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 600);
  }, [notifyRefresh]);

  const value = { tick, refreshing, refresh };

  return (
    <RefreshContext.Provider value={value}>
      {children}
    </RefreshContext.Provider>
  );
}

export function Providers({ children }) {
  return (
    <NotificationProvider>
      <RefreshProvider>{children}</RefreshProvider>
    </NotificationProvider>
  );
}
