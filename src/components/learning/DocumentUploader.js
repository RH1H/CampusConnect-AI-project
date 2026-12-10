import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  FolderPlus,
  RefreshCw,
  Upload,
} from "lucide-react";

import aiLearningService from "../../services/aiLearningService";

const ALLOWED_EXTENSIONS = ["pdf", "docx", "txt"];

function DocumentUploader({
  role = "student",
  subjects = [],
  availableMaterials = [],
  onDocumentAdded,
}) {
  const [mode, setMode] = useState("upload"); // "upload" | "import"
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [file, setFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [selectedMaterialId, setSelectedMaterialId] = useState("");

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleFilePick = (e) => {
    const picked = e.target.files?.[0] || null;
    setError("");
    setSuccess("");

    if (!picked) {
      setFile(null);
      return;
    }

    const ext = picked.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError("Unsupported file format. Please upload PDF, DOCX, or TXT.");
      setFile(null);
      setFileInputKey((k) => k + 1);
      return;
    }

    setFile(picked);
    if (!title.trim()) {
      setTitle(picked.name.replace(/\.[^/.]+$/, ""));
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!file) {
      setError("Please select a PDF, DOCX, or TXT file first.");
      return;
    }

    try {
      setUploading(true);
      setProgress(0);
      const fd = new FormData();
      fd.append("file", file);
      if (title.trim()) fd.append("title", title.trim());
      if (subjectId) fd.append("subjectId", subjectId);

      const res = await aiLearningService.uploadDocument(role, fd, (evt) => {
        if (evt.total) {
          setProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });

      setSuccess(
        res?.duplicateDetected
          ? "Document already exists in your library."
          : "Document uploaded and queued for AI indexing."
      );
      setTitle("");
      setSubjectId("");
      setFile(null);
      setFileInputKey((k) => k + 1);
      await onDocumentAdded?.(res?.document);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to upload study document."
      );
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedMaterialId) {
      setError("Please select an eligible study material to index.");
      return;
    }

    try {
      setUploading(true);
      const res = await aiLearningService.importStudyMaterial(
        role,
        selectedMaterialId
      );
      setSuccess(
        res?.message || "Study material queued for AI Learning indexing."
      );
      setSelectedMaterialId("");
      await onDocumentAdded?.(res?.document);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to import study material."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("upload");
              setError("");
              setSuccess("");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer ${
              mode === "upload"
                ? "bg-white text-[#2160F5] shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("import");
              setError("");
              setSuccess("");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer ${
              mode === "import"
                ? "bg-white text-[#2160F5] shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Course Materials ({availableMaterials.length})
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {success ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {mode === "upload" ? (
        <form onSubmit={handleUploadSubmit} className="space-y-3">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-4 text-center transition hover:border-[#2160F5] hover:bg-blue-50/30">
            <Upload className="mb-1.5 h-5 w-5 text-[#2160F5]" />
            <span className="text-xs font-semibold text-slate-800 truncate max-w-full">
              {file ? file.name : "Click to choose PDF, DOCX, or TXT"}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-400">
              Private to your account · Auto-indexed for AI answers
            </span>
            <input
              key={fileInputKey}
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Document title (optional)"
              maxLength={200}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2160F5]"
            />
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#2160F5]"
            >
              <option value="">General / All Subjects</option>
              {subjects.map((subj) => (
                <option key={subj._id} value={subj._id}>
                  {subj.name} {subj.code ? `(${subj.code})` : ""}
                </option>
              ))}
            </select>
          </div>

          {uploading && progress > 0 ? (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Uploading...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-[#2160F5] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={uploading || !file}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {uploading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {uploading ? "Uploading..." : "Upload & Index Document"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleImportSubmit} className="space-y-3">
          {availableMaterials.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
              No eligible PDF, DOCX, or TXT course study materials are available
              to import yet.
            </p>
          ) : (
            <>
              <select
                value={selectedMaterialId}
                onChange={(e) => setSelectedMaterialId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-[#2160F5]"
              >
                <option value="">
                  Select teacher-uploaded study material...
                </option>
                {availableMaterials.map((mat) => (
                  <option key={mat._id} value={mat._id}>
                    {mat.title} · {mat.subjectName || "Subject"} ({mat.aiStatus})
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={uploading || !selectedMaterialId}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {uploading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderPlus className="h-3.5 w-3.5" />
                )}
                {uploading ? "Importing..." : "Add to AI Library"}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}

export default DocumentUploader;