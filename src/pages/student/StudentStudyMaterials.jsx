import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Link as LinkIcon,
  Presentation,
  RefreshCw,
  Search,
  User,
  X,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, {
  extractArray,
  parseBlobErrorMessage,
} from "../../services/studentService";

const MATERIAL_TYPES = [
  "Lecture Notes",
  "Lab Manuals",
  "Syllabus",
  "Previous Question Papers",
  "Reference Books",
  "Presentations",
  "Reference Links",
  "Other Resources",
];

const formatFileSize = (bytes) => {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getFileIcon = (mimeType = "", materialType = "") => {
  const m = String(mimeType).toLowerCase();
  const t = String(materialType).toLowerCase();

  if (m.includes("pdf")) return FileText;
  if (m.includes("presentation") || m.includes("powerpoint") || t.includes("presentation")) {
    return Presentation;
  }
  if (m.includes("image")) return ImageIcon;
  if (t.includes("link")) return LinkIcon;
  return BookOpen;
};

function StudentStudyMaterials() {
  const [searchParams] = useSearchParams();
  const highlightMaterialId = searchParams.get("materialId");

  const [loading, setLoading] = useState(true);
  const [materials, setMaterials] = useState([]);
  const [enrolledSubjects, setEnrolledSubjects] = useState([]);
  const [summary, setSummary] = useState({
    availableMaterials: 0,
    enrolledSubjects: 0,
    bookmarkedMaterials: 0,
    recentUploads: 0,
  });

  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [viewFilter, setViewFilter] = useState("all"); // 'all' | 'bookmarked' | 'recent'

  const [error, setError] = useState("");
  const [bookmarkingId, setBookmarkingId] = useState("");

  // Preview modal state
  const [previewModal, setPreviewModal] = useState({
    open: false,
    title: "",
    url: "",
    contentType: "",
    loading: false,
    error: "",
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const res = await studentService.getStudyMaterials();
      if (res?.success) {
        setMaterials(extractArray(res, "materials"));
        setEnrolledSubjects(res.enrolledSubjects || []);
        if (res.summary) {
          setSummary(res.summary);
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load study materials. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Toggle MongoDB bookmark atomically
  const handleToggleBookmark = async (material) => {
    const id = material._id;
    const isCurrentlyBookmarked = Boolean(material.isBookmarked);

    try {
      setBookmarkingId(id);

      if (isCurrentlyBookmarked) {
        await studentService.removeStudyMaterialBookmark(id);
      } else {
        await studentService.addStudyMaterialBookmark(id);
      }

      setMaterials((prev) =>
        prev.map((item) =>
          item._id === id
            ? { ...item, isBookmarked: !isCurrentlyBookmarked }
            : item
        )
      );

      setSummary((prev) => ({
        ...prev,
        bookmarkedMaterials: Math.max(
          0,
          prev.bookmarkedMaterials + (isCurrentlyBookmarked ? -1 : 1)
        ),
      }));
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to update bookmark status."
      );
    } finally {
      setBookmarkingId("");
    }
  };

  const handlePreview = async (material) => {
    if (previewModal.url) {
      window.URL.revokeObjectURL(previewModal.url);
    }

    setPreviewModal({
      open: true,
      title: material.title,
      url: "",
      contentType: "",
      loading: true,
      error: "",
    });

    try {
      const { blob, contentType } =
        await studentService.fetchStudyMaterialPreviewBlob(material._id);
      const url = window.URL.createObjectURL(blob);
      setPreviewModal({
        open: true,
        title: material.title,
        url,
        contentType,
        loading: false,
        error: "",
      });
    } catch (err) {
      const msg = await parseBlobErrorMessage(
        err,
        "Failed to load preview for this file."
      );
      setPreviewModal((prev) => ({
        ...prev,
        loading: false,
        error: msg,
      }));
    }
  };

  const closePreviewModal = () => {
    if (previewModal.url) {
      window.URL.revokeObjectURL(previewModal.url);
    }
    setPreviewModal({
      open: false,
      title: "",
      url: "",
      contentType: "",
      loading: false,
      error: "",
    });
  };

  const handleDownload = async (material) => {
    try {
      await studentService.downloadStudyMaterialFile(
        material._id,
        material.originalFileName || material.title || "study-material"
      );
      // Optimistically increment local count
      setMaterials((prev) =>
        prev.map((item) =>
          item._id === material._id
            ? { ...item, downloadCount: (item.downloadCount || 0) + 1 }
            : item
        )
      );
    } catch (err) {
      const msg = await parseBlobErrorMessage(
        err,
        "Failed to download study material."
      );
      setError(msg);
    }
  };

  const filteredMaterials = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    return materials.filter((m) => {
      const matchesSubject =
        selectedSubject === "all" ||
        String(m.subject?._id || m.subject) === selectedSubject;
      const matchesType =
        selectedType === "all" || m.materialType === selectedType;

      let matchesView = true;
      if (viewFilter === "bookmarked") {
        matchesView = Boolean(m.isBookmarked);
      } else if (viewFilter === "recent") {
        matchesView =
          m.createdAt && new Date(m.createdAt).getTime() >= sevenDaysAgo;
      }

      const searchTarget = `${m.title || ""} ${m.description || ""} ${
        m.subjectName || ""
      } ${m.subjectCode || ""}`.toLowerCase();
      const matchesSearch = searchTarget.includes(search.toLowerCase());

      return matchesSubject && matchesType && matchesView && matchesSearch;
    });
  }, [materials, search, selectedSubject, selectedType, viewFilter]);

  if (loading) {
    return (
      <LoadingState
        title="Loading Study Materials"
        description="Fetching course notes, syllabus documents, and learning resources..."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* 4 Summary StatCards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FolderOpen}
          label="Available Materials"
          value={summary.availableMaterials}
          subtext="For your enrolled classes"
          accent="blue"
        />
        <StatCard
          icon={BookOpen}
          label="Enrolled Subjects"
          value={summary.enrolledSubjects}
          subtext="Active subjects"
          accent="emerald"
        />
        <StatCard
          icon={Bookmark}
          label="Bookmarked Materials"
          value={summary.bookmarkedMaterials}
          subtext="Saved for revision"
          accent="indigo"
          onClick={() =>
            setViewFilter((prev) =>
              prev === "bookmarked" ? "all" : "bookmarked"
            )
          }
        />
        <StatCard
          icon={Clock}
          label="Recent Uploads"
          value={summary.recentUploads}
          subtext="Past 7 days"
          accent="amber"
          onClick={() =>
            setViewFilter((prev) => (prev === "recent" ? "all" : "recent"))
          }
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <SectionCard
        title="Digital Study Materials & Lecture Notes"
        subtitle="Access verified academic resources published by your teachers"
        action={
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      >
        {/* View Tabs & Search */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "All Resources" },
              { id: "bookmarked", label: "Bookmarked" },
              { id: "recent", label: "Recent Uploads" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewFilter(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  viewFilter === tab.id
                    ? "bg-[#2160F5] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}

            {/* Subject filter */}
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Enrolled Subjects</option>
              {enrolledSubjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} {s.code ? `(${s.code})` : ""}
                </option>
              ))}
            </select>

            {/* Material type filter */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Material Types</option>
              {MATERIAL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, chapter, or subject..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
            />
          </div>
        </div>

        {/* Materials Grid / Card Layout */}
        {filteredMaterials.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredMaterials.map((m) => {
              const Icon = getFileIcon(m.mimeType, m.materialType);
              const isHighlighted = highlightMaterialId === m._id;
              const isPreviewable = Boolean(
                m.fileUrl &&
                  (m.mimeType?.includes("pdf") ||
                    m.mimeType?.includes("image"))
              );

              return (
                <div
                  key={m._id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                    isHighlighted
                      ? "border-[#2160F5] bg-blue-50/30 shadow-md ring-2 ring-blue-200"
                      : "border-slate-200/80 bg-white hover:border-blue-200 hover:shadow-xs"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#2160F5]">
                            {m.subjectName || "Subject"}
                          </span>
                          <p className="mt-1 text-xs text-slate-500 font-medium">
                            {m.materialType}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(m)}
                        disabled={bookmarkingId === m._id}
                        title={
                          m.isBookmarked ? "Remove Bookmark" : "Bookmark Material"
                        }
                        className={`rounded-xl border p-2 transition cursor-pointer ${
                          m.isBookmarked
                            ? "border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100"
                            : "border-slate-200 bg-white text-slate-400 hover:text-slate-700"
                        }`}
                      >
                        <Bookmark
                          className="h-4 w-4"
                          fill={m.isBookmarked ? "currentColor" : "none"}
                        />
                      </button>
                    </div>

                    <div>
                      <h3 className="text-base font-semibold text-slate-900 leading-snug line-clamp-2">
                        {m.title}
                      </h3>
                      {m.description ? (
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {m.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5" />
                        {m.teacher
                          ? `${m.teacher.firstName || ""} ${
                              m.teacher.lastName || ""
                            }`.trim()
                          : "Faculty"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        {m.createdAt
                          ? new Date(m.createdAt).toLocaleDateString("en-IN")
                          : "—"}
                      </span>
                      {m.fileUrl ? (
                        <span>Size: {formatFileSize(m.fileSize)}</span>
                      ) : null}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    {m.externalLink ? (
                      <a
                        href={m.externalLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Link
                      </a>
                    ) : null}

                    {isPreviewable ? (
                      <button
                        type="button"
                        onClick={() => handlePreview(m)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                    ) : null}

                    {m.fileUrl ? (
                      <button
                        type="button"
                        onClick={() => handleDownload(m)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={FolderOpen}
            title={
              viewFilter === "bookmarked"
                ? "No Bookmarked Materials"
                : "No Study Materials Available"
            }
            description={
              viewFilter === "bookmarked"
                ? "Bookmark important lecture notes or syllabus documents to find them quickly here."
                : "Your teachers haven't uploaded study materials for your enrolled subjects yet."
            }
          />
        )}
      </SectionCard>

      {/* Preview Modal */}
      {previewModal.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={closePreviewModal}
        >
          <div
            className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900 truncate">
                Preview: {previewModal.title}
              </h3>
              <button
                type="button"
                onClick={closePreviewModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden p-2 bg-slate-50 flex items-center justify-center">
              {previewModal.loading ? (
                <p className="text-sm text-slate-500">Loading secure preview...</p>
              ) : previewModal.error ? (
                <p className="text-sm text-rose-600">{previewModal.error}</p>
              ) : previewModal.contentType?.includes("image") ? (
                <img
                  src={previewModal.url}
                  alt={previewModal.title}
                  className="max-h-full max-w-full object-contain"
                />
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

export default StudentStudyMaterials;