import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  BookOpen,
  BrainCircuit,
  FileText,
  HelpCircle,
  Languages,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";

import DocumentUploader from "../../components/learning/DocumentUploader";
import DocumentLibrary from "../../components/learning/DocumentLibrary";
import LearningChat from "../../components/learning/LearningChat";
import DocumentSummary from "../../components/learning/DocumentSummary";
import QuizGenerator from "../../components/learning/QuizGenerator";
import FlashcardViewer from "../../components/learning/FlashcardViewer";
import aiLearningService from "../../services/aiLearningService";
import studentService, {
  parseBlobErrorMessage,
} from "../../services/studentService";

const LEARNING_MODES = [
  { id: "qa", label: "Ask a Question", icon: MessageSquare },
  { id: "summary", label: "Summarize", icon: Layers },
  { id: "explain", label: "Concept Explain", icon: Sparkles },
  { id: "quiz", label: "AI Quiz", icon: HelpCircle },
  { id: "flashcards", label: "Flashcards", icon: BookOpen },
  { id: "exam_prep", label: "Exam Prep", icon: FileText },
];

const LANGUAGES = ["English", "Telugu", "Hindi"];

function StudentAILearning() {
  const { student } = useOutletContext() || {};

  const [mode, setMode] = useState("qa");
  const [language, setLanguage] = useState("English");

  const [documents, setDocuments] = useState([]);
  const [availableMaterials, setAvailableMaterials] = useState([]);
  const [enrolledSubjects, setEnrolledSubjects] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  const [subjectFilter, setSubjectFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [reprocessingId, setReprocessingId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");

  const [previewModal, setPreviewModal] = useState({
    open: false,
    title: "",
    url: "",
    loading: false,
    error: "",
  });

  const pollTimerRef = useRef(null);

  const loadWorkspace = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoadingDocs(true);
      setError("");

      const [docsRes, availRes, subjRes] = await Promise.allSettled([
        aiLearningService.getDocuments("student", { limit: 100 }),
        aiLearningService.getAvailableMaterials("student"),
        studentService.getSubjects(),
      ]);

      if (docsRes.status === "fulfilled" && docsRes.value?.success) {
        setDocuments(docsRes.value.documents || []);
      }
      if (availRes.status === "fulfilled" && availRes.value?.success) {
        setAvailableMaterials(availRes.value.materials || []);
      }
      if (subjRes.status === "fulfilled" && subjRes.value?.success) {
        const allSubs = subjRes.value.subjects || [];
        const selectedSet = new Set(subjRes.value.selectedSubjectIds || []);
        const enrolled =
          selectedSet.size > 0
            ? allSubs.filter((s) => selectedSet.has(s._id))
            : allSubs;
        setEnrolledSubjects(enrolled);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load AI Learning Assistant."
      );
    } finally {
      if (!silent) setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Poll automatically while any document is Pending or Processing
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
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
    };
  }, [documents, loadWorkspace]);

  const filteredDocuments = useMemo(() => {
    return documents.filter((doc) => {
      const matchesSubject =
        subjectFilter === "all" ||
        String(doc.subject || "") === String(subjectFilter);
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${doc.title || ""} ${doc.originalFilename || ""} ${
          doc.subjectName || ""
        }`
          .toLowerCase()
          .includes(q);
      return matchesSubject && matchesSearch;
    });
  }, [documents, subjectFilter, searchTerm]);

  const readyDocuments = useMemo(
    () => documents.filter((d) => d.processingStatus === "Ready"),
    [documents]
  );

  const handleToggleSelectDoc = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId]
    );
  };

  const handleSelectAllReady = () => {
    setSelectedDocIds(readyDocuments.map((d) => d._id));
  };

  const handleReprocess = async (docId) => {
    try {
      setReprocessingId(docId);
      setError("");
      await aiLearningService.reprocessDocument("student", docId);
      await loadWorkspace({ silent: true });
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to reprocess document."
      );
    } finally {
      setReprocessingId("");
    }
  };

  const handleDelete = async (doc) => {
    if (
      !window.confirm(
        `Delete "${doc.title}" and remove all its AI vector embeddings?`
      )
    ) {
      return;
    }
    try {
      setDeletingId(doc._id);
      setError("");
      await aiLearningService.deleteDocument("student", doc._id);
      setSelectedDocIds((prev) => prev.filter((id) => id !== doc._id));
      await loadWorkspace({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete document.");
    } finally {
      setDeletingId("");
    }
  };

  const handlePreviewDocument = async (docOrId) => {
    const targetDoc =
      typeof docOrId === "string"
        ? documents.find((d) => d._id === docOrId)
        : docOrId;
    if (!targetDoc || targetDoc.fileType !== "pdf") return;

    if (previewModal.url) {
      window.URL.revokeObjectURL(previewModal.url);
    }

    setPreviewModal({
      open: true,
      title: targetDoc.title,
      url: "",
      loading: true,
      error: "",
    });

    try {
      const { blob } = await aiLearningService.fetchDocumentPreviewBlob(
        "student",
        targetDoc._id
      );
      const url = window.URL.createObjectURL(blob);
      setPreviewModal({
        open: true,
        title: targetDoc.title,
        url,
        loading: false,
        error: "",
      });
    } catch (err) {
      const msg = await parseBlobErrorMessage(
        err,
        "Unable to load document preview."
      );
      setPreviewModal((prev) => ({
        ...prev,
        loading: false,
        error: msg,
      }));
    }
  };

  const closePreview = () => {
    if (previewModal.url) {
      window.URL.revokeObjectURL(previewModal.url);
    }
    setPreviewModal({
      open: false,
      title: "",
      url: "",
      loading: false,
      error: "",
    });
  };

  const activeDocIds =
    selectedDocIds.length > 0
      ? selectedDocIds
      : readyDocuments.map((d) => d._id);

  return (
    <div className="space-y-5">
      {/* Top Learning Mode & Language Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2160F5] text-white">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              AI Learning Assistant
            </h2>
            <p className="text-xs text-slate-500">
              Upload study PDFs or select course materials for grounded Q&A,
              summaries, quizzes & flashcards
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
            <Languages className="h-3.5 w-3.5 text-[#2160F5]" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Response language"
              className="bg-transparent font-semibold text-slate-700 outline-none cursor-pointer"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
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

      {/* Mode Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {LEARNING_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                active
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

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Upload + Document Library */}
        <div className="space-y-4 xl:col-span-4">
          <DocumentUploader
            role="student"
            subjects={enrolledSubjects}
            availableMaterials={availableMaterials}
            onDocumentAdded={() => loadWorkspace({ silent: true })}
          />

          <DocumentLibrary
            documents={filteredDocuments}
            selectedDocIds={selectedDocIds}
            onToggleSelectDoc={handleToggleSelectDoc}
            onSelectAllReady={handleSelectAllReady}
            onClearSelection={() => setSelectedDocIds([])}
            onReprocess={handleReprocess}
            onDelete={handleDelete}
            onPreview={handlePreviewDocument}
            subjects={enrolledSubjects}
            subjectFilter={subjectFilter}
            onSubjectFilterChange={setSubjectFilter}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            currentUserId={student?.id || student?._id || ""}
            loading={loadingDocs}
            reprocessingId={reprocessingId}
            deletingId={deletingId}
          />
        </div>

        {/* Right: Active AI Learning Mode */}
        <div className="xl:col-span-8">
          {mode === "qa" || mode === "explain" ? (
            <LearningChat
              role="student"
              mode={mode}
              selectedDocIds={activeDocIds}
              subjectId={subjectFilter}
              language={language}
              hasReadyDocs={readyDocuments.length > 0}
              onSelectDocument={handlePreviewDocument}
            />
          ) : null}

          {mode === "summary" || mode === "exam_prep" ? (
            <DocumentSummary
              role="student"
              variant={mode === "exam_prep" ? "exam_prep" : "summary"}
              selectedDocIds={activeDocIds}
              subjectId={subjectFilter}
              language={language}
              hasReadyDocs={readyDocuments.length > 0}
              onSelectDocument={handlePreviewDocument}
            />
          ) : null}

          {mode === "quiz" ? (
            <QuizGenerator
              role="student"
              selectedDocIds={activeDocIds}
              subjectId={subjectFilter}
              language={language}
              hasReadyDocs={readyDocuments.length > 0}
            />
          ) : null}

          {mode === "flashcards" ? (
            <FlashcardViewer
              role="student"
              selectedDocIds={activeDocIds}
              subjectId={subjectFilter}
              language={language}
              hasReadyDocs={readyDocuments.length > 0}
            />
          ) : null}
        </div>
      </div>

      {/* Secure PDF Preview Modal */}
      {previewModal.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={closePreview}
        >
          <div
            className="flex h-[88vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="truncate text-sm font-bold text-slate-900">
                Document Preview: {previewModal.title}
              </h3>
              <button
                type="button"
                onClick={closePreview}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-hidden bg-slate-50 p-2">
              {previewModal.loading ? (
                <p className="text-xs text-slate-500">
                  Loading secure preview...
                </p>
              ) : previewModal.error ? (
                <p className="text-xs text-rose-600">{previewModal.error}</p>
              ) : (
                <iframe
                  src={previewModal.url}
                  title={previewModal.title}
                  className="h-full w-full rounded-lg border border-slate-200"
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default StudentAILearning;