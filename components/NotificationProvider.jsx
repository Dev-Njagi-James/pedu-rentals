"use client";

import { useState, useEffect, useRef, useCallback, createContext, useContext } from "react";
import { toast } from "sonner";
import { useRealtimeChannel } from "@/lib/hooks/useRealtimeChannel";

const NotificationContext = createContext(null);

export function useNotificationContext() {
  const ctx = useContext(NotificationContext);
  if (!ctx) return { sections: {}, total: 0, markSeen: () => {}, refresh: () => {} };
  return ctx;
}

export function NotificationProvider({ children }) {
  const [sections, setSections] = useState({});
  const [total, setTotal] = useState(0);
  const [recipient, setRecipient] = useState(null);
  const lastSeenIdRef = useRef(null);
  const firstLoadRef = useRef(true);
  const originalTitleRef = useRef(null);
  const debounceRef = useRef(null);
  const mountedRef = useRef(false);
  const sectionsRef = useRef({});
  sectionsRef.current = sections;

  const fetchSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/notifications/summary", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (!mountedRef.current) return;

      if (json.recipient && json.recipient !== recipient) {
        setRecipient(json.recipient);
      }

      const { sections: s, total: t, latest } = json;
      setSections(s);
      sectionsRef.current = s;
      setTotal(t);

      if (latest && latest.id) {
        if (!firstLoadRef.current && lastSeenIdRef.current !== null && latest.id > lastSeenIdRef.current) {
          toast(latest.title);
        }
        lastSeenIdRef.current = latest.id;
      }
      firstLoadRef.current = false;
    } catch {
      // ignore failures silently
    }
  }, [recipient]);

  useEffect(() => {
    mountedRef.current = true;
    fetchSummary();
    return () => { mountedRef.current = false; };
  }, [fetchSummary]);

  // Poll every 30s while visible
  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === "visible") {
        fetchSummary();
      }
    };
    const interval = setInterval(poll, 30000);
    return () => clearInterval(interval);
  }, [fetchSummary]);

  // Refetch on visibilitychange to visible and window focus
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchSummary();
    };
    const onFocus = () => fetchSummary();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchSummary]);

  // Ably realtime subscription to notify:<recipient>
  useRealtimeChannel(
    recipient ? `notify:${recipient}` : null,
    useCallback((eventName, data) => {
      if (eventName === "new") {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(fetchSummary, 300);
      }
    }, [fetchSummary]),
  );

  // document.title
  useEffect(() => {
    if (originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }
    if (total > 0) {
      document.title = `(${total}) ${originalTitleRef.current}`;
    } else {
      document.title = originalTitleRef.current;
    }
    return () => {
      document.title = originalTitleRef.current;
    };
  }, [total]);

  const markSeen = useCallback(async (sectionList) => {
    const currentSections = sectionsRef.current;
    const filtered = sectionList.filter((s) => (currentSections[s] ?? 0) > 0);
    if (filtered.length === 0) return;

    const prev = { ...currentSections };
    const lost = filtered.reduce((sum, s) => sum + (prev[s] ?? 0), 0);
    const optimistic = { ...prev };
    filtered.forEach((s) => { optimistic[s] = 0; });
    setSections(optimistic);
    sectionsRef.current = optimistic;
    setTotal((t) => Math.max(0, t - lost));

    try {
      const res = await fetch("/api/v1/notifications/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sections: filtered }),
      });
      if (!res.ok) throw new Error("seen failed");
      const data = await res.json();
      setSections(data.sections ?? {});
      sectionsRef.current = data.sections ?? {};
      setTotal(data.total ?? 0);
    } catch {
      await fetchSummary();
    }
  }, [fetchSummary]);

  const refresh = useCallback(() => {
    return fetchSummary();
  }, [fetchSummary]);

  const value = { sections, total, markSeen, refresh };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}