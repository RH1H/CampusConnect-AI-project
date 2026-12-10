import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Bell, CheckCircle2, RefreshCw } from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import parentService from "../../services/parentService";
import { DEMO_PARENT_NOTIFICATIONS } from "../../data/demo/parentDemoData";

function ParentNotifications() {
  const { demoMode, setUnreadNotifications } = useOutletContext();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  const syncUnread = useCallback(
    (items) => {
      setUnreadNotifications?.(items.filter((n) => !n.isRead).length);
    },
    [setUnreadNotifications]
  );

  const loadNotifications = useCallback(async () => {
    const res = await parentService.getNotifications({ skip: 0, limit: 30 });
    return res?.notifications || [];
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const list = await loadNotifications();
        if (!cancelled) {
          setNotifications(list);
          syncUnread(list);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load notifications."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [demoMode, loadNotifications, syncUnread]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const list = await loadNotifications();
      setNotifications(list);
      syncUnread(list);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh notifications."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeList = demoMode ? DEMO_PARENT_NOTIFICATIONS : notifications;

  const filteredList = useMemo(
    () =>
      activeList.filter((n) => {
        if (filter === "unread") return !n.isRead;
        if (filter === "read") return n.isRead;
        return true;
      }),
    [activeList, filter]
  );

  const unreadCount = activeList.filter((n) => !n.isRead).length;

  const handleMarkRead = async (id) => {
    if (demoMode) return;
    try {
      await parentService.markNotificationRead(id);
      setNotifications((prev) => {
        const next = prev.map((n) =>
          n._id === id ? { ...n, isRead: true } : n
        );
        syncUnread(next);
        return next;
      });
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    if (demoMode) return;
    try {
      await parentService.markAllNotificationsRead();
      setNotifications((prev) => {
        const next = prev.map((n) => ({ ...n, isRead: true }));
        syncUnread(next);
        return next;
      });
    } catch {
      // ignore
    }
  };

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Notifications"
        description="Checking recent updates for your child..."
      />
    );
  }

  if (error && activeList.length === 0 && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Notifications"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <SectionCard
      title="Notifications"
      subtitle={`${unreadCount} unread notification(s)`}
      action={
        <div className="flex flex-wrap gap-2">
          {unreadCount > 0 && !demoMode ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark all read
            </button>
          ) : null}
          {!demoMode ? (
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          ) : null}
        </div>
      }
    >
      <div className="mb-5 flex gap-2">
        {["all", "unread", "read"].map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
              filter === f
                ? "bg-[#2160F5] text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {filteredList.length > 0 ? (
        <div className="space-y-3">
          {filteredList.map((item) => (
            <div
              key={item._id}
              onClick={() => !item.isRead && handleMarkRead(item._id)}
              className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                item.isRead
                  ? "border-slate-200/80 bg-white"
                  : "cursor-pointer border-blue-200 bg-blue-50/40"
              }`}
            >
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-slate-900">
                  {item.title}
                </h4>
                <p className="text-xs text-slate-600">{item.message}</p>
                <div className="flex gap-2 pt-1">
                  <StatusBadge label={item.type || "general"} />
                  {item.priority ? <StatusBadge label={item.priority} /> : null}
                </div>
              </div>
              {!item.isRead && !demoMode ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMarkRead(item._id);
                  }}
                  className="rounded-lg border border-blue-200 bg-white p-2 text-[#2160F5] hover:bg-blue-50 cursor-pointer"
                  title="Mark as read"
                >
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Bell}
          title="No Notifications"
          description="You're all caught up!"
        />
      )}
    </SectionCard>
  );
}

export default ParentNotifications;