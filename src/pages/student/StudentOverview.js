import { useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  BookOpen,
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  Clock,
  GraduationCap,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/StateViews";

function StudentOverview() {
  const {
    student,
    demoMode,
    selectedSubjectCount,
    assignments,
    results,
    attendanceRecords,
    attendanceSummary,
    timetable,
  } = useOutletContext();

  const firstName = student?.firstName || "Student";

  const attendanceMetrics = useMemo(() => {
    if (attendanceSummary && attendanceSummary.totalRecords > 0) {
      return {
        rate: Number(attendanceSummary.attendanceRate || 0),
        present: Number(attendanceSummary.present || 0),
        absent: Number(attendanceSummary.absent || 0),
        total: Number(attendanceSummary.totalRecords || 0),
      };
    }

    const total = attendanceRecords.length;
    const present = attendanceRecords.filter(
      (r) => String(r.status || "").toLowerCase() === "present"
    ).length;
    const absent = attendanceRecords.filter(
      (r) => String(r.status || "").toLowerCase() === "absent"
    ).length;
    const rate = total > 0 ? (present / total) * 100 : 0;

    return { rate, present, absent, total };
  }, [attendanceRecords, attendanceSummary]);

  const pendingAssignments = useMemo(
    () =>
      assignments.filter((a) => {
        const s = String(a.submissionStatus || "Not Submitted").toLowerCase();
        return s === "not submitted" || s === "pending";
      }),
    [assignments]
  );

  const avgScore = useMemo(() => {
    if (!results.length) return null;
    const total = results.reduce(
      (sum, r) => sum + Number(r.percentage || 0),
      0
    );
    return total / results.length;
  }, [results]);

  const approxCgpa = avgScore !== null ? (avgScore / 10).toFixed(2) : "0.00";

  const todayName = useMemo(
    () =>
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
      }),
    []
  );

  const todaysClasses = useMemo(() => {
    const todayMatches = timetable.filter(
      (item) => item.day?.toLowerCase() === todayName.toLowerCase()
    );
    return (todayMatches.length > 0 ? todayMatches : timetable).slice(0, 4);
  }, [timetable, todayName]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2160F5] to-[#3B76F6] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-50">
              <Sparkles className="h-3.5 w-3.5" />
              Student Overview
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {firstName}!
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-blue-100">
              Track your attendance, subjects, upcoming assignment deadlines, and AI academic insights in one place.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/student/dashboard/assignments"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#2160F5] shadow-xs transition hover:bg-blue-50"
              >
                <ClipboardList className="h-4 w-4" />
                View Assignments
              </Link>
              <Link
                to="/student/dashboard/ai-progress"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Sparkles className="h-4 w-4" />
                AI Progress Insights
              </Link>
            </div>
          </div>

          <div className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/15 md:flex">
            <GraduationCap className="h-11 w-11 text-white" />
          </div>
        </div>
      </div>

      {/* KPI Stat Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={CalendarCheck}
          label="Overall Attendance"
          value={`${attendanceMetrics.rate.toFixed(1)}%`}
          subtext={
            attendanceMetrics.total > 0
              ? `${attendanceMetrics.present} present of ${attendanceMetrics.total} sessions`
              : "No attendance recorded yet"
          }
          accent={attendanceMetrics.rate >= 75 ? "emerald" : "amber"}
        />
        <StatCard
          icon={BookOpen}
          label="Enrolled Subjects"
          value={selectedSubjectCount}
          subtext={`Semester ${student?.semester || "—"}`}
          accent="blue"
        />
        <StatCard
          icon={ClipboardList}
          label="Pending Assignments"
          value={pendingAssignments.length}
          subtext={
            pendingAssignments.length > 0
              ? `${pendingAssignments.length} awaiting submission`
              : "All caught up!"
          }
          accent={pendingAssignments.length > 0 ? "amber" : "emerald"}
        />
        <StatCard
          icon={TrendingUp}
          label="Performance Index"
          value={approxCgpa}
          subtext={
            avgScore !== null
              ? `${avgScore.toFixed(1)}% average across ${results.length} assessments`
              : "No graded assessments yet"
          }
          accent="indigo"
        />
      </div>

      {/* Main Dashboard Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Attendance Overview */}
        <SectionCard
          title="Attendance Overview"
          subtitle="Recent attendance summary submitted by faculty"
          action={
            <Link
              to="/student/dashboard/attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">Attendance Rate</span>
              <span className="font-bold text-[#2160F5]">
                {attendanceMetrics.rate.toFixed(1)}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#2160F5] transition-all"
                style={{ width: `${Math.min(100, attendanceMetrics.rate)}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">Total</p>
                <p className="mt-0.5 text-lg font-bold text-slate-900">
                  {attendanceMetrics.total}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-3 text-center">
                <p className="text-xs text-emerald-700">Present</p>
                <p className="mt-0.5 text-lg font-bold text-emerald-700">
                  {attendanceMetrics.present}
                </p>
              </div>
              <div className="rounded-xl bg-rose-50/70 p-3 text-center">
                <p className="text-xs text-rose-700">Absent</p>
                <p className="mt-0.5 text-lg font-bold text-rose-700">
                  {attendanceMetrics.absent}
                </p>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Class Schedule */}
        <SectionCard
          title="Class Schedule"
          subtitle={
            demoMode
              ? `Sample schedule (${todayName})`
              : "Your upcoming class sessions"
          }
          action={
            <Link
              to="/student/dashboard/timetable"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              Full timetable <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {todaysClasses.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {todaysClasses.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.subject}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.teacher} · {item.room}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5]">
                      <Clock className="h-3.5 w-3.5" />
                      {item.time}
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {item.day}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Clock}
              title="No Timetable Published"
              description="Your institution has not published a live timetable endpoint yet. Open Timetable or enable Demo Preview to view a sample weekly schedule."
            />
          )}
        </SectionCard>

        {/* Assignments */}
        <SectionCard
          title="Recent Assignments"
          subtitle="Submission status and upcoming deadlines"
          action={
            <Link
              to="/student/dashboard/assignments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {assignments.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {assignments.slice(0, 4).map((item) => {
                const deadline = item.submissionDeadline || item.deadline;
                const statusLabel = item.submissionStatus || "Not Submitted";
                return (
                  <div
                    key={item._id || item.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/student/dashboard/assignments/${item._id || item.id}`}
                        className="block truncate text-sm font-semibold text-slate-900 hover:text-[#2160F5]"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.subject} · Due{" "}
                        {deadline
                          ? new Date(deadline).toLocaleDateString("en-IN")
                          : "Not specified"}
                      </p>
                    </div>
                    <StatusBadge label={statusLabel} />
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={ClipboardList}
              title="No Assignments Yet"
              description="Assignments assigned to your course and section will appear here."
            />
          )}
        </SectionCard>

        {/* Academic Results */}
        <SectionCard
          title="Recent Examination Results"
          subtitle="Evaluated submissions and scores"
          action={
            <Link
              to="/student/dashboard/examinations"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {results.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {results.slice(0, 4).map((result, idx) => (
                <div
                  key={result._id || idx}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {result.subject || "Assessment"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Score: {result.marksObtained ?? 0} /{" "}
                      {result.maxMarks ?? 100}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {result.grade ? (
                      <StatusBadge label={`Grade ${result.grade}`} variant="primary" />
                    ) : null}
                    <StatusBadge
                      label={`${Number(result.percentage || 0).toFixed(1)}%`}
                      variant="success"
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="No Results Published"
              description="Graded assignments and exam scores will appear here."
            />
          )}
        </SectionCard>
      </div>

      {/* Academic Profile Card */}
      <SectionCard
        title="Academic Profile"
        subtitle={student?.collegeName || "Institution details"}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Student ID</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {student?.studentId || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Course & Department</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {student?.course || "—"} · {student?.department || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Year / Semester / Section</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {student?.academicYear || "—"} · Sem {student?.semester || "—"} ·
              Sec {student?.section || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Email Address</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {student?.email || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Institution Code</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {student?.institutionCode || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Status</p>
            <div className="mt-1">
              <StatusBadge label={student?.status || "Active"} />
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

export default StudentOverview;