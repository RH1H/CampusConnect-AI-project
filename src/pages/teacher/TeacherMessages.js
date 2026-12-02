import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  User,
  X,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import teacherService, { extractArray } from "../../services/teacherService";
import {
  DEMO_TEACHER_MESSAGES,
  DEMO_TEACHER_STUDENTS,
} from "../../data/demo/teacherDemoData";

function TeacherMessages() {
  const { demoMode } = useOutletContext();

  const [messages, setMessages] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const [showCompose, setShowCompose] = useState(false);
  const [saving, setSaving] = useState(false);
  const [composeData, setComposeData] = useState({
    recipientType: "student",
    studentId: "",
    subject: "",
    content: "",
  });

  const loadData = useCallback(async () => {
    const [msgRes, studentsRes] = await Promise.allSettled([
      teacherService.getMessages(),
      teacherService.getStudents(),
    ]);

    if (msgRes.status === "rejected") {
      throw msgRes.reason;
    }

    return {
      messages:
        msgRes.value?.received ||
        extractArray(msgRes.value, "messages") ||
        [],
      students:
        studentsRes.status === "fulfilled" && studentsRes.value?.success
          ? extractArray(studentsRes.value, "students")
          : [],
    };
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const result = await loadData();
        if (!cancelled) {
          setMessages(result.messages);
          setStudents(result.students);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load teacher messages."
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
  }, [demoMode, loadData]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadData();
      setMessages(result.messages);
      setStudents(result.students);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh messages."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeMessages = demoMode ? DEMO_TEACHER_MESSAGES : messages;
  const activeStudents = demoMode ? DEMO_TEACHER_STUDENTS : students;

  const filteredMessages = useMemo(
    () =>
      activeMessages.filter((msg) => {
        const senderName =
          msg.sender?.name ||
          `${msg.sender?.firstName || ""} ${msg.sender?.lastName || ""}`.trim();
        return `${senderName} ${msg.subject || ""} ${msg.content || ""}`
          .toLowerCase()
          .includes(search.toLowerCase());
      }),
    [activeMessages, search]
  );

  const unreadCount = activeMessages.filter((m) => !m.isRead).length;

  const handleMarkRead = async (msg) => {
    if (msg.isRead || demoMode) return;
    try {
      await teacherService.markMessageRead(msg._id);
      setMessages((prev) =>
        prev.map((m) => (m._id === msg._id ? { ...m, isRead: true } : m))
      );
    } catch {
      // ignore silent read errors
    }
  };

  const handleCompose = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (
      !composeData.studentId ||
      !composeData.subject.trim() ||
      !composeData.content.trim()
    ) {
      setError("Recipient, subject, and message content are required.");
      return;
    }

    if (demoMode) {
      setShowCompose(false);
      setComposeData({
        recipientType: "student",
        studentId: "",
        subject: "",
        content: "",
      });
      setSuccess("Demo Preview: Message composed (live sending disabled in preview).");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        receiver: composeData.studentId,
        studentId: composeData.studentId,
        subject: composeData.subject.trim(),
        content: composeData.content.trim(),
      };

      if (composeData.recipientType === "parent") {
        await teacherService.sendMessageToParent(payload);
      } else {
        await teacherService.sendMessageToStudent(payload);
      }

      setShowCompose(false);
      setComposeData({
        recipientType: "student",
        studentId: "",
        subject: "",
        content: "",
      });
      setSuccess("Message sent successfully!");
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to send message."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Messages"
        description="Fetching student and parent conversations..."
      />
    );
  }

  if (error && activeMessages.length === 0 && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Messages"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={MessageSquare}
          label="Total Messages"
          value={activeMessages.length}
          subtext="Inbox messages"
          accent="blue"
        />
        <StatCard
          icon={Mail}
          label="Unread"
          value={unreadCount}
          subtext="Awaiting review"
          accent={unreadCount > 0 ? "amber" : "emerald"}
        />
        <StatCard
          icon={User}
          label="Available Recipients"
          value={activeStudents.length}
          subtext="Assigned students"
          accent="indigo"
        />
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {showCompose ? (
        <SectionCard
          title="Compose Message"
          subtitle="Send a message directly to a student or their linked parent"
          action={
            <button
              type="button"
              onClick={() => setShowCompose(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          }
        >
          <form onSubmit={handleCompose} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Recipient Type *
                </label>
                <select
                  value={composeData.recipientType}
                  onChange={(e) =>
                    setComposeData((p) => ({
                      ...p,
                      recipientType: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                >
                  <option value="student">Student</option>
                  <option value="parent">Parent of Student</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Select Student *
                </label>
                <select
                  value={composeData.studentId}
                  onChange={(e) =>
                    setComposeData((p) => ({ ...p, studentId: e.target.value }))
                  }
                  required
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                >
                  <option value="">Select student</option>
                  {activeStudents.map((st) => (
                    <option key={st._id || st.id} value={st._id || st.id}>
                      {st.firstName} {st.lastName} ({st.studentId})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Subject *
                </label>
                <input
                  type="text"
                  value={composeData.subject}
                  onChange={(e) =>
                    setComposeData((p) => ({ ...p, subject: e.target.value }))
                  }
                  placeholder="Message subject"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Message *
                </label>
                <textarea
                  rows={4}
                  value={composeData.content}
                  onChange={(e) =>
                    setComposeData((p) => ({ ...p, content: e.target.value }))
                  }
                  placeholder="Type your message..."
                  required
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-[#2160F5]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {saving ? "Sending..." : "Send Message"}
              </button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Messages"
        subtitle="Communicate with students and parents"
        action={
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => {
                setShowCompose((prev) => !prev);
                setError("");
                setSuccess("");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" />
              Compose
            </button>
          </div>
        }
      >
        <div className="mb-5 relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sender, subject, message..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
          />
        </div>

        {filteredMessages.length > 0 ? (
          <div className="space-y-3">
            {filteredMessages.map((msg) => {
              const senderName =
                msg.sender?.name ||
                `${msg.sender?.firstName || ""} ${
                  msg.sender?.lastName || ""
                }`.trim() ||
                "Unknown";

              return (
                <div
                  key={msg._id}
                  onClick={() => handleMarkRead(msg)}
                  className={`rounded-2xl border p-5 transition ${
                    msg.isRead
                      ? "border-slate-200/80 bg-white"
                      : "cursor-pointer border-blue-200 bg-blue-50/40 hover:bg-blue-50/70"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#2160F5]">
                        <User className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {senderName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {msg.subject || "Message"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {msg.sender?.role ? (
                        <StatusBadge label={msg.sender.role} variant="primary" />
                      ) : null}
                      <StatusBadge label={msg.isRead ? "Read" : "Unread"} />
                      <span className="text-xs text-slate-400">
                        {msg.createdAt
                          ? new Date(msg.createdAt).toLocaleDateString("en-IN")
                          : ""}
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {msg.content}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={MessageSquare}
            title="No Messages Yet"
            description="Messages from students and parents will appear here."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default TeacherMessages;