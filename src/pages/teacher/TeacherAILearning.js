import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  BrainCircuit,
  FileText,
  HelpCircle,
  Languages,
  Layers,
  RefreshCw,
} from "lucide-react";

import DocumentUploader from "../../components/learning/DocumentUploader";
import DocumentLibrary from "../../components/learning/DocumentLibrary";
import DocumentSummary from "../../components/learning/DocumentSummary";
import QuizGenerator from "../../components/learning/QuizGenerator";
import aiLearningService from "../../services/aiLearningService";
import teacherService, { extractArray } from "../../services/teacherService";

const TEACHER_MODES = [
  { id: "quiz", label: "Generate & Publish Quizzes", icon: HelpCircle },
  { id: "summary", label: "Lesson Summaries", icon: Layers },
  { id: "exam_prep", label: "Important Questions", icon: FileText },
];

const LANGUAGES = ["English", "Telugu", "Hindi"];

function TeacherAILearning() {
  const { teacher } = useOutletContext() || {};
  const [searchParams] = useSearchParams();
  const initialDocId = searchParams.get("docId") || "";

  const [mode, setMode] = useState("quiz");
  const [language, setLanguage] = useState("English");

  const [documents, setDocuments] = useState([]);
  const [availableMaterials, setAvailableMaterials] = useState([]);
  const [assignedClasses, setAssignedClasses] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState(() =>
    initialDocId ? [initialDocId] : []
  );

  const [searchTerm, setSearchTerm] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [reprocessingId, setReprocessingId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");

  const pollTimerRef = useRef(null);

  const loadWorkspace = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoadingDocs(true);
      setError("");

      const [docsRes, availRes, classesRes] = await Promise.allSettled([
        aiLearningService.getDocuments("teacher", { limit: 100 }),
        aiLearningService.getAvailableMaterials("teacher"),
        teacherService.getMyAssignedClasses(),
      ]);

      if (docsRes.status === "fulfilled" && docsRes.value?.success) {
        setDocuments(docsRes.value.documents || []);
      }
      if (availRes.status === "fulfilled" && availRes.value?.success) {
        setAvailableMaterials(availRes.value.materials || []);
      }
      if (classesRes.status === "fulfilled" && classesRes.value?.success) {
        setAssignedClasses(extractArray(classesRes.value, "assignments"));
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load Teacher AI Studio."
      );
    } finally {
      if (!silent) setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const hasActiveJobs = documents.some((d) =>
      ["Pending", "Processing"].includes(d.processingStatus)
    );
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (hasActiveJobs) {
      pollTimerRef.current = setInterval(() => {
        loadWorkspace({ silent: true });
      }, 3000);
    }
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [documents, loadWorkspace]);

  const filteredDocuments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter((d) =>
      `${d.title || ""} ${d.originalFilename || ""} ${d.subjectName || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [documents, searchTerm]);

  const readyDocuments = useMemo(
    () => documents.filter((d) => d.processingStatus === "Ready"),
    [documents]
  );

  const activeDocIds =
    selectedDocIds.length > 0
      ? selectedDocIds
      : readyDocuments.map((d) => d._id);

  const handleToggleSelectDoc = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId]
    );
  };

  const handleReprocess = async (docId) => {
    try {
      setReprocessingId(docId);
      setError("");
      await aiLearningService.reprocessDocument("teacher", docId);
      await loadWorkspace({ silent: true });
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to retry document processing."
      );
    } finally {
      setReprocessingId("");
    }
  };

  const handleDelete = async (doc) => {
    if (
      !window.confirm(
        `Remove AI index for "${doc.title}"? (Your original Study Material file remains intact.)`
      )
    ) {
      return;
    }
    try {
      setDeletingId(doc._id);
      setError("");
      await aiLearningService.deleteDocument("teacher", doc._id);
      setSelectedDocIds((prev) => prev.filter((id) => id !== doc._id));
      await loadWorkspace({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete AI index.");
    } finally {
      setDeletingId("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2160F5] text-white">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Faculty AI Teaching & Quiz Studio
            </h2>
            <p className="text-xs text-slate-500">
              Index teaching materials, generate lesson summaries & important
              questions, and publish reviewed quizzes to assigned classes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
            <Languages className="h-3.5 w-3.5 text-[#2160F5]" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 outline-none cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {TEACHER_MODES.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                mode === m.id
                  ? "bg-[#2160F5] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {m.label}
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-4">
          <DocumentUploader
            role="teacher"
            availableMaterials={availableMaterials}
            onDocumentAdded={() => loadWorkspace({ silent: true })}
          />

          <DocumentLibrary
            documents={filteredDocuments}
            selectedDocIds={selectedDocIds}
            onToggleSelectDoc={handleToggleSelectDoc}
            onSelectAllReady={() =>
              setSelectedDocIds(readyDocuments.map((d) => d._id))
            }
            onClearSelection={() => setSelectedDocIds([])}
            onReprocess={handleReprocess}
            onDelete={handleDelete}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            currentUserId={teacher?.id || teacher?._id || ""}
            loading={loadingDocs}
            reprocessingId={reprocessingId}
            deletingId={deletingId}
          />
        </div>

        <div className="xl:col-span-8">
          {mode === "quiz" ? (
            <QuizGenerator
              role="teacher"
              selectedDocIds={activeDocIds}
              language={language}
              hasReadyDocs={readyDocuments.length > 0}
              assignedClasses={assignedClasses}
            />
          ) : null}

          {mode === "summary" || mode === "exam_prep" ? (
            <DocumentSummary
              role="teacher"
              variant={mode === "exam_prep" ? "exam_prep" : "summary"}
              selectedDocIds={activeDocIds}
              language={language}
              hasReadyDocs={readyDocuments.length > 0}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default TeacherAILearning;