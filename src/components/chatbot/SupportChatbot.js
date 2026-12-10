import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Bot,
  CheckCircle2,
  ClipboardList,
  Clock,
  LifeBuoy,
  Maximize2,
  MessageSquare,
  Minus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

import chatbotService, {
  detectPortalRole,
  getPortalToken,
} from "../../services/chatbotService";

const QUERY_CATEGORIES = [
  "Attendance",
  "Assignments",
  "Examination Results",
  "Timetable",
  "Notifications",
  "Account & Login",
  "Portal Navigation",
  "General Academic",
  "Other",
];

const QUERY_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const QUERY_STATUS_FILTERS = ["All", "Pending", "In Progress", "Resolved", "Closed"];

const INTENT_TO_CATEGORY = {
  attendance: "Attendance",
  assignments: "Assignments",
  results: "Examination Results",
  timetable: "Timetable",
  notifications: "Notifications",
  account_login: "Account & Login",
  navigation: "Portal Navigation",
  general: "General Academic",
};

const ROLE_LABELS = {
  student: "Student Support",
  teacher: "Teacher Support",
  parent: "Parent Support",
};

const STATUS_STYLES = {
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  "In Progress": "bg-blue-50 text-[#2160F5] border-blue-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Closed: "bg-slate-100 text-slate-600 border-slate-200",
};

const PRIORITY_STYLES = {
  Low: "bg-slate-100 text-slate-600",
  Medium: "bg-blue-50 text-[#2160F5]",
  High: "bg-orange-50 text-orange-700",
  Urgent: "bg-rose-50 text-rose-700",
};

