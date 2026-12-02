import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Download,
  FileText,
  GraduationCap,
  Printer,
  RefreshCw,
  Search,
  TrendingUp,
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
  DEMO_TEACHER_RISK_ASSESSMENTS,
  DEMO_TEACHER_STUDENTS,
} from "../../data/demo/teacherDemoData";

function TeacherReports() {
  const { demoMode } = useOutletContext();

  const [students, setStudents] = useState([]);
  const [riskList, setRiskList] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);

  const loadData = useCallback(async () => {
    const [studentsRes, riskRes] = await Promise.allSettled([
      teacherService.getStudents(),
      teacherService.getRiskAssessments(),
    ]);

    if (studentsRes.status === "rejected") {
      throw studentsRes.reason;
    }

    return {
      students: extractArray(studentsRes.value, "students"),
      risks:
        riskRes.status === "fulfilled" && riskRes.value?.success
          ? riskRes.value.students || []
          : [],
    };
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const result = await loadData();
        if (!cancelled) {
          setStudents(result.students);
          setRiskList(result.risks);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load student reports."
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
      setStudents(result.students);
      setRiskList(result.risks);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh student reports."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeStudents = demoMode ? DEMO_TEACHER_STUDENTS : students;
  const activeRisks = demoMode ? DEMO_TEACHER_RISK_ASSESSMENTS : riskList;

  const riskByStudentId = useMemo(() => {
    const map = new Map();
    activeRisks.forEach((r) => {
      const key = r.student?.studentId || r.student?._id;
      if (key) map.set(String(key), r);
    });
    return map;
  }, [activeRisks]);

  const enrichedStudents = useMemo(
    () =>
      activeStudents.map((s) => {
        const risk =
          riskByStudentId.get(String(s.studentId)) ||
          riskByStudentId.get(String(s._id));
        return {
          ...s,
          attendanceRate:
            risk?.latestAttendancePercentage ?? s.attendanceRate ?? null,
          avgGrade: risk?.avgGrade ?? s.avgGrade ?? null,
          pendingAssignments:
            risk?.pendingAssignments ?? s.pendingAssignments ?? null,
          riskLevel: risk?.riskLevel || null,
          reasons: risk?.reasons || [],
        };
      }),
    [activeStudents, riskByStudentId]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return enrichedStudents;
    return enrichedStudents.filter((s) =>
      `${s.firstName || ""} ${s.lastName || ""} ${s.studentId || ""} ${
        s.course || ""
      } ${s.section || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [enrichedStudents, search]);

  const summary = useMemo(() => {
    const withAtt = enrichedStudents.filter(
      (s) => s.attendanceRate !== null && s.attendanceRate !== undefined
    );
    const withGrade = enrichedStudents.filter(
      (s) => s.avgGrade !== null && s.avgGrade !== undefined
    );
    const avgAtt = withAtt.length
      ? `${(
          withAtt.reduce((sum, s) => sum + Number(s.attendanceRate), 0) /
          withAtt.length
        ).toFixed(1)}%`
      : "—";
    const avgGrade = withGrade.length
      ? `${(
          withGrade.reduce((sum, s) => sum + Number(s.avgGrade), 0) /
          withGrade.length
        ).toFixed(1)}%`
      : "—";
    return {
      total: enrichedStudents.length,
      withSubjects: enrichedStudents.filter(
        (s) => (s.enrolledSubjects || s.selectedSubjects || []).length > 0
      ).length,
      avgAtt,
      avgGrade,
    };
  }, [enrichedStudents]);

  const exportCsv = () => {
    const headers = [
      "Student ID",
      "Name",
      "Course",
      "Section",
      "Attendance %",
      "Avg Grade %",
      "Risk Level",
    ];
    const rows = filteredStudents.map((s) => [
      s.studentId || "",
      `${s.firstName || ""} ${s.lastName || ""}`.trim(),
      s.course || "",
      s.section || "",
      s.attendanceRate ?? "",
      s.avgGrade ?? "",
      s.riskLevel || "",
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "teacher-student-reports.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Student Reports"
        description="Gathering academic performance and risk summaries..."
      />
    );
  }

  if (error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Reports"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total Students"
          value={summary.total}
          subtext="Assigned roster"
          accent="blue"
        />
        <StatCard
          icon={GraduationCap}
          label="Enrolled in Subjects"
          value={summary.withSubjects}
          subtext="Students with active subjects"
          accent="emerald"
        />
        <StatCard
          icon={TrendingUp}
          label="Avg Attendance"
          value={summary.avgAtt}
          subtext="From risk analytics"
          accent="indigo"
        />
        <StatCard
          icon={FileText}
          label="Avg Grade"
          value={summary.avgGrade}
          subtext="Evaluated coursework"
          accent="amber"
        />
      </div>

      <SectionCard
        title="Student Academic Reports"
        subtitle="Inspect individual performance, attendance, and risk indicators"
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
              onClick={exportCsv}
              disabled={filteredStudents.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      >
        <div className="mb-5 relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student name, ID, course..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
          />
        </div>

        {filteredStudents.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Avg Grade</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((s) => (
                  <tr key={s._id || s.studentId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {s.firstName} {s.lastName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {s.studentId}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {s.course} · Sec {s.section}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {s.attendanceRate !== null ? `${s.attendanceRate}%` : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {s.avgGrade !== null ? `${s.avgGrade}%` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {s.riskLevel ? (
                        <StatusBadge label={s.riskLevel} />
                      ) : (
                        <span className="text-xs text-slate-400">Not assessed</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedStudent(s)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        View Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={FileText}
            title="No Student Reports Found"
            description="Assigned student reports will appear here."
          />
        )}
      </SectionCard>

      {selectedStudent ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Academic Report: {selectedStudent.firstName}{" "}
                  {selectedStudent.lastName}
                </h3>
                <p className="text-xs text-slate-500">
                  ID: {selectedStudent.studentId} · {selectedStudent.course} Sec{" "}
                  {selectedStudent.section}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Attendance</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {selectedStudent.attendanceRate !== null
                      ? `${selectedStudent.attendanceRate}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Average Grade</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {selectedStudent.avgGrade !== null
                      ? `${selectedStudent.avgGrade}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Pending Assignments</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {selectedStudent.pendingAssignments ?? "—"}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Enrolled Subjects
                </h4>
                <div className="flex flex-wrap gap-2">
                  {(
                    selectedStudent.enrolledSubjects ||
                    selectedStudent.selectedSubjects ||
                    []
                  ).map((sub, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#2160F5]"
                    >
                      {sub.name || sub}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  AI Risk Factors
                </h4>
                {selectedStudent.reasons?.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-rose-700">
                    {selectedStudent.reasons.map((r, i) => (
                      <li key={i}>{r.description}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    No active risk factors recorded for this student.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TeacherReports;