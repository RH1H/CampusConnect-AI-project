import { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  FileText,
  Layers,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import SourceCitations from "./SourceCitations";
import aiLearningService from "../../services/aiLearningService";

const SUMMARY_MODES = [
  { id: "short", label: "Short Summary" },
  { id: "detailed", label: "Detailed Summary" },
  { id: "chapter_wise", label: "Chapter-wise" },
  { id: "important_concepts", label: "Important Concepts" },
  { id: "revision_notes", label: "Revision Notes" },
];

const EXAM_PREP_MODES = [
  { id: "important_questions", label: "Important Practice Questions" },
  { id: "revision_notes", label: "Topic-wise Revision Notes" },
  { id: "study_checklist", label: "Study Checklist" },
  { id: "practice_exam", label: "Practice Examination Paper" },
];

function DocumentSummary({
  role = "student",
  variant = "summary", // "summary" | "exam_prep"
  selectedDocIds = [],
  subjectId = "",
  language = "English",
  hasReadyDocs = false,
  onSelectDocument,
}) {
  const [subType, setSubType] = useState(
    variant === "exam_prep" ? "important_questions" : "detailed"
  );
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const modes = variant === "exam_prep" ? EXAM_PREP_MODES : SUMMARY_MODES;

  const handleGenerate = async () => {
    setError("");
    setLoading(true);
    try {
      const payload = {
        documentIds: selectedDocIds,
        subjectId: subjectId && subjectId !== "all" ? subjectId : null,
        language,
      };

      const res =
        variant === "exam_prep"
          ? await aiLearningService.generateExamPrep(role, {
              ...payload,
              prepType: subType,
            })
          : await aiLearningService.summarizeDocuments(role, {
              ...payload,
              summaryType: subType,
            });

      setResult(res);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Failed to generate ${
            variant === "exam_prep" ? "exam preparation" : "summary"
          }.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            {variant === "exam_prep" ? (
              <BookOpen className="h-4 w-4 text-[#2160F5]" />
            ) : (
              <Layers className="h-4 w-4 text-[#2160F5]" />
            )}
            {variant === "exam_prep"
              ? "Exam Preparation Studio"
              : "Intelligent Document Summarization"}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {variant === "exam_prep"
              ? "Generate practice questions, checklists, and mock papers grounded in your materials"
              : "Hierarchical map-reduce summarization for both short notes and full textbooks"}
          </p>
        </div>

        <button
          type="button"
          disabled={loading || !hasReadyDocs}
          onClick={handleGenerate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          {loading ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {loading
            ? "Generating..."
            : variant === "exam_prep"
            ? "Generate Exam Prep"
            : "Generate Summary"}
        </button>
      </div>

      {/* Mode Pills */}
      <div className="flex flex-wrap gap-2">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setSubType(m.id)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              subType === m.id
                ? "bg-[#2160F5] text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {!hasReadyDocs ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-xs text-slate-500">
          <FileText className="mx-auto mb-2 h-7 w-7 text-slate-300" />
          Upload or select at least one Ready document from the library to begin.
        </div>
      ) : result ? (
        <div className="space-y-4">
          {result.disclaimer ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {result.disclaimer}
            </div>
          ) : null}

          {result.hierarchicalUsed ? (
            <span className="inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2160F5]">
              Hierarchical Multi-Section Synthesis Applied
            </span>
          ) : null}

          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
            {variant === "exam_prep" ? result.content : result.summary}
          </div>

          <SourceCitations
            citations={result.citations || []}
            onSelectDocument={onSelectDocument}
          />
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-500">
          Choose a mode above and click{" "}
          <strong>
            {variant === "exam_prep" ? "Generate Exam Prep" : "Generate Summary"}
          </strong>
          .
        </div>
      )}
    </div>
  );
}

export default DocumentSummary;