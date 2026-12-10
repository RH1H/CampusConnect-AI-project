import { useEffect, useRef, useState } from "react";
import {
  Bot,
  History,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";

import SourceCitations from "./SourceCitations";
import aiLearningService from "../../services/aiLearningService";

const SUGGESTED_PROMPTS = [
  "What are the main topics covered in the selected study materials?",
  "Explain the core definitions with a clear step-by-step example.",
  "List the key formulas or principles mentioned in these notes.",
];

function LearningChat({
  role = "student",
  mode = "qa", // "qa" | "explain"
  selectedDocIds = [],
  subjectId = "",
  language = "English",
  hasReadyDocs = false,
  onSelectDocument,
}) {
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConv, setLoadingConv] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);

  const loadConversations = async () => {
    try {
      const res = await aiLearningService.getConversations(role);
      setConversations(res?.conversations || []);
    } catch {
      // ignore non-critical history error
    }
  };

  useEffect(() => {
    loadConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleOpenConversation = async (convId) => {
    try {
      setLoadingConv(true);
      setError("");
      const res = await aiLearningService.getConversationById(role, convId);
      const conv = res?.conversation;
      if (conv) {
        setActiveConversationId(conv._id);
        setMessages(conv.messages || []);
        setShowHistory(false);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load conversation history."
      );
    } finally {
      setLoadingConv(false);
    }
  };

  const handleDeleteConversation = async (convId, e) => {
    e.stopPropagation();
    try {
      await aiLearningService.deleteConversation(role, convId);
      setConversations((prev) => prev.filter((c) => c._id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch {
      // ignore
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setError("");
    setShowHistory(false);
  };

  const handleSend = async (customText) => {
    const promptText = String(customText ?? input).trim();
    if (!promptText || sending) return;

    setError("");
    if (customText === undefined) setInput("");

    const userMsg = {
      role: "user",
      content: promptText,
      mode,
      language,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const payload = {
        documentIds: selectedDocIds,
        subjectId: subjectId && subjectId !== "all" ? subjectId : null,
        conversationId: activeConversationId,
        language,
      };

      const res =
        mode === "explain"
          ? await aiLearningService.explainConcept(role, {
              ...payload,
              concept: promptText,
            })
          : await aiLearningService.askQuestion(role, {
              ...payload,
              question: promptText,
            });

      if (res?.conversationId) {
        setActiveConversationId(res.conversationId);
      }

      const replyText =
        mode === "explain" ? res?.explanation : res?.answer;

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: replyText || "No response generated.",
          mode,
          language,
          citations: res?.citations || [],
          grounded: Boolean(res?.grounded),
          createdAt: new Date().toISOString(),
        },
      ]);

      loadConversations();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to get a response from AI Learning Assistant."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[620px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {mode === "explain"
                ? "Concept Explainer"
                : "Ask Your Study Materials"}
            </h3>
            <p className="text-[11px] text-slate-500">
              {selectedDocIds.length > 0
                ? `Using ${selectedDocIds.length} selected document(s)`
                : "Searching across all ready authorized documents"}{" "}
              · Language: {language}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              showHistory
                ? "border-[#2160F5] bg-blue-50 text-[#2160F5]"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History ({conversations.length})
          </button>

          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </button>
        </div>
      </div>

      {/* History Drawer or Chat Feed */}
      {showHistory ? (
        <div className="flex-1 overflow-y-auto bg-slate-50 p-4 space-y-2">
          {conversations.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No saved AI learning conversations yet.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv._id}
                onClick={() => handleOpenConversation(conv._id)}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-[#2160F5] cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {conv.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {conv.messageCount} messages · {conv.language} ·{" "}
                    {new Date(conv.lastMessageAt).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(conv._id, e)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto bg-[#F5F7FB] p-4 space-y-4">
          {loadingConv ? (
            <div className="py-12 text-center text-xs text-slate-500">
              <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2160F5]" />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-4">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-[#2160F5]">
                <Bot className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                {mode === "explain"
                  ? "Ask me to break down any difficult concept"
                  : "Grounded Answers from Your Study Materials"}
              </h4>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                {hasReadyDocs
                  ? "Every answer is generated strictly from your uploaded or course study materials with page citations."
                  : "Upload a PDF/DOCX/TXT or import a course material on the left to start asking questions."}
              </p>

              {hasReadyDocs ? (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {SUGGESTED_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => handleSend(q)}
                      className="rounded-full border border-blue-200 bg-white px-3.5 py-1.5 text-xs font-medium text-[#2160F5] hover:bg-blue-50 cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={`${msg._id || idx}-${idx}`}
                  className={`flex items-start gap-2.5 ${
                    isUser ? "flex-row-reverse" : ""
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      isUser
                        ? "bg-[#2160F5] text-white"
                        : "bg-blue-100 text-[#2160F5]"
                    }`}
                  >
                    {isUser ? (
                      <UserRound className="h-4 w-4" />
                    ) : (
                      <Bot className="h-4 w-4" />
                    )}
                  </div>

                  <div
                    className={`max-w-[85%] ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs ${
                        isUser
                          ? "rounded-tr-xs bg-[#2160F5] text-white"
                          : "rounded-tl-xs border border-slate-200/80 bg-white text-slate-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    </div>

                    {!isUser && msg.citations?.length > 0 ? (
                      <SourceCitations
                        citations={msg.citations}
                        onSelectDocument={onSelectDocument}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })
          )}

          {sending ? (
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-[#2160F5]">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-2xl rounded-tl-xs border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                Searching vector index and generating grounded explanation...
              </div>
            </div>
          ) : null}

          <div ref={messagesEndRef} />
        </div>
      )}

      {error ? (
        <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      ) : null}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending || !hasReadyDocs}
          maxLength={2000}
          placeholder={
            !hasReadyDocs
              ? "Index at least one Ready document to ask questions..."
              : mode === "explain"
              ? "Enter a concept to explain (e.g., Dijkstra's Algorithm, Deadlock)..."
              : "Ask any question about your selected study materials..."
          }
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending || !hasReadyDocs}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          {mode === "explain" ? "Explain" : "Ask"}
        </button>
      </form>
    </div>
  );
}

export default LearningChat;