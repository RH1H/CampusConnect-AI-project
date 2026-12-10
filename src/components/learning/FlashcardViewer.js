import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";

import aiLearningService from "../../services/aiLearningService";

function FlashcardViewer({
  role = "student",
  selectedDocIds = [],
  subjectId = "",
  language = "English",
  hasReadyDocs = false,
}) {
  const [sets, setSets] = useState([]);
  const [activeSet, setActiveSet] = useState(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [cardCount, setCardCount] = useState(8);
  const [title, setTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const loadSets = async () => {
    try {
      const res = await aiLearningService.getFlashcardSets(role);
      const list = res?.flashcardSets || [];
      setSets(list);
      if (!activeSet && list.length > 0) {
        setActiveSet(list[0]);
      }
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    loadSets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError("");
    try {
      setGenerating(true);
      const res = await aiLearningService.generateFlashcards(role, {
        documentIds: selectedDocIds,
        subjectId: subjectId && subjectId !== "all" ? subjectId : null,
        cardCount: Number(cardCount),
        title: title.trim(),
        language,
      });
      if (res?.flashcardSet) {
        setActiveSet(res.flashcardSet);
        setCardIndex(0);
        setFlipped(false);
        setTitle("");
        await loadSets();
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to generate flashcards."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleLearned = async (card) => {
    if (!activeSet) return;
    try {
      const res = await aiLearningService.toggleFlashcardLearned(
        role,
        activeSet._id,
        card.cardIndex,
        !card.learned
      );
      if (res?.flashcardSet) {
        setActiveSet(res.flashcardSet);
        setSets((prev) =>
          prev.map((s) =>
            s._id === res.flashcardSet._id ? res.flashcardSet : s
          )
        );
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteSet = async (id) => {
    try {
      await aiLearningService.deleteFlashcardSet(role, id);
      const remaining = sets.filter((s) => s._id !== id);
      setSets(remaining);
      if (activeSet?._id === id) {
        setActiveSet(remaining[0] || null);
        setCardIndex(0);
        setFlipped(false);
      }
    } catch {
      // ignore
    }
  };

  const cards = activeSet?.cards || [];
  const currentCard = cards[cardIndex] || null;

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Layers className="h-4 w-4 text-[#2160F5]" />
              Flashcard Revision Studio
            </h3>
            <p className="text-xs text-slate-500">
              Generate interactive revision flashcards with page references and
              progress tracking
            </p>
          </div>
          <button
            type="submit"
            disabled={generating || !hasReadyDocs}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {generating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {generating ? "Creating..." : "Generate Flashcards"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Flashcard set title (optional)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#2160F5]"
          />
          <select
            value={cardCount}
            onChange={(e) => setCardCount(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#2160F5]"
          >
            {[5, 8, 10, 15, 20].map((c) => (
              <option key={c} value={c}>
                {c} Flashcards
              </option>
            ))}
          </select>
        </div>
      </form>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Saved Flashcard Sets */}
      {sets.length > 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="mb-2.5 text-xs font-bold text-slate-700">
            Saved Flashcard Sets ({sets.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {sets.map((s) => (
              <div
                key={s._id}
                onClick={() => {
                  setActiveSet(s);
                  setCardIndex(0);
                  setFlipped(false);
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                  activeSet?._id === s._id
                    ? "border-[#2160F5] bg-blue-50 text-[#2160F5]"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div>
                  <p className="font-semibold">{s.title}</p>
                  <p className="text-[10px] text-slate-500">
                    {s.learnedCount || 0}/{s.totalCards} learned
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteSet(s._id);
                  }}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Interactive Flashcard Deck */}
      {activeSet && currentCard ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-800">
              Card {cardIndex + 1} of {cards.length}
            </span>
            <span>
              Learned: {activeSet.learnedCount || 0} / {activeSet.totalCards}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flex min-h-[210px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-gradient-to-br from-blue-50/60 to-white p-6 text-center transition hover:border-[#2160F5] cursor-pointer"
          >
            <span className="mb-2 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#2160F5] shadow-2xs">
              {flipped ? "Answer" : "Question (Click to Flip)"}
            </span>
            <p className="max-w-xl text-sm font-semibold leading-relaxed text-slate-900">
              {flipped ? currentCard.back : currentCard.front}
            </p>
            {!flipped && currentCard.hint ? (
              <p className="mt-3 text-xs text-slate-500">
                Hint: {currentCard.hint}
              </p>
            ) : null}
            {currentCard.sourceRef?.title ? (
              <p className="mt-4 text-[11px] text-slate-400">
                Source: {currentCard.sourceRef.title} · Page{" "}
                {currentCard.sourceRef.pageNumber || 1}
              </p>
            ) : null}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cardIndex === 0}
                onClick={() => {
                  setCardIndex((i) => Math.max(0, i - 1));
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <button
                type="button"
                disabled={cardIndex >= cards.length - 1}
                onClick={() => {
                  setCardIndex((i) => Math.min(cards.length - 1, i + 1));
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() => handleToggleLearned(currentCard)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  currentCard.learned
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {currentCard.learned ? "Learned" : "Mark as Learned"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default FlashcardViewer;