import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FileText,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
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
import teacherService, { extractArray } from "../../services/teacherService";
import {
  DEMO_TEACHER_ASSIGNED_CLASSES,
  DEMO_TEACHER_ASSIGNMENTS,
  DEMO_TEACHER_STUDENTS,
} from "../../data/demo/teacherDemoData";

const buildClassKey = (cls) =>
  `${cls.course}::${cls.section}::${cls.academicYear}::${cls.semester}`;

function TeacherAssignments() {
  const { demoMode, refreshSummary } = useOutletContext();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [assignments, setAssignments] = useState([]);
  const [assignedClasses, setAssignedClasses] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    subject: "",
    maxMarks: 100,
    deadline: "",
    instructions: "",
    classKey: "",
  });

  // Roster modal state
  const [rosterModal, setRosterModal] = useState({
    open: false,
    title: "",
    loading: false,
    students: [],
  });

  const loadData = useCallback(async () => {
    const [assignmentsRes, classesRes] = await Promise.all([
      teacherService.getTeacherAssignments(),
      teacherService.getAssignedClassesGrouped(),
    ]);
    return {
      assignments: assignmentsRes?.success
        ? extractArray(assignmentsRes, "assignments")
        : [],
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
      setAssignedClasses(result.classes);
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

  const activeAssignments = demoMode ? DEMO_TEACHER_ASSIGNMENTS : assignments;
  const activeClasses = demoMode ? demoGroupedClasses : assignedClasses;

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
        course: selectedClass.course,
        section: selectedClass.section,
        academicYear: selectedClass.academicYear,
        semester: selectedClass.semester,
        department: selectedClass.department,
        institutionCode: selectedClass.institutionCode,
      };

      const res = await teacherService.createAssignment(payload);
      if (res?.success && res?.assignment) {
        setAssignments((prev) => [res.assignment, ...prev]);
        setShowCreateForm(false);
        setFormData({
          title: "",
          description: "",
          subject: "",
          maxMarks: 100,
          deadline: "",
          instructions: "",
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
      setRosterModal({
        open: true,
        title: assignment.title,
        loading: false,
        students: DEMO_TEACHER_STUDENTS,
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
      const res = await teacherService.getAssignmentStudents(assignment._id);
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

  const filteredAssignments = useMemo(
    () =>
      activeAssignments.filter((a) => {
        const matchesStatus =
          statusFilter === "all" ||
          String(a.status || "").toLowerCase() === statusFilter;
        const matchesSearch = `${a.title || ""} ${a.subject || ""}`
          .toLowerCase()
          .includes(search.toLowerCase());
        return matchesStatus && matchesSearch;
      }),
    [activeAssignments, search, statusFilter]
  );

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Assignments"
        description="Fetching your published assignments and assigned classes..."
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FileText}
          label="Total Assignments"
          value={activeAssignments.length}
          subtext="Published coursework"
          accent="blue"
        />
        <StatCard
          icon={ClipboardList}
          label="Active"
          value={
            activeAssignments.filter((a) => a.status === "Active").length
          }
          subtext="Open for students"
          accent="emerald"
        />
        <StatCard
          icon={CheckCircle2}
          label="Reviewed"
          value={
            activeAssignments.filter((a) => a.status === "Reviewed").length
          }
          subtext="Completed review"
          accent="indigo"
        />
        <StatCard
          icon={GraduationCap}
          label="Assigned Classes"
          value={activeClasses.length}
          subtext="Eligible class sections"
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
                        {cls.course} - Sec {cls.section} ({cls.academicYear},
                        Sem {cls.semester})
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
                      setFormData((p) => ({ ...p, maxMarks: e.target.value }))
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
                      setFormData((p) => ({ ...p, deadline: e.target.value }))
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
        subtitle="Create, filter, and inspect eligible students for each assignment"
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
            {["all", "active", "reviewed"].map((status) => (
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
            <table className="w-full min-w-[750px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Class / Section</th>
                  <th className="px-4 py-3">Max Marks</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Students</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssignments.map((a) => (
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
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {a.submissionDeadline
                        ? new Date(a.submissionDeadline).toLocaleDateString(
                            "en-IN"
                          )
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={a.status || "Active"} />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleViewStudents(a)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
                      >
                        <Users className="h-3.5 w-3.5" />
                        Roster
                      </button>
                    </td>
                  </tr>
                ))}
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

      {/* Roster Modal */}
      {rosterModal.open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() =>
            setRosterModal({ open: false, title: "", loading: false, students: [] })
          }
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Eligible Students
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
                      className="flex items-center justify-between py-2.5 text-sm"
                    >
                      <span className="font-medium text-slate-900">
                        {st.firstName} {st.lastName}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {st.studentId}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-sm text-slate-500">
                  No active students found in this section.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TeacherAssignments;