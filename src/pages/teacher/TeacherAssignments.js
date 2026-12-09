import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  Send,
  Users,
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
import teacherService, {
  extractArray,
  parseBlobErrorMessage,
} from "../../services/teacherService";
import {
  DEMO_TEACHER_ASSIGNED_CLASSES,
  DEMO_TEACHER_ASSIGNMENTS,
  DEMO_TEACHER_STUDENTS,
  DEMO_TEACHER_SUBMISSIONS,
} from "../../data/demo/teacherDemoData";

const buildClassKey = (cls) =>
  `${cls.course}::${cls.section}::${cls.academicYear}::${cls.semester}`;

const calculateGradePreview = (marks, maxMarks) => {
  const m = Number(marks);
  const max = Number(maxMarks) || 100;
  if (!Number.isFinite(m) || m < 0 || m > max) return "—";
  const pct = (m / max) * 100;
  if (pct >= 90) return "A+";
  if (pct >= 85) return "A";
  if (pct >= 80) return "A-";
  if (pct >= 75) return "B+";
  if (pct >= 70) return "B";
  if (pct >= 65) return "B-";
  if (pct >= 60) return "C+";
  if (pct >= 55) return "C";
  if (pct >= 50) return "C-";
  return "F";
};

const SUBMISSION_FILTERS = [
  { key: "all", label: "All" },
  { key: "submitted", label: "Submitted" },
  { key: "not_submitted", label: "Not Submitted" },
  { key: "pending", label: "Pending Evaluation" },
  { key: "reviewed", label: "Reviewed" },
  { key: "late", label: "Late Submissions" },
];

