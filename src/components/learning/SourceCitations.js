import { BookOpen, FileText } from "lucide-react";

function SourceCitations({ citations = [], onSelectDocument }) {
  if (!Array.isArray(citations) || citations.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <BookOpen className="h-3.5 w-3.5 text-[#2160F5]" />
        <span>Verified Sources ({citations.length})</span>
      </div>

      <div className="space-y-2">
        {citations.map((cit, idx) => {
          const pageLabel =
            cit.pageRange?.start &&
            cit.pageRange?.end &&
            cit.pageRange.start !== cit.pageRange.end
              ? `Pages ${cit.pageRange.start}–${cit.pageRange.end}`
              : `Page ${cit.pageNumber || cit.pageRange?.start || 1}`;

          return (
            <div
              key={`${cit.refId || idx}-${cit.documentId || idx}`}
              className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {cit.refId ? (
                    <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#2160F5]">
                      [{cit.refId}]
                    </span>
                  ) : null}
                  <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <button
                    type="button"
                    onClick={() =>
                      onSelectDocument && cit.documentId && onSelectDocument(cit.documentId)
                    }
                    className={`truncate font-semibold text-slate-800 ${
                      onSelectDocument && cit.documentId
                        ? "hover:text-[#2160F5] hover:underline cursor-pointer"
                        : ""
                    }`}
                  >
                    {cit.title || "Study Document"}
                  </button>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-[11px]">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                    {pageLabel}
                  </span>
                  {typeof cit.score === "number" && cit.score > 0 ? (
                    <span className="text-slate-400">
                      {(cit.score * 100).toFixed(0)}% match
                    </span>
                  ) : null}
                </div>
              </div>

              {cit.snippet ? (
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                  "{cit.snippet}"
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SourceCitations;