const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function SupportChatbot() {
  const { pathname } = useLocation();
  const role = useMemo(() => detectPortalRole(pathname), [pathname]);
  const hasToken = useMemo(() => Boolean(getPortalToken(role)), [role]);

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeTab, setActiveTab] = useState("chat"); // "chat" | "raise" | "queries"

  // Chat state
  const [initialized, setInitialized] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [welcomeText, setWelcomeText] = useState(
    "Hi! I'm your CampusConnect AI Support Assistant. How can I help you today?"
  );
  const [suggestions, setSuggestions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");

  // Raise-a-query form state
  const [queryForm, setQueryForm] = useState({
    category: "General Academic",
    subject: "",
    description: "",
    priority: "Medium",
  });
  const [submittingQuery, setSubmittingQuery] = useState(false);
  const [queryError, setQueryError] = useState("");
  const [querySuccess, setQuerySuccess] = useState("");

  // My Queries state
  const [myQueries, setMyQueries] = useState([]);
  const [loadingQueries, setLoadingQueries] = useState(false);
  const [queriesError, setQueriesError] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [expandedQueryId, setExpandedQueryId] = useState(null);
  const [closingId, setClosingId] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setInitialized(false);
    setMessages([]);
    setSuggestions([]);
    setError("");
    setIsOpen(false);
    setIsMinimized(false);
    setActiveTab("chat");
    setMyQueries([]);
    setQuerySuccess("");
    setQueryError("");
  }, [role]);

  useEffect(() => {
    if (!isOpen || isMinimized || initialized || !role || !hasToken) return;

    let cancelled = false;

    const loadInitialChat = async () => {
      try {
        setLoadingHistory(true);
        setError("");

        const [welcomeRes, historyRes] = await Promise.all([
          chatbotService.getWelcome(role),
          chatbotService.getHistory(role).catch(() => ({ messages: [] })),
        ]);

        if (cancelled) return;

        if (welcomeRes?.welcomeMessage) {
          setWelcomeText(welcomeRes.welcomeMessage);
        }
        if (Array.isArray(welcomeRes?.suggestions)) {
          setSuggestions(welcomeRes.suggestions);
        }

        const stored = Array.isArray(historyRes?.messages)
          ? historyRes.messages
          : [];
        setMessages(stored);
        setInitialized(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to connect to the support assistant."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingHistory(false);
        }
      }
    };

    loadInitialChat();

    return () => {
      cancelled = true;
    };
  }, [hasToken, initialized, isMinimized, isOpen, role]);

  const loadMyQueries = useCallback(async () => {
    if (!role || !hasToken) return;
    try {
      setLoadingQueries(true);
      setQueriesError("");
      const filterParam = statusFilter === "All" ? "" : statusFilter;
      const res = await chatbotService.getMySupportQueries(role, filterParam);
      setMyQueries(Array.isArray(res?.queries) ? res.queries : []);
    } catch (err) {
      setQueriesError(
        err.response?.data?.message || "Unable to load your submitted queries."
      );
    } finally {
      setLoadingQueries(false);
    }
  }, [hasToken, role, statusFilter]);

  useEffect(() => {
    if (isOpen && !isMinimized && activeTab === "queries") {
      loadMyQueries();
    }
  }, [activeTab, isMinimized, isOpen, loadMyQueries]);

  useEffect(() => {
    if (isOpen && !isMinimized && activeTab === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeTab, isMinimized, isOpen, messages, sending]);

  useEffect(() => {
    if (isOpen && !isMinimized && activeTab === "chat") {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [activeTab, isMinimized, isOpen]);

  if (!role || !hasToken) {
    return null;
  }

  const handleSend = async (customText) => {
    const text = String(customText ?? input).trim();
    if (!text || sending) return;

    setError("");
    if (customText === undefined) {
      setInput("");
    }

    const userMsg = {
      sender: "user",
      text,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await chatbotService.sendMessage(role, text);
      const botMsg = {
        sender: "bot",
        text: res?.reply || "Sorry, I could not generate a response.",
        intent: res?.intent || "general",
        source: res?.source || "system",
        suggestRaiseQuery: Boolean(res?.suggestRaiseQuery),
        createdAt: res?.timestamp || new Date().toISOString(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        "Unable to send message right now. Please try again.";
      setError(errMsg);
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (sending) return;
    try {
      setError("");
      await chatbotService.clearHistory(role);
      setMessages([]);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to clear chat history.");
    }
  };

  const openRaiseQueryFromBot = (intent = "general") => {
    setQueryError("");
    setQuerySuccess("");
    setQueryForm((prev) => ({
      ...prev,
      category: INTENT_TO_CATEGORY[intent] || "Other",
    }));
    setActiveTab("raise");
  };

  const handleQuerySubmit = async (e) => {
    e.preventDefault();
    setQueryError("");
    setQuerySuccess("");

    if (queryForm.subject.trim().length < 4) {
      setQueryError("Please enter a subject (at least 4 characters).");
      return;
    }

    if (queryForm.description.trim().length < 10) {
      setQueryError(
        "Please describe your issue in detail (at least 10 characters)."
      );
      return;
    }

    try {
      setSubmittingQuery(true);
      const res = await chatbotService.createSupportQuery(role, {
        category: queryForm.category,
        subject: queryForm.subject.trim(),
        description: queryForm.description.trim(),
        priority: queryForm.priority,
      });

      const created = res?.query;
      setQuerySuccess(
        res?.message ||
          `Query ${created?.queryId || ""} submitted successfully.`
      );
      setQueryForm({
        category: "General Academic",
        subject: "",
        description: "",
        priority: "Medium",
      });

      await loadMyQueries();
    } catch (err) {
      setQueryError(
        err.response?.data?.message || "Failed to submit support query."
      );
    } finally {
      setSubmittingQuery(false);
    }
  };

  const handleCloseQuery = async (id) => {
    try {
      setClosingId(id);
      await chatbotService.closeMySupportQuery(role, id);
      await loadMyQueries();
    } catch (err) {
      setQueriesError(
        err.response?.data?.message || "Unable to close support query."
      );
    } finally {
      setClosingId("");
    }
  };

  const handleOpenWindow = () => {
    setIsOpen(true);
    setIsMinimized(false);
  };

  return (
    <>
      {/* Floating Launcher Icon */}
      {!isOpen && (
        <button
          type="button"
          onClick={handleOpenWindow}
          aria-label="Open CampusConnect Support Chatbot"
          className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#2160F5] text-white shadow-lg shadow-blue-600/30 transition hover:scale-105 hover:bg-[#1a50d4] focus:outline-none focus:ring-4 focus:ring-blue-500/30 sm:bottom-6 sm:right-6 cursor-pointer"
        >
          <MessageSquare className="h-6 w-6" />
          <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
          </span>
        </button>
      )}

      {/* Minimized Compact Bar */}
      {isOpen && isMinimized && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xl sm:bottom-6 sm:right-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2160F5] text-white">
            <Bot className="h-4 w-4" />
          </div>
          <div className="pr-2">
            <p className="text-xs font-bold text-slate-900">
              CampusConnect Assistant
            </p>
            <p className="text-[11px] text-slate-500">
              {ROLE_LABELS[role] || "Support"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            aria-label="Restore chat window"
            title="Restore"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            aria-label="Close chat window"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Open Chat & Support Window */}
      {isOpen && !isMinimized && (
        <div
          role="dialog"
          aria-label="CampusConnect Support Chatbot"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[82vh] max-h-[600px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[570px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#2160F5] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-sm font-bold leading-tight">
                    CampusConnect Assistant
                  </h2>
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                </div>
                <p className="truncate text-[11px] text-blue-100">
                  {ROLE_LABELS[role] || "Portal Support"} · Online
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {activeTab === "chat" && messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  disabled={sending}
                  className="rounded-lg p-1.5 text-blue-100 transition hover:bg-white/15 hover:text-white cursor-pointer"
                  aria-label="Clear chat history"
                  title="Clear chat"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                className="rounded-lg p-1.5 text-blue-100 transition hover:bg-white/15 hover:text-white cursor-pointer"
                aria-label="Minimize chat"
                title="Minimize"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-blue-100 transition hover:bg-white/15 hover:text-white cursor-pointer"
                aria-label="Close chat"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition cursor-pointer ${
                activeTab === "chat"
                  ? "bg-white text-[#2160F5] shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => {
                setQueryError("");
                setQuerySuccess("");
                setActiveTab("raise");
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition cursor-pointer ${
                activeTab === "raise"
                  ? "bg-white text-[#2160F5] shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              Raise Query
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("queries")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition cursor-pointer ${
                activeTab === "queries"
                  ? "bg-white text-[#2160F5] shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              My Queries
            </button>
          </div>

          {/* TAB 1: CHAT */}
          {activeTab === "chat" && (
            <>
              <div className="flex-1 overflow-y-auto bg-[#F5F7FB] p-4 space-y-3.5">
                {loadingHistory ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-500">
                    Loading your support conversation...
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[#2160F5]">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div className="max-w-[85%] rounded-2xl rounded-tl-xs border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 shadow-2xs">
                        <p className="whitespace-pre-line">{welcomeText}</p>
                      </div>
                    </div>

                    {suggestions.length > 0 && (
                      <div className="pl-9">
                        <p className="mb-1.5 text-[11px] font-semibold text-slate-400">
                          Suggested questions
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {suggestions.map((question) => (
                            <button
                              key={question}
                              type="button"
                              disabled={sending}
                              onClick={() => handleSend(question)}
                              className="rounded-full border border-blue-200 bg-white px-3 py-1 text-[11px] font-medium text-[#2160F5] transition hover:border-[#2160F5] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                            >
                              {question}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {messages.map((msg, idx) => {
                      const isUser = msg.sender === "user";
                      return (
                        <div
                          key={`${msg.createdAt || idx}-${idx}`}
                          className={`flex items-start gap-2.5 ${
                            isUser ? "flex-row-reverse" : ""
                          }`}
                        >
                          <div
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              isUser
                                ? "bg-[#2160F5] text-white"
                                : "bg-blue-100 text-[#2160F5]"
                            }`}
                          >
                            {isUser ? (
                              <UserRound className="h-3.5 w-3.5" />
                            ) : (
                              <Bot className="h-4 w-4" />
                            )}
                          </div>

                          <div
                            className={`flex max-w-[82%] flex-col ${
                              isUser ? "items-end" : "items-start"
                            }`}
                          >
                            <div
                              className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                                isUser
                                  ? "rounded-tr-xs bg-[#2160F5] text-white"
                                  : "rounded-tl-xs border border-slate-200/80 bg-white text-slate-700"
                              }`}
                            >
                              <p className="whitespace-pre-line break-words">
                                {msg.text}
                              </p>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 px-1">
                              <span className="text-[10px] text-slate-400">
                                {formatTime(msg.createdAt)}
                              </span>
                              {!isUser && msg.suggestRaiseQuery ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openRaiseQueryFromBot(msg.intent)
                                  }
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 transition hover:bg-amber-100 cursor-pointer"
                                >
                                  <LifeBuoy className="h-3 w-3" />
                                  Raise a Query
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {sending && (
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[#2160F5]">
                          <Bot className="h-4 w-4" />
                        </div>
                        <div className="rounded-2xl rounded-tl-xs border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs">
                          <div className="flex items-center gap-1">
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                          </div>
                        </div>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {error && (
                <div className="border-t border-rose-200 bg-rose-50 px-3.5 py-2 text-[11px] font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div className="border-t border-slate-200 bg-white p-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about attendance, marks, portal..."
                    maxLength={500}
                    disabled={sending || loadingHistory}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#2160F5] focus:bg-white disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || sending || loadingHistory}
                    aria-label="Send message"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2160F5] text-white transition hover:bg-[#1a50d4] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Problem not resolved?</span>
                  <button
                    type="button"
                    onClick={() => openRaiseQueryFromBot("general")}
                    className="inline-flex items-center gap-1 font-semibold text-[#2160F5] hover:underline cursor-pointer"
                  >
                    <LifeBuoy className="h-3 w-3" />
                    Raise a Query
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: RAISE A QUERY */}
          {activeTab === "raise" && (
            <div className="flex-1 overflow-y-auto bg-[#F5F7FB] p-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900">
                  Raise a Support Query
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Your account details and institution are attached automatically.
                </p>

                {querySuccess && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <div>
                        <p className="font-semibold">{querySuccess}</p>
                        <button
                          type="button"
                          onClick={() => setActiveTab("queries")}
                          className="mt-1 font-semibold text-emerald-700 underline cursor-pointer"
                        >
                          View in My Queries →
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {queryError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {queryError}
                  </div>
                )}

                <form onSubmit={handleQuerySubmit} className="mt-3.5 space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Query Category *
                    </label>
                    <select
                      value={queryForm.category}
                      onChange={(e) =>
                        setQueryForm((prev) => ({
                          ...prev,
                          category: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
                    >
                      {QUERY_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Priority *
                    </label>
                    <select
                      value={queryForm.priority}
                      onChange={(e) =>
                        setQueryForm((prev) => ({
                          ...prev,
                          priority: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
                    >
                      {QUERY_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Subject *
                    </label>
                    <input
                      type="text"
                      value={queryForm.subject}
                      onChange={(e) =>
                        setQueryForm((prev) => ({
                          ...prev,
                          subject: e.target.value,
                        }))
                      }
                      maxLength={150}
                      placeholder="Brief summary of your issue"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-[#2160F5] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Description *
                    </label>
                    <textarea
                      rows={4}
                      value={queryForm.description}
                      onChange={(e) =>
                        setQueryForm((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      maxLength={2000}
                      placeholder="Describe the issue clearly (dates, subject name, error message)..."
                      required
                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-[#2160F5] focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingQuery}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1a50d4] disabled:opacity-60 cursor-pointer"
                  >
                    <LifeBuoy className="h-4 w-4" />
                    {submittingQuery ? "Submitting..." : "Submit Support Query"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 3: MY QUERIES */}
          {activeTab === "queries" && (
            <div className="flex flex-1 flex-col overflow-hidden bg-[#F5F7FB]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
                <div className="flex flex-wrap gap-1">
                  {QUERY_STATUS_FILTERS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
                        statusFilter === st
                          ? "bg-[#2160F5] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={loadMyQueries}
                  disabled={loadingQueries}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                  title="Refresh queries"
                  aria-label="Refresh queries"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      loadingQueries ? "animate-spin" : ""
                    }`}
                  />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {queriesError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {queriesError}
                  </div>
                )}

                {loadingQueries ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Loading your support queries...
                  </div>
                ) : myQueries.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-6 text-center">
                    <Clock className="mx-auto h-7 w-7 text-slate-400" />
                    <p className="mt-2 text-xs font-semibold text-slate-800">
                      No Support Queries Found
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Need help from your institution? Submit a query anytime.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("raise")}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a50d4] cursor-pointer"
                    >
                      <LifeBuoy className="h-3.5 w-3.5" />
                      Raise a Query
                    </button>
                  </div>
                ) : (
                  myQueries.map((q) => {
                    const isExpanded = expandedQueryId === q._id;
                    const teacherName = q.assignedTeacher
                      ? `${q.assignedTeacher.firstName || ""} ${
                          q.assignedTeacher.lastName || ""
                        }`.trim()
                      : "";

                    return (
                      <div
                        key={q._id}
                        className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedQueryId(isExpanded ? null : q._id)
                          }
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold tracking-wide text-slate-500">
                              {q.queryId}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                STATUS_STYLES[q.status] || STATUS_STYLES.Pending
                              }`}
                            >
                              {q.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-900">
                            {q.subject}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                            <span>{q.category}</span>
                            <span>·</span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-semibold ${
                                PRIORITY_STYLES[q.priority] ||
                                PRIORITY_STYLES.Medium
                              }`}
                            >
                              {q.priority}
                            </span>
                            <span>·</span>
                            <span>{formatDateTime(q.createdAt)}</span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5 text-xs">
                            <div>
                              <p className="text-[10px] font-semibold uppercase text-slate-400">
                                Description
                              </p>
                              <p className="mt-0.5 whitespace-pre-line text-slate-700">
                                {q.description}
                              </p>
                            </div>

                            {teacherName && (
                              <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                                <strong>Assigned Teacher:</strong> {teacherName}
                                {q.assignedTeacher?.teacherId
                                  ? ` (${q.assignedTeacher.teacherId})`
                                  : ""}
                              </div>
                            )}

                            {q.adminResponse ? (
                              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-2.5">
                                <p className="text-[10px] font-semibold uppercase text-[#2160F5]">
                                  Official Response
                                </p>
                                <p className="mt-0.5 whitespace-pre-line text-slate-700">
                                  {q.adminResponse}
                                </p>
                              </div>
                            ) : (
                              <p className="text-[11px] italic text-slate-400">
                                Awaiting response from your institution admin.
                              </p>
                            )}

                            {q.status !== "Closed" && (
                              <button
                                type="button"
                                disabled={closingId === q._id}
                                onClick={() => handleCloseQuery(q._id)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                              >
                                {closingId === q._id
                                  ? "Closing..."
                                  : "Mark as Closed"}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default SupportChatbot;