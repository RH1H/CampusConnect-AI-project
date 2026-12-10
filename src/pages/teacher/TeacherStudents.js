import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  GraduationCap,
  Mail,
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
import { DEMO_TEACHER_STUDENTS } from "../../data/demo/teacherDemoData";

function TeacherStudents() {
  const { teacher, demoMode } = useOutletContext();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const loadStudents = useCallback(async () => {
    const res = await teacherService.getStudents();
    return extractArray(res, "students");
  }, []);

  useEffect(() => {
    if (demoMode || !teacher) return;
    let cancelled = false;

    const run = async () => {
      try {
        const list = await loadStudents();
        if (!cancelled) {
          setStudents(list);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setStudents([]);
          setError(
            err.response?.data?.message ||
              "Failed to load student records."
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
  }, [demoMode, loadStudents, teacher]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const list = await loadStudents();
      setStudents(list);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh student records."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeStudents = demoMode ? DEMO_TEACHER_STUDENTS : students;

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeStudents;

    return activeStudents.filter((student) => {
      const name =
        student.name ||
        `${student.firstName || ""} ${student.lastName || ""}`.trim();
      return (
        name.toLowerCase().includes(q) ||
        String(student.studentId || "").toLowerCase().includes(q) ||
        String(student.email || "").toLowerCase().includes(q) ||
        String(student.section || "").toLowerCase().includes(q) ||
        String(student.course || "").toLowerCase().includes(q)
      );
    });
  }, [activeStudents, search]);

  const getStudentName = (student) =>
    student.name ||
    `${student.firstName || ""} ${student.lastName || ""}`.trim() ||
    "Unknown Student";

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Student Records"
        description="Fetching students enrolled in your assigned classes..."
      />
    );
  }

  if (error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Students"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label="Total Assigned Students"
          value={activeStudents.length}
          subtext="Across your assigned subjects"
          accent="blue"
        />
        <StatCard
          icon={GraduationCap}
          label="Matching Search"
          value={filteredStudents.length}
          subtext="Displayed below"
          accent="indigo"
        />
        <StatCard
          icon={Users}
          label="Sections"
          value={
            new Set(
              activeStudents.map((s) => s.section).filter(Boolean)
            ).size || 0
          }
          subtext="Active class sections"
          accent="emerald"
        />
      </div>

      <SectionCard
        title="Students in Your Classes"
        subtitle="Student records connected to your teacher account"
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
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, ID, email, section..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
              />
            </div>
          </div>
        }
      >
        {filteredStudents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Section</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((student, index) => {
                  const fullName = getStudentName(student);
                  return (
                    <tr
                      key={student._id || student.id || index}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {index + 1}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                        {student.studentId || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#2160F5]">
                            {fullName.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-semibold text-slate-900">
                            {fullName}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          {student.email || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {student.className ||
                          student.class?.className ||
                          student.course ||
                          "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {student.section || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={student.status || "Active"}
                          variant="success"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={search ? Search : GraduationCap}
            title={search ? "No Matching Students" : "No Students Found"}
            description={
              search
                ? "Try searching with another student name, ID, or section."
                : "Students assigned to your classes will appear here."
            }
          />
        )}
      </SectionCard>
    </div>
  );
}

export default TeacherStudents;