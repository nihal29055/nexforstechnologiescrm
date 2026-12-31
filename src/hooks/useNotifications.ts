import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, mapNotification, type NotificationRow } from "../api";
import { supabase } from "../supabase";
import type { AppNotification } from "../types";

const BROWSER_ALERTS_KEY = "nf_crm_browser_alerts";

function readBrowserAlertsPref(): boolean {
  try {
    const val = localStorage.getItem(BROWSER_ALERTS_KEY);
    if (val === "0") return false;
  } catch {
    // ignore
  }
  return true;
}

export function buildNotificationUrl(n: Pick<AppNotification, "targetView" | "targetTab" | "entityType" | "entityId">): string {
  const params = new URLSearchParams();
  params.set("view", n.targetView || "dashboard");
  if (n.targetTab) params.set("tab", n.targetTab);
  if (n.entityId) {
    if (n.entityType === "lead") params.set("lead", String(n.entityId));
    else if (n.entityType === "quotation") params.set("quote", String(n.entityId));
    else if (n.entityType === "project") params.set("project", String(n.entityId));
  }
  return `/?${params.toString()}`;
}

function showBrowserNotification(title: string, body: string, tag: string, url: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const opts: NotificationOptions = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag,
    data: { url },
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && reg.showNotification) {
          return reg.showNotification(title, opts);
        }
        new Notification(title, opts);
      })
      .catch(() => {
        try {
          new Notification(title, opts);
        } catch {
          // ignore unsupported mobile fallback
        }
      });
  } else {
    try {
      new Notification(title, opts);
    } catch {
      // ignore
    }
  }
}

interface Options {
  userId: string | null;
  enabled: boolean;
  onIncoming: (n: AppNotification) => void;
  onRefreshWorkspace: () => void;
}

export function useNotifications({ userId, enabled, onIncoming, onRefreshWorkspace }: Options) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState<boolean>(readBrowserAlertsPref);

  const onIncomingRef = useRef(onIncoming);
  const onRefreshRef = useRef(onRefreshWorkspace);
  const browserAlertsRef = useRef(browserAlertsEnabled);
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onIncomingRef.current = onIncoming;
  }, [onIncoming]);
  useEffect(() => {
    onRefreshRef.current = onRefreshWorkspace;
  }, [onRefreshWorkspace]);
  useEffect(() => {
    browserAlertsRef.current = browserAlertsEnabled;
  }, [browserAlertsEnabled]);

  const fetchList = useCallback(async () => {
    if (!userId || !enabled) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listNotifications(userId, 50);
      setNotifications(list);
    } catch {
      // keep existing notifications quietly
    } finally {
      setLoading(false);
    }
  }, [userId, enabled]);

  useEffect(() => {
    if (!userId || !enabled) {
      setNotifications([]);
      return;
    }

    void fetchList();

    const channel = supabase
      .channel(`crm-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const item = mapNotification(payload.new as NotificationRow);
          setNotifications((prev) => {
            if (prev.some((x) => x.id === item.id)) return prev;
            return [item, ...prev].slice(0, 60);
          });

          // Trigger toast, OS alert, and live workspace sync for other people's actions
          // (or unread system alerts like new signup pending approval)
          if (!item.isRead) {
            onIncomingRef.current(item);
            if (browserAlertsRef.current) {
              showBrowserNotification(item.title, item.body, `nf-${item.id}`, buildNotificationUrl(item));
            }
            if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = window.setTimeout(() => {
              onRefreshRef.current();
            }, 650);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const updated = mapNotification(payload.new as NotificationRow);
          setNotifications((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const oldId = (payload.old as { id?: number })?.id;
          if (oldId) setNotifications((prev) => prev.filter((x) => x.id !== oldId));
        }
      )
      .subscribe();

    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [userId, enabled, fetchList]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);

  const markRead = useCallback(async (id: number) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await api.markNotificationRead(id);
    } catch {
      // ignore optimistic sync failure
    }
  }, []);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await api.markAllNotificationsRead(userId);
    } catch {
      // ignore
    }
  }, [userId]);

  const clearRead = useCallback(async () => {
    if (!userId) return;
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    try {
      await api.clearReadNotifications(userId);
    } catch {
      // ignore
    }
  }, [userId]);

  const removeNotification = useCallback(async (id: number) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await api.deleteNotification(id);
    } catch {
      // ignore
    }
  }, []);

  const enableBrowserAlerts = useCallback(async (): Promise<NotificationPermission | "unsupported"> => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setBrowserPermission("unsupported");
      return "unsupported";
    }
    const result = await Notification.requestPermission();
    setBrowserPermission(result);
    if (result === "granted") {
      setBrowserAlertsEnabled(true);
      try {
        localStorage.setItem(BROWSER_ALERTS_KEY, "1");
      } catch {
        // ignore
      }
      showBrowserNotification(
        "Nexford Technologies CRM",
        "Live alerts are enabled! You'll be notified whenever your team updates leads, quotes, or payments.",
        "nf-alerts-enabled",
        "/?view=dashboard"
      );
    }
    return result;
  }, []);

  const toggleBrowserAlerts = useCallback((next: boolean) => {
    setBrowserAlertsEnabled(next);
    try {
      localStorage.setItem(BROWSER_ALERTS_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }, []);

  const sendTestNotification = useCallback(() => {
    showBrowserNotification(
      "Nexford Technologies — Test Alert",
      "Notifications are working properly on this device.",
      `nf-test-${Date.now()}`,
      "/?view=settings&tab=notifications"
    );
  }, []);

  return {
    notifications,
    unreadCount,
    loading,
    browserPermission,
    browserAlertsEnabled,
    enableBrowserAlerts,
    toggleBrowserAlerts,
    sendTestNotification,
    markRead,
    markAllRead,
    clearRead,
    removeNotification,
    refresh: fetchList,
  };
}
