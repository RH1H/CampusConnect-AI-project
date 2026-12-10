import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Languages,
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
import parentService, { extractArray } from "../../services/parentService";
import {
  DEMO_PARENT_MESSAGES,
  DEMO_PARENT_TEACHERS,
} from "../../data/demo/parentDemoData";

function ParentMessages() {
  const { demoMode, student } = useOutletContext();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const [showCompose, setShowCompose] = useState(false);
  const [sending, setSending] = useState(false);
  const [composeData, setComposeData] = useState({
    receiver: "",
    subject: "",
    content: "",
  });

  const [translatedMap, setTranslatedMap] = useState({});
  const [targetLanguage, setTargetLanguage] = useState("Hindi");

  const loadMessages = useCallback(async () => {
    const res = await parentService.getMessages();
    return res?.received || extractArray(res, "messages");
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const list = await loadMessages();
        if (!cancelled) {
          setMessages(list);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load parent messages."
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
  }, [demoMode, loadMessages]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const list = await loadMessages();
      setMessages(list);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh messages."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeMessages = demoMode ? DEMO_PARENT_MESSAGES : messages;

  const filteredMessages = useMemo(
    () =>
      activeMessages.filter((msg) =>
        `${msg.senderName || msg.sender?.firstName || ""} ${
          msg.subject || ""
        } ${msg.content || ""}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [activeMessages, search]
  );

  const unreadCount = activeMessages.filter((m) => !m.isRead).length;

  const handleMarkRead = async (msg) => {
    if (msg.isRead || demoMode) return;
    try {
      await parentService.markMessageRead(msg._id);
      setMessages((prev) =>
        prev.map((m) => (m._id === msg._id ? { ...m, isRead: true } : m))
      );
    } catch {
      // ignore silent read errors
    }
  };

  const handleTranslate = async (msg) => {
    if (demoMode) {
      setTranslatedMap((prev) => ({
        ...prev,
        [msg._id]: `[Demo Translation · ${targetLanguage}] ${msg.content}`,
      }));
      return;
    }

    try {
      const res = await parentService.translateMessage(
        msg._id,
        targetLanguage
      );
      setTranslatedMap((prev) => ({
        ...prev,
        [msg._id]:
          res?.translatedContent ||
          res?.translatedText ||
          "Translation unavailable.",
      }));
    } catch (err) {
      setTranslatedMap((prev) => ({
        ...prev,
        [msg._id]:
          err.response?.data?.message || "Unable to translate message.",
      }));
    }
  };

  const handleCompose = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (
      !composeData.receiver.trim() ||
      !composeData.subject.trim() ||
      !composeData.content.trim()
    ) {
      setError("Teacher recipient, subject, and message content are required.");
      return;
    }

    if (demoMode) {
      setShowCompose(false);
      setComposeData({ receiver: "", subject: "", content: "" });
      setSuccess(
        "Demo Preview: Message composed (live sending disabled in preview)."
      );
      return;
    }

    try {
      setSending(true);
      await parentService.sendMessageToTeacher({
        receiver: composeData.receiver.trim(),
        studentId: student?._id || student?.id || student?.studentId,
        subject: composeData.subject.trim(),
        content: composeData.content.trim(),
      });
      setShowCompose(false);
      setComposeData({ receiver: "", subject: "", content: "" });
      setSuccess("Message sent to teacher successfully!");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Messages"
        description="Fetching messages from your child's teachers..."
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
          subtext="Faculty conversations"
          accent="blue"
        />
        <StatCard
          icon={Mail}
          label="Unread"
          value={unreadCount}
          subtext="New updates"
          accent={unreadCount > 0 ? "amber" : "emerald"}
        />
        <StatCard
          icon={Languages}
          label="Translation Language"
          value={targetLanguage}
          subtext="Translate teacher updates"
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
          title="Message a Teacher"
          subtitle="Send a message regarding your child's progress"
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
                  {demoMode ? "Select Teacher *" : "Teacher ID / ObjectId *"}
                </label>
                {demoMode ? (
                  <select
                    value={composeData.receiver}
                    onChange={(e) =>
                      setComposeData((p) => ({
                        ...p,
                        receiver: e.target.value,
                      }))
                    }
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                  >
                    <option value="">Select teacher</option>
                    {DEMO_PARENT_TEACHERS.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.firstName} {t.lastName} ({t.subjectName})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={composeData.receiver}
                    onChange={(e) =>
                      setComposeData((p) => ({
                        ...p,
                        receiver: e.target.value,
                      }))
                    }
                    placeholder="Enter teacher ID"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                  />
                )}
              </div>

              <div>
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
                  placeholder="Write your message..."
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
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending..." : "Send Message"}
              </button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Messages"
        subtitle="Communicate with your child's teachers"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="Hindi">Hindi</option>
              <option value="Kannada">Kannada</option>
              <option value="Tamil">Tamil</option>
              <option value="Telugu">Telugu</option>
            </select>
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
                setShowCompose((p) => !p);
                setError("");
                setSuccess("");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" />
              New Message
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
            placeholder="Search messages..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
          />
        </div>

        {filteredMessages.length > 0 ? (
          <div className="space-y-3">
            {filteredMessages.map((msg) => {
              const senderName =
                msg.senderName ||
                `${msg.sender?.firstName || ""} ${
                  msg.sender?.lastName || ""
                }`.trim() ||
                "Teacher";
              return (
                <div
                  key={msg._id}
                  onClick={() => handleMarkRead(msg)}
                  className={`rounded-2xl border p-5 transition ${
                    msg.isRead
                      ? "border-slate-200/80 bg-white"
                      : "cursor-pointer border-blue-200 bg-blue-50/40"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-[#2160F5]">
                        <User className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {senderName}
                        </p>
                        <p className="text-xs text-slate-500">{msg.subject}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={msg.isRead ? "Read" : "Unread"} />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTranslate(msg);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
                      >
                        <Languages className="h-3 w-3" />
                        Translate
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {msg.content}
                  </p>
                  {translatedMap[msg._id] ? (
                    <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs text-slate-700">
                      {translatedMap[msg._id]}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={MessageSquare}
            title="No Messages Yet"
            description="Messages from teachers will appear here."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default ParentMessages;