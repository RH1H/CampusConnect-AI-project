import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";

const STATUS_CONFIG = {
  Ready: {
    label: "Ready",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
  Processing: {
    label: "Processing",
    classes: "bg-blue-50 text-[#2160F5] border-blue-200",
    icon: RefreshCw,
  },
  Pending: {
    label: "Pending",
    classes: "bg-amber-50 text-amber-700 border-amber-200",
    icon: Clock,
  },
  Failed: {
    label: "Failed",
    classes: "bg-rose-50 text-rose-700 border-rose-200",
    icon: AlertCircle,
  },
};

function DocumentLibrary({
  documents = [],
  selectedDocIds = [],
  onToggleSelectDoc,
  onSelectAllReady,
  onClearSelection,
  onReprocess,
  onDelete,
  onPreview,
  subjects = [],
  subjectFilter = "all",
  onSubjectFilterChange,
  searchTerm = "",
  onSearchChange,
  currentUserId = "",
  loading = false,
  reprocessingId = "",
  deletingId = "",
}) {
  const readyDocs = documents.filter((d) => d.processingStatus === "Ready");

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      <div className="border-b border-slate-100 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Document Library ({documents.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              {selectedDocIds.length > 0
                ? `${selectedDocIds.length} document(s) selected`
                : "Select 1+ Ready docs or query all"}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            {readyDocs.length > 0 ? (
              <button
                type="button"
                onClick={onSelectAllReady}
                className="rounded-lg bg-blue-50 px-2.5 py-1 text-[#2160F5] hover:bg-blue-100 cursor-pointer"
              >
                All Ready
              </button>
            ) : null}
            {selectedDocIds.length > 0 ? (
              <button
                type="button"
                onClick={onClearSelection}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Filter documents..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-2.5 pl-8 text-xs outline-none focus:border-[#2160F5] focus:bg-white"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => onSubjectFilterChange?.(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-[#2160F5] focus:bg-white"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="max-h-[420px] overflow-y-auto p-3 space-y-2.5">
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2160F5]" />
            Loading your study documents...
          </div>
        ) : documents.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            <FileText className="mx-auto mb-2 h-7 w-7 text-slate-300" />
            <p className="font-semibold text-slate-700">No documents yet</p>
            <p className="mt-1">
              Upload a PDF/DOCX/TXT or import an existing study material above.
            </p>
          </div>
        ) : (
          documents.map((doc) => {
            const st =
              STATUS_CONFIG[doc.processingStatus] || STATUS_CONFIG.Pending;
            const StatusIcon = st.icon;
            const isReady = doc.processingStatus === "Ready";
            const isSelected = selectedDocIds.includes(doc._id);
            const isOwner =
              !currentUserId ||
              String(doc.uploadedBy) === String(currentUserId);

            return (
              <div
                key={doc._id}
                className={`rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-[#2160F5] bg-blue-50/40"
                    : "border-slate-200/80 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    disabled={!isReady}
                    onClick={() => isReady && onToggleSelectDoc?.(doc._id)}
                    title={
                      isReady
                        ? "Select document for AI context"
                        : "Available once status is Ready"
                    }
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                      isSelected
                        ? "border-[#2160F5] bg-[#2160F5] text-white cursor-pointer"
                        : isReady
                        ? "border-slate-300 bg-white hover:border-[#2160F5] cursor-pointer"
                        : "border-slate-200 bg-slate-100 opacity-50 cursor-not-allowed"
                    }`}
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {doc.title}
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.classes}`}
                      >
                        <StatusIcon
                          className={`h-3 w-3 ${
                            doc.processingStatus === "Processing"
                              ? "animate-spin"
                              : ""
                          }`}
                        />
                        {st.label}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="uppercase font-semibold">
                        {doc.fileType}
                      </span>
                      {doc.totalPages > 0 ? (
                        <span>· {doc.totalPages} pg</span>
                      ) : null}
                      {doc.totalChunks > 0 ? (
                        <span>· {doc.totalChunks} chunks</span>
                      ) : null}
                      {doc.subjectName ? (
                        <span className="truncate text-[#2160F5] font-medium">
                          · {doc.subjectName}
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-0.5 text-slate-400">
                        {doc.visibility === "subject_students" ? (
                          <>
                            <Users className="h-3 w-3" /> Class Material
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3" /> Private
                          </>
                        )}
                      </span>
                    </div>

                    {doc.processingStatus === "Failed" && doc.processingError ? (
                      <p className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
                        {doc.processingError}
                      </p>
                    ) : null}

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {doc.fileType === "pdf" && onPreview ? (
                        <button
                          type="button"
                          onClick={() => onPreview(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                      ) : null}

                      {isOwner && doc.processingStatus === "Failed" ? (
                        <button
                          type="button"
                          disabled={reprocessingId === doc._id}
                          onClick={() => onReprocess?.(doc._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              reprocessingId === doc._id ? "animate-spin" : ""
                            }`}
                          />
                          Retry
                        </button>
                      ) : null}

                      {isOwner ? (
                        <button
                          type="button"
                          disabled={deletingId === doc._id}
                          onClick={() => onDelete?.(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default DocumentLibrary;