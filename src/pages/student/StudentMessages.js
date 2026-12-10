import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  CheckCircle2,
  Languages,
  MailOpen,
  MessageSquare,
  RefreshCw,
  Search,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, { extractArray } from "../../services/studentService";
import { DEMO_STUDENT_MESSAGES } from "../../data/demo/studentDemoData";

function StudentMessages() {
  const { demoMode } = useOutletContext();

  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [translating, setTranslating] = useState(false);
  const [translatedText, setTranslatedText] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("Hindi");

  const fetchMessages = useCallback(async () => {
    if (demoMode) {
      setMessages(DEMO_STUDENT_MESSAGES);
      setSelectedId((prev) => prev || DEMO_STUDENT_MESSAGES[0]?._id || null);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await studentService.getMessages();
      const list = extractArray(data, "messages");
      setMessages(list);
      setSelectedId((prev) => prev || list[0]?._id || null);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load messages from your teachers."
      );
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const handleSelectMessage = async (msg) => {
    setSelectedId(msg._id);
    setTranslatedText("");

    if (!msg.isRead) {
      if (!demoMode) {
        try {
          await studentService.markMessageRead(msg._id);
        } catch {
          return;
        }
      }
      setMessages((prev) =>
        prev.map((m) => (m._id === msg._id ? { ...m, isRead: true } : m))
      );
    }
  };

  const handleTranslate = async () => {
    if (!selectedMessage) return;

    if (demoMode) {
      setTranslatedText(
        `[Demo Translation · ${targetLanguage}] ${selectedMessage.content}`
      );
      return;
    }

    try {
      setTranslating(true);
      const data = await studentService.translateMessage(
        selectedMessage._id,
        targetLanguage
      );
      setTranslatedText(
        data?.translatedContent ||
          data?.translatedText ||
          data?.translation ||
          "Translation unavailable for this message."
      );
    } catch (err) {
      setTranslatedText(
        err.response?.data?.message || "Unable to translate message."
      );
    } finally {
      setTranslating(false);
    }
  };

  const filteredMessages = useMemo(
    () =>
      messages.filter((msg) => {
        const matchesFilter =
          filter === "all" ||
          (filter === "unread" && !msg.isRead) ||
          (filter === "read" && msg.isRead);

        const senderName = msg.sender?.firstName
          ? `${msg.sender.firstName} ${msg.sender.lastName || ""}`
          : msg.senderName || "";

        const matchesSearch = `${msg.subject || msg.title || ""} ${
          msg.content || msg.message || ""
        } ${senderName}`
          .toLowerCase()
          .includes(search.toLowerCase());

        return matchesFilter && matchesSearch;
      }),
    [filter, messages, search]
  );

  const selectedMessage = useMemo(
    () =>
      filteredMessages.find((m) => m._id === selectedId) ||
      filteredMessages[0] ||
      null,
    [filteredMessages, selectedId]
  );

  if (loading) {
    return (
      <LoadingState
        title="Loading Messages"
        description="Fetching messages and faculty notes..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load Messages"
        message={error}
        onRetry={fetchMessages}
      />
    );
  }

  return (
    <SectionCard
      title="Teacher Messages"
      subtitle="Announcements and direct messages sent by your teachers"
      action={
        <button
          type="button"
          onClick={fetchMessages}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      }
    >
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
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

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search messages or teachers..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
          />
        </div>
      </div>

      {filteredMessages.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Message List */}
          <div className="space-y-2.5 lg:col-span-5">
            {filteredMessages.map((msg) => {
              const senderName = msg.sender?.firstName
                ? `${msg.sender.firstName} ${msg.sender.lastName || ""}`.trim()
                : msg.senderName || "Teacher";
              const isSelected = selectedMessage?._id === msg._id;

              return (
                <button
                  key={msg._id}
                  type="button"
                  onClick={() => handleSelectMessage(msg)}
                  className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                    isSelected
                      ? "border-[#2160F5] bg-blue-50/50"
                      : "border-slate-200/80 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#2160F5]">
                      {senderName}
                    </span>
                    <StatusBadge label={msg.isRead ? "Read" : "Unread"} />
                  </div>
                  <p className="mt-1.5 truncate text-sm font-semibold text-slate-900">
                    {msg.subject || msg.title || "Teacher Message"}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                    {msg.content || msg.message || msg.body}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Reader Panel */}
          <div className="lg:col-span-7">
            {selectedMessage ? (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedMessage.subject ||
                        selectedMessage.title ||
                        "Teacher Message"}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      From:{" "}
                      <strong className="text-slate-700">
                        {selectedMessage.sender?.firstName
                          ? `${selectedMessage.sender.firstName} ${
                              selectedMessage.sender.lastName || ""
                            }`.trim()
                          : selectedMessage.senderName || "Teacher"}
                      </strong>
                      {selectedMessage.createdAt
                        ? ` · ${new Date(
                            selectedMessage.createdAt
                          ).toLocaleString("en-IN")}`
                        : ""}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Read
                  </span>
                </div>

                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {selectedMessage.content ||
                    selectedMessage.message ||
                    selectedMessage.body}
                </p>

                {/* Translate Bar */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-4">
                  <select
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <option value="Hindi">Hindi</option>
                    <option value="Kannada">Kannada</option>
                    <option value="Tamil">Tamil</option>
                    <option value="Telugu">Telugu</option>
                    <option value="Spanish">Spanish</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleTranslate}
                    disabled={translating}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-[#2160F5] hover:bg-blue-100 disabled:opacity-60 cursor-pointer"
                  >
                    <Languages className="h-3.5 w-3.5" />
                    {translating ? "Translating..." : "Translate Message"}
                  </button>
                </div>

                {translatedText ? (
                  <div className="rounded-xl border border-blue-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700">
                    {translatedText}
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyState
                icon={MailOpen}
                title="Select a Message"
                description="Choose a message from the left to read its full content."
              />
            )}
          </div>
        </div>
      ) : (
        <EmptyState
          icon={MessageSquare}
          title="No Messages Yet"
          description="Messages sent to you by teachers will appear here."
        />
      )}
    </SectionCard>
  );
}

export default StudentMessages;