"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminTopBar } from "@/components/admin/AdminTopBar";
import { formatDateTimeMountain } from "@/lib/utilities/datetime";

interface NotificationRow {
  id: string;
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export default function AdminNotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/admin/notifications");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Unable to load notifications.");
      setLoading(false);
      return;
    }
    setItems(json.notifications ?? []);
    setUnreadCount(Number(json.unreadCount ?? 0));
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markRead(id?: string) {
    await fetch("/api/admin/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { notification_id: id } : { mark_all: true }),
    });
    await loadNotifications();
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5]">
      <AdminTopBar title="Notifications" />

      <main className="mx-auto max-w-4xl p-4 sm:p-6 space-y-6">
        <div className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              Operational Notifications
            </h1>
            <p className="text-xs text-stone-500">
              {unreadCount} unread notification{unreadCount === 1 ? "" : "s"}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markRead()}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-[#8B0000] hover:bg-amber-100"
            >
              Mark All Read
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm">
          {loading ? (
            <p className="text-sm text-stone-500">Loading notifications...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-stone-500">
              No notifications yet. Events such as new donor requests and
              receipt cancellation requests will appear here.
            </p>
          ) : (
            <div className="divide-y divide-stone-100">
              {items.map((n) => (
                <div
                  key={n.id}
                  className={`py-4 flex flex-wrap items-start justify-between gap-3 ${
                    n.is_read ? "opacity-75" : ""
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!n.is_read && (
                        <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                      )}
                      <p className="font-semibold text-sm text-stone-900">
                        {n.title}
                      </p>
                    </div>
                    <p className="text-sm text-stone-600">{n.message}</p>
                    <p className="text-xs text-stone-400">
                      {formatDateTimeMountain(n.created_at)} MT
                    </p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="rounded border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
