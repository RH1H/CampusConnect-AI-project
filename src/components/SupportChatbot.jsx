import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Bot,
  LifeBuoy,
  Maximize2,
  MessageSquare,
  Minus,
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

const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const ROLE_LABELS = {
  student: "Student Support",
  teacher: "Teacher Support",
  parent: "Parent Support",
};

function SupportChatbot() {
  const { pathname } = useLocation();
  const role = useMemo(() => detectPortalRole(pathname), [pathname]);
  const hasToken = useMemo(() => Boolean(getPortalToken(role)), [role]);

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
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

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Reset state if user switches portal roles
  useEffect(() => {
    setInitialized(false);
    setMessages([]);
    setSuggestions([]);
    setError("");
    setIsOpen(false);
    setIsMinimized(false);
  }, [role]);

  // Load welcome message and chat history when opened for the first time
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

  // Auto-scroll to newest message
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isMinimized, isOpen, messages, sending]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isMinimized, isOpen]);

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

  const handleOpenWindow = () => {
    setIsOpen(true);
    setIsMinimized(false);
  };

  return (
    <>
      {/* Floating Launcher Icon (when closed) */}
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

      {/* Open Chat Window */}
      {isOpen && !isMinimized && (
        <div
          role="dialog"
          aria-label="CampusConnect Support Chatbot"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[78vh] max-h-[560px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[390px] sm:h-[540px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#2160F5] px-4 py-3.5 text-white">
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
              {messages.length > 0 && (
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

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto bg-[#F5F7FB] p-4 space-y-3.5">
            {loadingHistory ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Loading your support conversation...
              </div>
            ) : (
              <>
                {/* Welcome Card */}
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[#2160F5]">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="max-w-[85%] rounded-2xl rounded-tl-xs border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 shadow-2xs">
                    <p className="whitespace-pre-line">{welcomeText}</p>
                  </div>
                </div>

                {/* Suggested Quick Questions */}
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

                {/* Conversation Thread */}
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

                        <div className="mt-1 flex items-center gap-2 px-1">
                          <span className="text-[10px] text-slate-400">
                            {formatTime(msg.createdAt)}
                          </span>
                          {!isUser && msg.suggestRaiseQuery ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                              <LifeBuoy className="h-3 w-3" />
                              Query option coming in Phase 4
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Typing Indicator */}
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

          {/* Error Banner */}
          {error && (
            <div className="border-t border-rose-200 bg-rose-50 px-3.5 py-2 text-[11px] font-medium text-rose-700">
              {error}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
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
        </div>
      )}
    </>
  );
}

export default SupportChatbot;