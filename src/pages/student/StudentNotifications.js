import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  GraduationCap,
  MessageSquare,
  RefreshCw,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, { getStudentToken } from "../../services/studentService";
import { DEMO_STUDENT_NOTIFICATIONS } from "../../data/demo/studentDemoData";

const PAGE_SIZE = 20;

function StudentNotifications() {
  const navigate = useNavigate();
  const { demoMode, setUnreadNotifications } = useOutletContext();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [hasMore, setHasMore] = useState(false);

  const syncUnreadCount = useCallback(
    (items) => {
      const unread = items.filter((n) => !n.isRead).length;
      setUnreadNotifications?.(unread);
    },
    [setUnreadNotifications]
  );

  const fetchNotifications = useCallback(
    async ({ reset = true, currentCount = 0 } = {}) => {
      if (demoMode) {
        setNotifications(DEMO_STUDENT_NOTIFICATIONS);
        syncUnreadCount(DEMO_STUDENT_NOTIFICATIONS);
        setHasMore(false);
        setError("");
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const token = getStudentToken();
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        if (reset) {
          setLoading(true);
        } else {
          setLoadingMore(true);
        }
        setError("");

        const skip = reset ? 0 : currentCount;
        const unreadOnly = filter === "unread";
        const data = await studentService.getNotifications({
          skip,
          limit: PAGE_SIZE,
          unreadOnly,
        });

        if (data?.success) {
          const incoming = data.notifications || [];
          setNotifications((prev) => {
            const next = reset ? incoming : [...prev, ...incoming];
            syncUnreadCount(next);
            return next;
          });
          setHasMore(Boolean(data.hasMore));
        } else {
          setError(data?.message || "Failed to load notifications.");
        }
      } catch (err) {
        setError(
          err.response?.data?.message || "Failed to load notifications."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [demoMode, filter, syncUnreadCount]
  );

  useEffect(() => {
    fetchNotifications({ reset: true, currentCount: 0 });
  }, [fetchNotifications]);

  const handleMarkRead = async (notificationId) => {
    if (!demoMode) {
      try {
        await studentService.markNotificationRead(notificationId);
      } catch (err) {
        setError(
          err.response?.data?.message || "Unable to mark notification as read."
        );
        return;
      }
    }

    setNotifications((prev) => {
      const next = prev.map((n) =>
        n._id === notificationId ? { ...n, isRead: true } : n
      );
      syncUnreadCount(next);
      return next;
    });
  };

  const handleNotificationClick = async (item) => {
    if (!item.isRead) {
      await handleMarkRead(item._id);
    }
    if (item.link) {
      navigate(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (!demoMode) {
      try {
        await studentService.markAllNotificationsRead();
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to mark all notifications as read."
        );
        return;
      }
    }

    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, isRead: true }));
      syncUnreadCount(next);
      return next;
    });
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case "study_material":
        return FolderOpen;
      case "assignment":
        return FileText;
      case "result":
      case "improvement_plan":
        return GraduationCap;
      case "attendance":
        return CalendarDays;
      case "message":
        return MessageSquare;
      case "meeting":
        return Clock;
      case "system":
        return AlertTriangle;
      default:
        return Bell;
    }
  };

  const formatTime = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "";
    const diffMs = Date.now() - date.getTime();
    const mins = Math.floor(diffMs / 60000);
    const hours = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString("en-IN");
  };

  const filteredNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (filter === "unread") return !n.isRead;
        if (filter === "read") return n.isRead;
        return true;
      }),
    [filter, notifications]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  if (loading) {
    return (
      <LoadingState
        title="Loading Notifications"
        description="Checking recent alerts and academic updates..."
      />
    );
  }

  if (error && notifications.length === 0) {
    return (
      <ErrorState
        title="Unable to Load Notifications"
        message={error}
        onRetry={() => fetchNotifications({ reset: true, currentCount: 0 })}
      />
    );
  }

  return (
    <SectionCard
      title="Notifications"
      subtitle={`${unreadCount} unread notification(s)`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark all read
            </button>
          ) : null}
          <button
            type="button"
            onClick={() =>
              fetchNotifications({ reset: true, currentCount: 0 })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      }
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-2">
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

      {filteredNotifications.length > 0 ? (
        <div className="space-y-3">
          {filteredNotifications.map((item) => {
            const Icon = getTypeIcon(item.type);
            const isClickable = Boolean(!item.isRead || item.link);

            return (
              <div
                key={item._id}
                onClick={() => isClickable && handleNotificationClick(item)}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-4 transition ${
                  item.isRead
                    ? "border-slate-200/80 bg-white"
                    : "border-blue-200 bg-blue-50/40 hover:bg-blue-50/70"
                } ${isClickable ? "cursor-pointer" : ""}`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      item.isRead
                        ? "bg-slate-100 text-slate-600"
                        : "bg-[#2160F5] text-white"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </h4>
                      <span className="text-xs text-slate-400">
                        {formatTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {item.message}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <StatusBadge label={item.type || "general"} />
                      {item.priority ? (
                        <StatusBadge label={item.priority} />
                      ) : null}
                    </div>
                  </div>
                </div>

                {!item.isRead ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkRead(item._id);
                    }}
                    title="Mark as read"
                    className="shrink-0 rounded-lg border border-blue-200 bg-white p-2 text-[#2160F5] hover:bg-blue-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            );
          })}

          {hasMore ? (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() =>
                  fetchNotifications({
                    reset: false,
                    currentCount: notifications.length,
                  })
                }
                className="rounded-xl border border-[#2160F5] bg-white px-5 py-2 text-xs font-semibold text-[#2160F5] hover:bg-blue-50 disabled:opacity-60 cursor-pointer"
              >
                {loadingMore ? "Loading..." : "Load More"}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={Bell}
          title="No Notifications"
          description={
            filter === "all"
              ? "You're all caught up!"
              : `No ${filter} notifications right now.`
          }
        />
      )}
    </SectionCard>
  );
}

export default StudentNotifications;