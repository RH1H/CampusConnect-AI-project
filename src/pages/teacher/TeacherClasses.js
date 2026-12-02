import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  BookOpen,
  GraduationCap,
  RefreshCw,
  Search,
  Users,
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
  DEMO_TEACHER_STUDENTS,
} from "../../data/demo/teacherDemoData";

const normalize = (value) => String(value ?? "").trim().toLowerCase();

function TeacherClasses() {
  const { teacher, demoMode } = useOutletContext();

  const [searchTerm, setSearchTerm] = useState("");
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    const [assignmentRes, studentRes] = await Promise.all([
      teacherService.getMyAssignedClasses(),
      teacherService.getStudents(),
    ]);

    if (!assignmentRes?.success) {
      throw new Error(
        assignmentRes?.message || "Unable to load assigned classes."
      );
    }
    if (!studentRes?.success) {
      throw new Error(
        studentRes?.message || "Unable to load assigned students."
      );
    }

    return {
      classes: extractArray(assignmentRes, "assignments"),
      students: extractArray(studentRes, "students"),
    };
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const result = await loadData();
        if (!cancelled) {
          setClasses(result.classes);
          setStudents(result.students);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setClasses([]);
          setStudents([]);
          setError(
            err.response?.data?.message ||
              err.message ||
              "Unable to load your classes."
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
      setClasses(result.classes);
      setStudents(result.students);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to refresh classes."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeClasses = demoMode ? DEMO_TEACHER_ASSIGNED_CLASSES : classes;
  const activeStudents = demoMode ? DEMO_TEACHER_STUDENTS : students;

  const getClassStudents = useCallback(
    (assignment) =>
      activeStudents.filter((student) => {
        const sameInstitution =
          normalize(student.institutionCode) ===
          normalize(assignment.institutionCode);
        const sameCourse =
          normalize(student.course) === normalize(assignment.course);
        const sameYear =
          normalize(student.academicYear) ===
          normalize(assignment.academicYear);
        const sameSemester =
          normalize(student.semester) === normalize(assignment.semester);
        const sameSection =
          normalize(student.section) === normalize(assignment.section);

        const assignedSubject = normalize(assignment.subject);
        const hasSubject = (
          student.enrolledSubjects ||
          student.selectedSubjects ||
          []
        ).some((sub) =>
          typeof sub === "string"
            ? normalize(sub) === assignedSubject
            : normalize(sub.name) === assignedSubject
        );

        return (
          sameInstitution &&
          sameCourse &&
          sameYear &&
          sameSemester &&
          sameSection &&
          hasSubject
        );
      }),
    [activeStudents]
  );

  const totalAssignedStudents = useMemo(
    () =>
      new Set(
        activeClasses.flatMap((assignment) =>
          getClassStudents(assignment).map((s) => s._id || s.id)
        )
      ).size,
    [activeClasses, getClassStudents]
  );

  const filteredClasses = useMemo(
    () =>
      activeClasses.filter((item) =>
        [
          item.course,
          item.department,
          item.section,
          item.subject,
          item.academicYear,
          item.semester,
        ]
          .join(" ")
          .toLowerCase()
          .includes(searchTerm.toLowerCase())
      ),
    [activeClasses, searchTerm]
  );

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Your Classes"
        description="Fetching assigned courses, sections, and enrolled student counts..."
      />
    );
  }

  if (error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Classes"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#2160F5] to-[#3B76F6] p-6 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-blue-100">
            Teaching Workspace
          </span>
          <h2 className="mt-1.5 text-2xl font-bold">My Classes</h2>
          <p className="mt-1 text-sm text-blue-100">
            View and manage the classes, sections, and subjects assigned to you.
          </p>
        </div>
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <BookOpen className="h-7 w-7 text-white" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={BookOpen}
          label="Total Classes"
          value={activeClasses.length}
          subtext="Active subject assignments"
          accent="blue"
        />
        <StatCard
          icon={Users}
          label="Assigned Students"
          value={totalAssignedStudents}
          subtext="Unique students enrolled"
          accent="emerald"
        />
        <StatCard
          icon={GraduationCap}
          label="Faculty"
          value={teacher?.firstName || "Teacher"}
          subtext={teacher?.department || "Department"}
          accent="indigo"
        />
      </div>

      <SectionCard
        title="Assigned Classes"
        subtitle="Classes connected to your teacher account"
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
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search classes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
              />
            </div>
          </div>
        }
      >
        {filteredClasses.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredClasses.map((item) => {
              const classStudents = getClassStudents(item);
              return (
                <div
                  key={item._id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-blue-200 hover:shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <StatusBadge label={item.status || "Active"} />
                  </div>

                  <h3 className="mt-4 text-base font-bold text-slate-900">
                    {item.subject || "Subject"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.course || "Course"} · Section {item.section || "N/A"} ·{" "}
                    {item.department || "Department"}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <span>Semester: {item.semester || "N/A"}</span>
                    <span>Year: {item.academicYear || "N/A"}</span>
                    <span>Section: {item.section || "N/A"}</span>
                    <span className="font-semibold text-[#2160F5]">
                      Students: {classStudents.length}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={searchTerm ? Search : BookOpen}
            title={
              searchTerm
                ? "No Matching Classes Found"
                : "No Classes Assigned Yet"
            }
            description={
              searchTerm
                ? "Try searching with a different course, department, or subject."
                : "Your assigned classes will appear here once an administrator assigns them."
            }
          />
        )}
      </SectionCard>
    </div>
  );
}

export default TeacherClasses;