
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Download,
  Edit,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Link as LinkIcon,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import {
  EmptyState,
  LoadingState,
} from "../../components/ui/StateViews";
import teacherService, {
  extractArray,
  parseBlobErrorMessage,
} from "../../services/teacherService";
import aiLearningService from "../../services/aiLearningService";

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

const ALLOWED_EXTENSIONS = [
  "pdf",
  "ppt",
  "pptx",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "png",
];

const AI_INDEXABLE_EXTS = ["pdf", "docx", "txt"];
const MAX_SIZE_MB = 20;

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

const AI_STATUS_CLASSES = {
  Ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Processing: "bg-blue-50 text-[#2160F5] border-blue-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  Failed: "bg-rose-50 text-rose-700 border-rose-200",
  "Not Indexed": "bg-slate-100 text-slate-600 border-slate-200",
};

function TeacherStudyMaterials() {
  const navigate = useNavigate();
  const { demoMode } = useOutletContext();

  const [loading, setLoading] = useState(true);
  const [materials, setMaterials] = useState([]);
  const [aiStatusMap, setAiStatusMap] = useState({});
  const [aiBusyId, setAiBusyId] = useState("");
  const [summary, setSummary] = useState({
    totalMaterials: 0,
    totalSubjects: 0,
    totalDownloads: 0,
    recentlyUploaded: 0,
  });
  const [assignedClasses, setAssignedClasses] = useState([]);

  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [formData, setFormData] = useState({
    classKey: "",
    teacherAssignmentId: "",
    title: "",
    description: "",
    materialType: "Lecture Notes",
    externalLink: "",
    file: null,
  });
  const [fileError, setFileError] = useState("");

  // Edit / Replace modal state
  const [editModal, setEditModal] = useState({
    open: false,
    material: null,
    title: "",
    description: "",
    materialType: "Lecture Notes",
    externalLink: "",
    replaceFile: null,
    replaceProgress: 0,
    saving: false,
    fileError: "",
  });

  // Delete modal state
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    material: null,
    deleting: false,
  });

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

      const [materialsRes, classesRes, aiAvailRes] = await Promise.allSettled([
        teacherService.getStudyMaterials(),
        teacherService.getStudyMaterialAssignedClasses(),
        aiLearningService.getAvailableMaterials("teacher"),
      ]);

      if (materialsRes.status === "fulfilled" && materialsRes.value?.success) {
        setMaterials(extractArray(materialsRes.value, "materials"));
        if (materialsRes.value.summary) {
          setSummary(materialsRes.value.summary);
        }
      } else if (materialsRes.status === "rejected") {
        throw materialsRes.reason;
      }

      if (classesRes.status === "fulfilled" && classesRes.value?.success) {
        setAssignedClasses(classesRes.value.classes || []);
      }

      if (aiAvailRes.status === "fulfilled" && aiAvailRes.value?.success) {
        const map = {};
        for (const item of aiAvailRes.value.materials || []) {
          map[String(item._id)] = {
            aiStatus: item.aiStatus || "Not Indexed",
            learningDocumentId: item.learningDocumentId || null,
            totalChunks: item.totalChunks || 0,
          };
        }
        setAiStatusMap(map);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load study materials and assigned classes."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Phase 5: Enable AI Indexing / Retry for Study Material
  const handleEnableAiIndex = async (material) => {
    try {
      setAiBusyId(material._id);
      setError("");
      setSuccess("");
      const res = await aiLearningService.importStudyMaterial(
        "teacher",
        material._id
      );
      setSuccess(
        res?.message ||
          `AI indexing enabled for "${material.title}". Students can query it once Ready.`
      );
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to enable AI indexing."
      );
    } finally {
      setAiBusyId("");
    }
  };

  const handleRetryAiIndex = async (material, learningDocumentId) => {
    if (!learningDocumentId) return;
    try {
      setAiBusyId(material._id);
      setError("");
      setSuccess("");
      await aiLearningService.reprocessDocument("teacher", learningDocumentId);
      setSuccess(`Reprocessing queued for "${material.title}".`);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to retry AI indexing."
      );
    } finally {
      setAiBusyId("");
    }
  };

  const selectedClassGroup = useMemo(
    () => assignedClasses.find((c) => c.classKey === formData.classKey),
    [assignedClasses, formData.classKey]
  );

  const handleClassSelection = (classKey) => {
    const group = assignedClasses.find((c) => c.classKey === classKey);
    const firstSubject = group?.subjects?.[0];
    setFormData((prev) => ({
      ...prev,
      classKey,
      teacherAssignmentId: firstSubject?.teacherAssignmentId || "",
    }));
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    setFileError("");

    if (!selected) {
      setFormData((prev) => ({ ...prev, file: null }));
      return;
    }

    const ext = selected.name.split(".").pop()?.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setFileError(
        "Only PDF, PPT, PPTX, DOC, DOCX, JPG, JPEG, and PNG files are allowed."
      );
      e.target.value = "";
      setFormData((prev) => ({ ...prev, file: null }));
      return;
    }

    if (selected.size > MAX_SIZE_MB * 1024 * 1024) {
      setFileError(`File size must be under ${MAX_SIZE_MB} MB.`);
      e.target.value = "";
      setFormData((prev) => ({ ...prev, file: null }));
      return;
    }

    setFormData((prev) => ({ ...prev, file: selected }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setFileError("");

    if (!formData.teacherAssignmentId) {
      setError("Please select an assigned class and subject.");
      return;
    }

    if (!formData.title.trim()) {
      setError("Material title is required.");
      return;
    }

    if (
      formData.materialType === "Reference Links" &&
      !formData.externalLink.trim()
    ) {
      setError("A valid HTTP/HTTPS external link is required for Reference Links.");
      return;
    }

    if (!formData.file && !formData.externalLink.trim()) {
      setError("Please upload a file or provide an external reference link.");
      return;
    }

    try {
      setUploading(true);
      setUploadProgress(0);

      const data = new FormData();
      data.append("teacherAssignmentId", formData.teacherAssignmentId);
      data.append("title", formData.title.trim());
      data.append("description", formData.description.trim());
      data.append("materialType", formData.materialType);
      if (formData.externalLink.trim()) {
        data.append("externalLink", formData.externalLink.trim());
      }
      if (formData.file) {
        data.append("file", formData.file);
      }

      const res = await teacherService.uploadStudyMaterial(data, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round(
            (progressEvent.loaded * 100) / progressEvent.total
          );
          setUploadProgress(percent);
        }
      });

      if (res?.success) {
        setSuccess("Study material uploaded successfully!");
        setShowCreateForm(false);
        setFormData({
          classKey: "",
          teacherAssignmentId: "",
          title: "",
          description: "",
          materialType: "Lecture Notes",
          externalLink: "",
          file: null,
        });
        await loadData();
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to upload study material."
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const openEditModal = (material) => {
    setEditModal({
      open: true,
      material,
      title: material.title || "",
      description: material.description || "",
      materialType: material.materialType || "Lecture Notes",
      externalLink: material.externalLink || "",
      replaceFile: null,
      replaceProgress: 0,
      saving: false,
      fileError: "",
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editModal.material) return;

    try {
      setEditModal((prev) => ({ ...prev, saving: true, fileError: "" }));

      const metaPayload = {
        title: editModal.title.trim(),
        description: editModal.description.trim(),
        materialType: editModal.materialType,
        externalLink: editModal.externalLink.trim(),
      };

      await teacherService.updateStudyMaterial(
        editModal.material._id,
        metaPayload
      );

      if (editModal.replaceFile) {
        const replaceData = new FormData();
        replaceData.append("file", editModal.replaceFile);
        await teacherService.replaceStudyMaterialFile(
          editModal.material._id,
          replaceData,
          (progressEvent) => {
            if (progressEvent.total) {
              const percent = Math.round(
                (progressEvent.loaded * 100) / progressEvent.total
              );
              setEditModal((p) => ({ ...p, replaceProgress: percent }));
            }
          }
        );
      }

      setSuccess("Study material updated successfully!");
      setEditModal({
        open: false,
        material: null,
        title: "",
        description: "",
        materialType: "Lecture Notes",
        externalLink: "",
        replaceFile: null,
        replaceProgress: 0,
        saving: false,
        fileError: "",
      });
      await loadData();
    } catch (err) {
      setEditModal((prev) => ({
        ...prev,
        saving: false,
        fileError:
          err.response?.data?.message || "Failed to update study material.",
      }));
    }
  };

  const handleDelete = async () => {
    if (!deleteModal.material) return;
    try {
      setDeleteModal((prev) => ({ ...prev, deleting: true }));
      await teacherService.deleteStudyMaterial(deleteModal.material._id);
      setSuccess("Study material deleted successfully.");
      setDeleteModal({ open: false, material: null, deleting: false });
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to delete study material."
      );
      setDeleteModal({ open: false, material: null, deleting: false });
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
        await teacherService.fetchStudyMaterialPreviewBlob(material._id);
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
      await teacherService.downloadStudyMaterialFile(
        material._id,
        material.originalFileName || material.title || "study-material"
      );
    } catch (err) {
      const msg = await parseBlobErrorMessage(
        err,
        "Failed to download study material."
      );
      setError(msg);
    }
  };

  const distinctSubjects = useMemo(() => {
    const map = new Map();
    for (const m of materials) {
      if (m.subjectName && !map.has(m.subjectName)) {
        map.set(m.subjectName, m.subjectName);
      }
    }
    return Array.from(map.values());
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      const matchesSubject =
        subjectFilter === "all" || m.subjectName === subjectFilter;
      const matchesType =
        typeFilter === "all" || m.materialType === typeFilter;
      const searchTarget = `${m.title || ""} ${m.description || ""} ${
        m.subjectName || ""
      } ${m.subjectCode || ""}`.toLowerCase();
      const matchesSearch = searchTarget.includes(search.toLowerCase());
      return matchesSubject && matchesType && matchesSearch;
    });
  }, [materials, search, subjectFilter, typeFilter]);

  if (loading) {
    return (
      <LoadingState
        title="Loading Study Materials"
        description="Fetching uploaded materials, download counts, and AI indexing status..."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* 4 Summary StatCards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FolderOpen}
          label="Total Materials"
          value={summary.totalMaterials}
          subtext="Active learning resources"
          accent="blue"
        />
        <StatCard
          icon={BookOpen}
          label="Total Subjects"
          value={summary.totalSubjects}
          subtext="Subjects covered"
          accent="emerald"
        />
        <StatCard
          icon={Download}
          label="Total Downloads"
          value={summary.totalDownloads}
          subtext="Student downloads"
          accent="indigo"
        />
        <StatCard
          icon={FileText}
          label="Recently Uploaded"
          value={summary.recentlyUploaded}
          subtext="Uploaded in last 7 days"
          accent="amber"
        />
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Upload Material Section */}
      {showCreateForm ? (
        <SectionCard
          title="Upload Study Material"
          subtitle="Publish notes, question papers, syllabus, or reference links for your assigned classes"
          action={
            <button
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setError("");
                setFileError("");
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close form"
            >
              <X className="h-5 w-5" />
            </button>
          }
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Assigned Class *
                </label>
                <select
                  value={formData.classKey}
                  onChange={(e) => handleClassSelection(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                >
                  <option value="">Select Assigned Class</option>
                  {assignedClasses.map((cls) => (
                    <option key={cls.classKey} value={cls.classKey}>
                      {cls.course} · Sec {cls.section} ({cls.academicYear}, Sem{" "}
                      {cls.semester})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Subject *
                </label>
                <select
                  value={formData.teacherAssignmentId}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      teacherAssignmentId: e.target.value,
                    }))
                  }
                  required
                  disabled={!formData.classKey}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5] disabled:bg-slate-50"
                >
                  <option value="">Select Subject</option>
                  {(selectedClassGroup?.subjects || []).map((s) => (
                    <option
                      key={s.teacherAssignmentId}
                      value={s.teacherAssignmentId}
                    >
                      {s.subject}{" "}
                      {s.resolvedSubject?.code ? `(${s.resolvedSubject.code})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Material Title *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g., Unit 1 – Introduction to Data Mining"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Material Type *
                </label>
                <select
                  value={formData.materialType}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      materialType: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                >
                  {MATERIAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  External Reference Link (Optional)
                </label>
                <input
                  type="url"
                  value={formData.externalLink}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      externalLink: e.target.value,
                    }))
                  }
                  placeholder="https://example.com/notes"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Upload Document / Presentation / Image (Max 20 MB)
                </label>
                <input
                  type="file"
                  onChange={handleFileChange}
                  accept=".pdf,.ppt,.pptx,.doc,.docx,.jpg,.jpeg,.png"
                  className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer"
                />
                {fileError ? (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">
                    {fileError}
                  </p>
                ) : null}
                {formData.file ? (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">
                    Selected: {formData.file.name} (
                    {formatFileSize(formData.file.size)})
                  </p>
                ) : null}
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Description / Topic Notes
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Overview, chapter coverage, or reading tips for students..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>
            </div>

            {uploading && uploadProgress > 0 ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-slate-600">
                  <span>Uploading study material...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-[#2160F5] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                disabled={uploading}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || !formData.teacherAssignmentId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Uploading..." : "Upload Material"}
              </button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      {/* Materials List & Management */}
      <SectionCard
        title="Study Materials Repository"
        subtitle="Manage lecture notes, enable AI indexing for students, and launch quiz/summary generation"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/teacher/dashboard/ai-learning")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
            >
              <BrainCircuit className="h-3.5 w-3.5" />
              AI Teaching Studio
            </button>

            {!demoMode ? (
              <button
                type="button"
                onClick={loadData}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setShowCreateForm((prev) => !prev);
                setError("");
                setSuccess("");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Upload Material
            </button>
          </div>
        }
      >
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Subjects</option>
              {distinctSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Types</option>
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
              placeholder="Search title, topic, or subject..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
            />
          </div>
        </div>

        {filteredMaterials.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Title & Type</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">AI Indexing</th>
                  <th className="px-4 py-3">Size / Link</th>
                  <th className="px-4 py-3">Downloads</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMaterials.map((m) => {
                  const Icon = getFileIcon(m.mimeType, m.materialType);
                  const isPreviewable = Boolean(
                    m.fileUrl &&
                      (m.mimeType?.includes("pdf") ||
                        m.mimeType?.includes("image"))
                  );
                  const ext = String(m.originalFileName || m.fileUrl || "")
                    .split(".")
                    .pop()
                    ?.toLowerCase();
                  const isAiSupported =
                    Boolean(m.fileUrl) && AI_INDEXABLE_EXTS.includes(ext);
                  const aiInfo = aiStatusMap[String(m._id)] || {
                    aiStatus: "Not Indexed",
                    learningDocumentId: null,
                  };

                  return (
                    <tr key={m._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2160F5]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 line-clamp-1">
                              {m.title}
                            </p>
                            <span className="text-[11px] font-medium text-slate-500">
                              {m.materialType}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {m.subjectName || "—"}
                        {m.subjectCode ? (
                          <span className="block text-[11px] text-slate-400">
                            {m.subjectCode}
                          </span>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600">
                        {m.course} · Sec {m.section}
                        <span className="block text-[11px] text-slate-400">
                          Sem {m.semester}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        {!isAiSupported ? (
                          <span className="text-[11px] text-slate-400">
                            PDF/DOCX/TXT only
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                AI_STATUS_CLASSES[aiInfo.aiStatus] ||
                                AI_STATUS_CLASSES["Not Indexed"]
                              }`}
                            >
                              {aiInfo.aiStatus}
                            </span>

                            {aiInfo.aiStatus === "Not Indexed" ? (
                              <button
                                type="button"
                                disabled={aiBusyId === m._id}
                                onClick={() => handleEnableAiIndex(m)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#2160F5] px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                              >
                                <Sparkles className="h-3 w-3" />
                                {aiBusyId === m._id
                                  ? "Indexing..."
                                  : "Enable AI"}
                              </button>
                            ) : null}

                            {aiInfo.aiStatus === "Failed" ? (
                              <button
                                type="button"
                                disabled={aiBusyId === m._id}
                                onClick={() =>
                                  handleRetryAiIndex(
                                    m,
                                    aiInfo.learningDocumentId
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-800 hover:bg-amber-200 cursor-pointer"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Retry AI
                              </button>
                            ) : null}

                            {aiInfo.aiStatus === "Ready" &&
                            aiInfo.learningDocumentId ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/teacher/dashboard/ai-learning?docId=${aiInfo.learningDocumentId}`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
                              >
                                <BrainCircuit className="h-3 w-3" />
                                Quiz / Summary
                              </button>
                            ) : null}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600">
                        {m.fileUrl ? (
                          <span>{formatFileSize(m.fileSize)}</span>
                        ) : m.externalLink ? (
                          <a
                            href={m.externalLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#2160F5] hover:underline"
                          >
                            Link <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs font-bold text-slate-800">
                        {m.downloadCount ?? 0}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isPreviewable ? (
                            <button
                              type="button"
                              onClick={() => handlePreview(m)}
                              title="Preview file"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-[#2160F5] cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          ) : null}

                          {m.fileUrl ? (
                            <button
                              type="button"
                              onClick={() => handleDownload(m)}
                              title="Download file"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            title="Edit details / Replace file"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            <Edit className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setDeleteModal({
                                open: true,
                                material: m,
                                deleting: false,
                              })
                            }
                            title="Delete material"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={FolderOpen}
            title="No Study Materials Found"
            description="Upload notes, assignments, or syllabus documents for your assigned classes above."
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

      {/* Edit / Replace Modal */}
      {editModal.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() =>
            !editModal.saving &&
            setEditModal({
              open: false,
              material: null,
              title: "",
              description: "",
              materialType: "Lecture Notes",
              externalLink: "",
              replaceFile: null,
              replaceProgress: 0,
              saving: false,
              fileError: "",
            })
          }
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Edit Study Material
              </h3>
              <button
                type="button"
                onClick={() =>
                  setEditModal({
                    open: false,
                    material: null,
                    title: "",
                    description: "",
                    materialType: "Lecture Notes",
                    externalLink: "",
                    replaceFile: null,
                    replaceProgress: 0,
                    saving: false,
                    fileError: "",
                  })
                }
                disabled={editModal.saving}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-6">
              {editModal.fileError ? (
                <p className="text-xs font-semibold text-rose-600">
                  {editModal.fileError}
                </p>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Title *
                </label>
                <input
                  type="text"
                  value={editModal.title}
                  onChange={(e) =>
                    setEditModal((p) => ({ ...p, title: e.target.value }))
                  }
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Material Type *
                </label>
                <select
                  value={editModal.materialType}
                  onChange={(e) =>
                    setEditModal((p) => ({
                      ...p,
                      materialType: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                >
                  {MATERIAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  External Reference Link
                </label>
                <input
                  type="url"
                  value={editModal.externalLink}
                  onChange={(e) =>
                    setEditModal((p) => ({
                      ...p,
                      externalLink: e.target.value,
                    }))
                  }
                  placeholder="https://example.com/notes"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Replace File (Optional · Max 20 MB)
                </label>
                <input
                  type="file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setEditModal((p) => ({ ...p, replaceFile: f || null }));
                  }}
                  accept=".pdf,.ppt,.pptx,.doc,.docx,.jpg,.jpeg,.png"
                  className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2.5 text-xs text-slate-700 cursor-pointer"
                />
                {editModal.replaceFile ? (
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    Replacement: {editModal.replaceFile.name} (
                    {formatFileSize(editModal.replaceFile.size)})
                  </p>
                ) : null}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editModal.description}
                  onChange={(e) =>
                    setEditModal((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 p-2.5 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditModal({
                      open: false,
                      material: null,
                      title: "",
                      description: "",
                      materialType: "Lecture Notes",
                      externalLink: "",
                      replaceFile: null,
                      replaceProgress: 0,
                      saving: false,
                      fileError: "",
                    })
                  }
                  disabled={editModal.saving}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editModal.saving}
                  className="rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {editModal.saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteModal.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() =>
            !deleteModal.deleting &&
            setDeleteModal({ open: false, material: null, deleting: false })
          }
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">
              Delete Study Material
            </h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to permanently delete{" "}
              <strong>"{deleteModal.material?.title}"</strong>? The file will be
              removed from the server and will no longer be accessible to students.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleteModal.deleting}
                onClick={() =>
                  setDeleteModal({
                    open: false,
                    material: null,
                    deleting: false,
                  })
                }
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteModal.deleting}
                onClick={handleDelete}
                className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleteModal.deleting ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TeacherStudyMaterials;