function TeacherAssignments() {
  const { demoMode, refreshSummary } = useOutletContext();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [assignments, setAssignments] = useState([]);
  const [serverSummary, setServerSummary] = useState(null);
  const [assignedClasses, setAssignedClasses] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    subject: "",
    maxMarks: 100,
    deadline: "",
    instructions: "",
    allowResubmission: false,
    classKey: "",
  });

  // Roster modal state
  const [rosterModal, setRosterModal] = useState({
    open: false,
    title: "",
    loading: false,
    students: [],
  });

  // Submissions drill-down state
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [submissionStats, setSubmissionStats] = useState(null);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionFilter, setSubmissionFilter] = useState("all");
  const [submissionSearch, setSubmissionSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState("");

  // Evaluation modal state
  const [evalModal, setEvalModal] = useState({
    open: false,
    submission: null,
    marks: "",
    feedback: "",
    saving: false,
    error: "",
  });

  // Demo submissions local preview store (isolated from live DB)
  const [demoSubmissionsMap, setDemoSubmissionsMap] = useState(
    () => DEMO_TEACHER_SUBMISSIONS
  );

  const loadData = useCallback(async () => {
    const [assignmentsRes, classesRes] = await Promise.all([
      teacherService.getTeacherAssignments(),
      teacherService.getAssignedClassesGrouped(),
    ]);
    return {
      assignments: assignmentsRes?.success
        ? extractArray(assignmentsRes, "assignments")
        : [],
      summary: assignmentsRes?.summary || null,
      classes: classesRes?.success ? classesRes.classes || [] : [],
    };
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const result = await loadData();
        if (!cancelled) {
          setAssignments(result.assignments);
          setServerSummary(result.summary);
          setAssignedClasses(result.classes);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load assignments."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [demoMode, loadData]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadData();
      setAssignments(result.assignments);
      setServerSummary(result.summary);
      setAssignedClasses(result.classes);
      await refreshSummary?.();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh assignments."
      );
    } finally {
      setLoading(false);
    }
  };

  const demoGroupedClasses = useMemo(() => {
    const map = new Map();
    for (const c of DEMO_TEACHER_ASSIGNED_CLASSES) {
      const key = buildClassKey(c);
      if (!map.has(key)) {
        map.set(key, {
          course: c.course,
          section: c.section,
          academicYear: c.academicYear,
          semester: c.semester,
          department: c.department,
          institutionCode: c.institutionCode,
          subjects: [],
        });
      }
      map.get(key).subjects.push({ subject: c.subject });
    }
    return Array.from(map.values());
  }, []);

  const demoAssignmentsWithStats = useMemo(() => {
    return DEMO_TEACHER_ASSIGNMENTS.map((a) => {
      const rows = demoSubmissionsMap[a._id] || [];
      const submittedRows = rows.filter((r) => r.status !== "Not Submitted");
      const reviewedRows = submittedRows.filter((r) => r.status === "Reviewed");
      const pendingRows = submittedRows.filter((r) => r.status !== "Reviewed");
      const lateRows = submittedRows.filter(
        (r) => r.lateSubmission || r.status === "Late"
      );
      const gradedMarks = reviewedRows
        .map((r) => r.marks)
        .filter((m) => m !== null && m !== undefined);
      const avg =
        gradedMarks.length > 0
          ? Number(
              (
                gradedMarks.reduce((s, x) => s + Number(x), 0) /
                gradedMarks.length
              ).toFixed(2)
            )
          : null;

      return {
        ...a,
        stats: {
          totalEligible: Math.max(DEMO_TEACHER_STUDENTS.length, rows.length),
          submittedCount: submittedRows.length,
          notSubmittedCount: Math.max(
            0,
            DEMO_TEACHER_STUDENTS.length - submittedRows.length
          ),
          lateCount: lateRows.length,
          pendingEvaluationCount: pendingRows.length,
          reviewedCount: reviewedRows.length,
          averageMarks: avg,
        },
      };
    });
  }, [demoSubmissionsMap]);

  const activeAssignments = demoMode ? demoAssignmentsWithStats : assignments;
  const activeClasses = demoMode ? demoGroupedClasses : assignedClasses;

  const dashboardStats = useMemo(() => {
    if (!demoMode && serverSummary) {
      return serverSummary;
    }

    return activeAssignments.reduce(
      (acc, a) => {
        const st = a.stats || {};
        acc.totalAssignments += 1;
        if (String(a.status || "").toLowerCase() === "active") {
          acc.activeAssignments += 1;
        }
        acc.totalSubmissions += Number(
          st.submittedCount ?? a.submissionCount ?? 0
        );
        acc.pendingEvaluations += Number(
          st.pendingEvaluationCount ?? a.pendingEvaluationCount ?? 0
        );
        acc.reviewedSubmissions += Number(
          st.reviewedCount ?? a.reviewedCount ?? 0
        );
        return acc;
      },
      {
        totalAssignments: 0,
        activeAssignments: 0,
        totalSubmissions: 0,
        pendingEvaluations: 0,
        reviewedSubmissions: 0,
      }
    );
  }, [activeAssignments, demoMode, serverSummary]);

  const selectedClass = useMemo(
    () => activeClasses.find((c) => buildClassKey(c) === formData.classKey),
    [activeClasses, formData.classKey]
  );

  const handleClassChange = (value) => {
    const found = activeClasses.find((c) => buildClassKey(c) === value);
    setFormData((prev) => ({
      ...prev,
      classKey: value,
      subject: found?.subjects?.[0]?.subject || "",
    }));
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (
      !formData.title.trim() ||
      !formData.classKey ||
      !formData.subject ||
      !formData.deadline
    ) {
      setError("Title, class/section, subject, and deadline are required.");
      return;
    }

    if (!selectedClass) {
      setError("Please select a valid class and section.");
      return;
    }

    if (demoMode) {
      setShowCreateForm(false);
      setSuccess(
        `Demo Preview: "${formData.title.trim()}" validated (live creation is saved when Demo Preview is off).`
      );
      return;
    }

    try {
      setSaving(true);
      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        subject: formData.subject,
        maxMarks: Number(formData.maxMarks) || 100,
        submissionDeadline: new Date(formData.deadline),
        instructions: formData.instructions.trim(),
        allowResubmission: Boolean(formData.allowResubmission),
        course: selectedClass.course,
        section: selectedClass.section,
        academicYear: selectedClass.academicYear,
        semester: selectedClass.semester,
        department: selectedClass.department,
        institutionCode: selectedClass.institutionCode,
      };

      const res = await teacherService.createAssignment(payload);
      if (res?.success && res?.assignment) {
        const refreshed = await loadData();
        setAssignments(refreshed.assignments);
        setServerSummary(refreshed.summary);
        setShowCreateForm(false);
        setFormData({
          title: "",
          description: "",
          subject: "",
          maxMarks: 100,
          deadline: "",
          instructions: "",
          allowResubmission: false,
          classKey: "",
        });
        setSuccess("Assignment created successfully!");
        await refreshSummary?.();
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to create assignment."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleViewStudents = async (assignment) => {
    if (demoMode) {
      const demoRows = demoSubmissionsMap[assignment._id] || [];
      const subByStu = new Map(
        demoRows
          .filter((r) => r.status !== "Not Submitted")
          .map((r) => [String(r.student?._id), r])
      );
      setRosterModal({
        open: true,
        title: assignment.title,
        loading: false,
        students: DEMO_TEACHER_STUDENTS.map((st) => {
          const sub = subByStu.get(String(st._id));
          return {
            ...st,
            submissionStatus: sub?.status || "Not Submitted",
            marks: sub?.marks ?? null,
            grade: sub?.grade || null,
          };
        }),
      });
      return;
    }

    setRosterModal({
      open: true,
      title: assignment.title,
      loading: true,
      students: [],
    });

    try {
      const res = await teacherService.getAssignmentRoster(assignment._id);
      setRosterModal({
        open: true,
        title: assignment.title,
        loading: false,
        students: extractArray(res, "students"),
      });
    } catch {
      setRosterModal({
        open: true,
        title: assignment.title,
        loading: false,
        students: [],
      });
    }
  };

  const loadAssignmentSubmissions = useCallback(
    async (assignment) => {
      if (!assignment) return;

      if (demoMode) {
        const rows = demoSubmissionsMap[assignment._id] || [];
        setSubmissions(rows);
        setSubmissionStats(assignment.stats || null);
        return;
      }

      setSubmissionsLoading(true);
      setError("");
      try {
        const res = await teacherService.getAssignmentSubmissions(
          assignment._id
        );
        if (res?.success) {
          setSubmissions(res.submissions || []);
          setSubmissionStats(res.stats || null);
        }
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Failed to load assignment submissions."
        );
      } finally {
        setSubmissionsLoading(false);
      }
    },
    [demoMode, demoSubmissionsMap]
  );

  const handleOpenSubmissions = async (assignment) => {
    setSelectedAssignment(assignment);
    setSubmissionFilter("all");
    setSubmissionSearch("");
    setSuccess("");
    setError("");
    await loadAssignmentSubmissions(assignment);
  };

  const handleDownloadAttachment = async (sub) => {
    if (demoMode) {
      setSuccess(
        "Demo Preview: Live attachment downloads are enabled outside Demo Preview."
      );
      return;
    }
    try {
      setDownloadingId(sub._id);
      await teacherService.downloadSubmissionAttachment(
        sub._id,
        sub.attachmentName ||
          `submission-${sub.studentRegistrationId || "file"}`
      );
    } catch (err) {
      const msg = await parseBlobErrorMessage(
        err,
        "Unable to download student attachment."
      );
      setError(msg);
    } finally {
      setDownloadingId("");
    }
  };

  const openEvaluationModal = (sub) => {
    setEvalModal({
      open: true,
      submission: sub,
      marks:
        sub.marks !== null && sub.marks !== undefined ? String(sub.marks) : "",
      feedback: sub.feedback || sub.teacherRemarks || "",
      saving: false,
      error: "",
    });
  };

  const handleSaveEvaluation = async (e) => {
    e.preventDefault();
    const sub = evalModal.submission;
    if (!sub || !selectedAssignment) return;

    const maxMarks = Number(
      selectedAssignment.maxMarks || sub.maxMarks || 100
    );
    const numericMarks = Number(evalModal.marks);

    if (
      evalModal.marks === "" ||
      !Number.isFinite(numericMarks) ||
      numericMarks < 0 ||
      numericMarks > maxMarks
    ) {
      setEvalModal((prev) => ({
        ...prev,
        error: `Please enter valid marks between 0 and ${maxMarks}.`,
      }));
      return;
    }

    if (demoMode) {
      const nextGrade = calculateGradePreview(numericMarks, maxMarks);
      const updatedRows = (demoSubmissionsMap[selectedAssignment._id] || []).map(
        (item) =>
          item._id === sub._id
            ? {
                ...item,
                marks: numericMarks,
                grade: nextGrade,
                feedback: evalModal.feedback.trim(),
                teacherRemarks: evalModal.feedback.trim(),
                status: "Reviewed",
                evaluatedAt: new Date().toISOString(),
              }
            : item
      );
      setDemoSubmissionsMap((prev) => ({
        ...prev,
        [selectedAssignment._id]: updatedRows,
      }));
      setSubmissions(updatedRows);
      setEvalModal({
        open: false,
        submission: null,
        marks: "",
        feedback: "",
        saving: false,
        error: "",
      });
      setSuccess("Demo Preview: Evaluation updated in preview memory.");
      return;
    }

    try {
      setEvalModal((prev) => ({ ...prev, saving: true, error: "" }));
      const res = await teacherService.reviewSubmission(sub._id, {
        marks: numericMarks,
        feedback: evalModal.feedback.trim(),
      });

      if (!res?.success) {
        throw new Error(res?.message || "Failed to save evaluation.");
      }

      setEvalModal({
        open: false,
        submission: null,
        marks: "",
        feedback: "",
        saving: false,
        error: "",
      });
      setSuccess(
        `Evaluated ${sub.studentName || sub.studentRegistrationId}: ${numericMarks}/${maxMarks} (${res.submission?.grade || ""}).`
      );

      await Promise.all([
        loadAssignmentSubmissions(selectedAssignment),
        loadData().then((result) => {
          setAssignments(result.assignments);
          setServerSummary(result.summary);
        }),
        refreshSummary?.(),
      ]);
    } catch (err) {
      setEvalModal((prev) => ({
        ...prev,
        saving: false,
        error:
          err.response?.data?.message ||
          err.message ||
          "Failed to save evaluation.",
      }));
    }
  };

  const filteredAssignments = useMemo(
    () =>
      activeAssignments.filter((a) => {
        const matchesStatus =
          statusFilter === "all" ||
          String(a.status || "").toLowerCase() === statusFilter;
        const matchesSearch =
          `${a.title || ""} ${a.subject || ""} ${a.course || ""}`
            .toLowerCase()
            .includes(search.toLowerCase());
        return matchesStatus && matchesSearch;
      }),
    [activeAssignments, search, statusFilter]
  );

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      const statusLower = String(sub.status || "").toLowerCase();
      const isLate = Boolean(sub.lateSubmission) || statusLower === "late";

      const matchesFilter =
        submissionFilter === "all" ||
        (submissionFilter === "submitted" &&
          (statusLower === "submitted" ||
            statusLower === "late" ||
            statusLower === "reviewed")) ||
        (submissionFilter === "not_submitted" &&
          statusLower === "not submitted") ||
        (submissionFilter === "pending" &&
          (statusLower === "submitted" || statusLower === "late")) ||
        (submissionFilter === "reviewed" && statusLower === "reviewed") ||
        (submissionFilter === "late" && isLate);

      const q = submissionSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        `${sub.studentName || ""} ${sub.studentRegistrationId || ""} ${
          sub.submissionText || ""
        }`
          .toLowerCase()
          .includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [submissions, submissionFilter, submissionSearch]);

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Assignments"
        description="Fetching your published assignments, submission counts, and classes..."
      />
    );
  }

  if (error && activeAssignments.length === 0 && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Assignments"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Phase 4 Dashboard KPI Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          icon={FileText}
          label="Total Assignments"
          value={dashboardStats.totalAssignments}
          subtext="All published tasks"
          accent="blue"
        />
        <StatCard
          icon={ClipboardList}
          label="Active Assignments"
          value={dashboardStats.activeAssignments}
          subtext="Open coursework"
          accent="emerald"
        />
        <StatCard
          icon={Send}
          label="Total Submissions"
          value={dashboardStats.totalSubmissions}
          subtext="Student uploads"
          accent="indigo"
        />
        <StatCard
          icon={Clock}
          label="Pending Evaluations"
          value={dashboardStats.pendingEvaluations}
          subtext="Awaiting grading"
          accent="amber"
        />
        <StatCard
          icon={CheckCircle2}
          label="Reviewed Submissions"
          value={dashboardStats.reviewedSubmissions}
          subtext="Graded with feedback"
          accent="emerald"
        />
        <StatCard
          icon={GraduationCap}
          label="Assigned Classes"
          value={activeClasses.length}
          subtext="Eligible sections"
          accent="blue"
        />
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="text-emerald-700 hover:opacity-70 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-rose-700 hover:opacity-70 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Selected Assignment Submissions View */}
      {selectedAssignment ? (
        <SectionCard
          title={`Submissions · ${selectedAssignment.title}`}
          subtitle={`${selectedAssignment.subject} · ${selectedAssignment.course} Sec ${selectedAssignment.section} · Max Marks: ${selectedAssignment.maxMarks}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {!demoMode ? (
                <button
                  type="button"
                  onClick={() => loadAssignmentSubmissions(selectedAssignment)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setSelectedAssignment(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Assignments
              </button>
            </div>
          }
        >
          {submissionStats ? (
            <div className="mb-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-4 lg:grid-cols-7">
              <div>
                <p className="text-[11px] text-slate-500">Eligible</p>
                <p className="text-sm font-bold text-slate-900">
                  {submissionStats.totalEligible}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Submitted</p>
                <p className="text-sm font-bold text-[#2160F5]">
                  {submissionStats.submittedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Not Submitted</p>
                <p className="text-sm font-bold text-slate-700">
                  {submissionStats.notSubmittedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Late</p>
                <p className="text-sm font-bold text-amber-600">
                  {submissionStats.lateCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Pending Review</p>
                <p className="text-sm font-bold text-amber-600">
                  {submissionStats.pendingEvaluationCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Reviewed</p>
                <p className="text-sm font-bold text-emerald-700">
                  {submissionStats.reviewedCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Avg Marks</p>
                <p className="text-sm font-bold text-slate-900">
                  {submissionStats.averageMarks !== null
                    ? `${submissionStats.averageMarks} / ${selectedAssignment.maxMarks}`
                    : "—"}
                </p>
              </div>
            </div>
          ) : null}

          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {SUBMISSION_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setSubmissionFilter(f.key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    submissionFilter === f.key
                      ? "bg-[#2160F5] text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={submissionSearch}
                onChange={(e) => setSubmissionSearch(e.target.value)}
                placeholder="Search student name or ID..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
              />
            </div>
          </div>

          {submissionsLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading student submissions...
            </p>
          ) : filteredSubmissions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Reg. ID</th>
                    <th className="px-4 py-3">Submitted Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Submitted Work</th>
                    <th className="px-4 py-3">Attachment</th>
                    <th className="px-4 py-3">Marks</th>
                    <th className="px-4 py-3">Grade</th>
                    <th className="px-4 py-3">Feedback</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissions.map((sub) => {
                    const isPlaceholder =
                      sub.isPlaceholder || sub.status === "Not Submitted";
                    return (
                      <tr
                        key={sub._id}
                        className="hover:bg-slate-50/70 align-top"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {sub.studentName || "Student"}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                          {sub.studentRegistrationId || sub.studentId}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {sub.submittedAt
                            ? new Date(sub.submittedAt).toLocaleString(
                                "en-IN",
                                {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              )
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <StatusBadge label={sub.status || "Not Submitted"} />
                            {sub.lateSubmission && sub.status !== "Late" ? (
                              <StatusBadge label="Late" variant="warning" />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-[220px]">
                          {sub.submissionText ? (
                            <p className="line-clamp-2">{sub.submissionText}</p>
                          ) : (
                            <span className="text-slate-400">
                              {isPlaceholder ? "Not submitted" : "File only"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {sub.hasAttachment ? (
                            <button
                              type="button"
                              onClick={() => handleDownloadAttachment(sub)}
                              disabled={downloadingId === sub._id}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2160F5] hover:bg-blue-50 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              {downloadingId === sub._id
                                ? "Downloading..."
                                : "Download"}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {sub.marks !== null && sub.marks !== undefined
                            ? `${sub.marks} / ${
                                sub.maxMarks ?? selectedAssignment.maxMarks
                              }`
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {sub.grade ? (
                            <StatusBadge label={sub.grade} variant="success" />
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-[180px]">
                          {sub.feedback || sub.teacherRemarks ? (
                            <p className="line-clamp-2">
                              {sub.feedback || sub.teacherRemarks}
                            </p>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {!isPlaceholder ? (
                            <button
                              type="button"
                              onClick={() => openEvaluationModal(sub)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#2160F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5" />
                              {sub.status === "Reviewed"
                                ? "Update Evaluation"
                                : "Evaluate"}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Awaiting
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={ClipboardList}
              title="No Submissions Match Filter"
              description="Try switching the filter or check back when students submit their coursework."
            />
          )}
        </SectionCard>
      ) : (
        <>
          {showCreateForm ? (
            <SectionCard
              title="Create New Assignment"
              subtitle="Assign coursework to one of your assigned classes"
              action={
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  aria-label="Close form"
                >
                  <X className="h-5 w-5" />
                </button>
              }
            >
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Title *
                    </label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="Assignment title"
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Class & Section *
                    </label>
                    <select
                      value={formData.classKey}
                      onChange={(e) => handleClassChange(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                    >
                      <option value="">Select Class & Section</option>
                      {activeClasses.map((cls) => {
                        const key = buildClassKey(cls);
                        return (
                          <option key={key} value={key}>
                            {cls.course} - Sec {cls.section} ({cls.academicYear}
                            , Sem {cls.semester})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Subject *
                    </label>
                    <select
                      value={formData.subject}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, subject: e.target.value }))
                      }
                      required
                      disabled={!formData.classKey}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5] disabled:bg-slate-50"
                    >
                      <option value="">Select Subject</option>
                      {(selectedClass?.subjects || []).map((s) => (
                        <option key={s.subject} value={s.subject}>
                          {s.subject}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Max Marks
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={formData.maxMarks}
                        onChange={(e) =>
                          setFormData((p) => ({
                            ...p,
                            maxMarks: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Deadline *
                      </label>
                      <input
                        type="datetime-local"
                        value={formData.deadline}
                        onChange={(e) =>
                          setFormData((p) => ({
                            ...p,
                            deadline: e.target.value,
                          }))
                        }
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Description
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
                      placeholder="Brief overview of the assignment..."
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={formData.instructions}
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          instructions: e.target.value,
                        }))
                      }
                      placeholder="Submission format or guidelines for students..."
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.allowResubmission}
                        onChange={(e) =>
                          setFormData((p) => ({
                            ...p,
                            allowResubmission: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-[#2160F5]"
                      />
                      Allow resubmission before deadline (until evaluated)
                    </label>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !formData.classKey}
                    className="rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? "Creating..." : "Create Assignment"}
                  </button>
                </div>
              </form>
            </SectionCard>
          ) : null}

          <SectionCard
            title="Published Assignments"
            subtitle="Inspect eligible rosters, review student submissions, and assign marks & feedback"
            action={
              <div className="flex flex-wrap items-center gap-2">
                {!demoMode ? (
                  <button
                    type="button"
                    onClick={handleRefresh}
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
                  Create Assignment
                </button>
              </div>
            }
          >
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2">
                {["all", "active", "inactive", "archived"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                      statusFilter === status
                        ? "bg-[#2160F5] text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title or subject..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
                />
              </div>
            </div>

            {filteredAssignments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3">Assignment Title</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Class & Section</th>
                      <th className="px-4 py-3">Max Marks</th>
                      <th className="px-4 py-3">Deadline</th>
                      <th className="px-4 py-3">Eligible</th>
                      <th className="px-4 py-3">Submissions</th>
                      <th className="px-4 py-3">Reviewed</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssignments.map((a) => {
                      const st = a.stats || {};
                      const eligible =
                        st.totalEligible ?? a.eligibleCount ?? 0;
                      const submitted =
                        st.submittedCount ?? a.submissionCount ?? 0;
                      const reviewed = st.reviewedCount ?? a.reviewedCount ?? 0;
                      const pendingEval =
                        st.pendingEvaluationCount ??
                        a.pendingEvaluationCount ??
                        0;

                      return (
                        <tr key={a._id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {a.title}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            {a.subject}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {a.course} · Sec {a.section}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                            {a.maxMarks}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                            {a.submissionDeadline
                              ? new Date(
                                  a.submissionDeadline
                                ).toLocaleDateString("en-IN")
                              : "—"}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                            {eligible}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-[#2160F5]">
                            {submitted}
                            {pendingEval > 0 ? (
                              <span className="ml-1 text-[11px] font-medium text-amber-600">
                                ({pendingEval} pending)
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-emerald-700">
                            {reviewed}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge label={a.status || "Active"} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleViewStudents(a)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                              >
                                <Users className="h-3.5 w-3.5" />
                                View Roster
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenSubmissions(a)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#2160F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                View Submissions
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
                icon={GraduationCap}
                title="No Assignments Found"
                description="Create your first assignment above or adjust your search filter."
              />
            )}
          </SectionCard>
        </>
      )}

      {/* Roster Modal */}
      {rosterModal.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() =>
            setRosterModal({
              open: false,
              title: "",
              loading: false,
              students: [],
            })
          }
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Eligible Students Roster
                </h3>
                <p className="text-xs text-slate-500">{rosterModal.title}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRosterModal({
                    open: false,
                    title: "",
                    loading: false,
                    students: [],
                  })
                }
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-6">
              {rosterModal.loading ? (
                <p className="text-center text-sm text-slate-500">
                  Loading eligible students...
                </p>
              ) : rosterModal.students.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {rosterModal.students.map((st, idx) => (
                    <div
                      key={st._id || idx}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {st.firstName} {st.lastName}
                        </p>
                        <p className="text-xs text-slate-500">{st.studentId}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {st.marks !== null && st.marks !== undefined ? (
                          <span className="text-xs font-semibold text-emerald-700">
                            {st.marks} {st.grade ? `(${st.grade})` : ""}
                          </span>
                        ) : null}
                        <StatusBadge
                          label={st.submissionStatus || "Not Submitted"}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-sm text-slate-500">
                  No active eligible students found for this assignment.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Evaluation Modal */}
      {evalModal.open && evalModal.submission ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() =>
            !evalModal.saving &&
            setEvalModal({
              open: false,
              submission: null,
              marks: "",
              feedback: "",
              saving: false,
              error: "",
            })
          }
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Evaluate Submission
                </h3>
                <p className="text-xs text-slate-500">
                  {evalModal.submission.studentName} (
                  {evalModal.submission.studentRegistrationId}) ·{" "}
                  {selectedAssignment?.title}
                </p>
              </div>
              <button
                type="button"
                disabled={evalModal.saving}
                onClick={() =>
                  setEvalModal({
                    open: false,
                    submission: null,
                    marks: "",
                    feedback: "",
                    saving: false,
                    error: "",
                  })
                }
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvaluation} className="space-y-4 p-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Submitted:{" "}
                    {evalModal.submission.submittedAt
                      ? new Date(
                          evalModal.submission.submittedAt
                        ).toLocaleString("en-IN")
                      : "—"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge label={evalModal.submission.status} />
                    {evalModal.submission.lateSubmission ? (
                      <StatusBadge label="Late Submission" variant="warning" />
                    ) : null}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Student Response
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {evalModal.submission.submissionText ||
                      "No written response submitted."}
                  </p>
                </div>

                {evalModal.submission.hasAttachment ? (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadAttachment(evalModal.submission)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#2160F5] hover:bg-blue-50 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Attachment (
                      {evalModal.submission.attachmentName || "File"})
                    </button>
                  </div>
                ) : null}
              </div>

              {evalModal.error ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {evalModal.error}
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Obtained Marks (0 - {selectedAssignment?.maxMarks ?? 100}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={selectedAssignment?.maxMarks ?? 100}
                    step="0.5"
                    required
                    value={evalModal.marks}
                    onChange={(e) =>
                      setEvalModal((prev) => ({
                        ...prev,
                        marks: e.target.value,
                        error: "",
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Calculated Grade Preview
                  </label>
                  <div className="flex h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-emerald-700">
                    <Award className="h-4 w-4 text-[#2160F5]" />
                    <span>
                      {evalModal.marks !== ""
                        ? calculateGradePreview(
                            evalModal.marks,
                            selectedAssignment?.maxMarks ?? 100
                          )
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Teacher Feedback
                </label>
                <textarea
                  rows={4}
                  value={evalModal.feedback}
                  onChange={(e) =>
                    setEvalModal((prev) => ({
                      ...prev,
                      feedback: e.target.value,
                    }))
                  }
                  placeholder="Provide constructive feedback for the student..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={evalModal.saving}
                  onClick={() =>
                    setEvalModal({
                      open: false,
                      submission: null,
                      marks: "",
                      feedback: "",
                      saving: false,
                      error: "",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={evalModal.saving}
                  className="rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {evalModal.saving ? "Saving..." : "Save Evaluation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TeacherAssignments;