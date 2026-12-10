import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  Megaphone,
  Sparkles,
  Users,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/StateViews";

function TeacherOverview() {
  const {
    teacher,
    demoMode,
    assignedClasses,
    students,
    assignments,
    assignmentSummary,
    announcements,
    timetable,
  } = useOutletContext();

  const [todayLabel] = useState(() =>
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
  );

  const [todayName] = useState(() =>
    new Date().toLocaleDateString("en-US", { weekday: "long" })
  );

  const firstName = teacher?.firstName || "Teacher";

  const activeAssignmentsCount = useMemo(
    () =>
      assignmentSummary?.activeAssignments ??
      assignments.filter(
        (a) => String(a.status || "").toLowerCase() === "active"
      ).length,
    [assignmentSummary, assignments]
  );

  const pendingEvaluationsCount = assignmentSummary?.pendingEvaluations ?? 0;
  const reviewedSubmissionsCount = assignmentSummary?.reviewedSubmissions ?? 0;

  const todaysSessions = useMemo(() => {
    if (timetable.length > 0) {
      const todayMatches = timetable.filter(
        (item) => item.day?.toLowerCase() === todayName.toLowerCase()
      );
      return (todayMatches.length > 0 ? todayMatches : timetable).slice(0, 4);
    }

    return assignedClasses.slice(0, 4).map((cls, idx) => ({
      id: cls._id || idx,
      subject: cls.subject,
      course: cls.course,
      section: cls.section,
      time: `${9 + idx}:00 AM`,
      room: "Assigned Classroom",
      day: "Scheduled",
    }));
  }, [assignedClasses, timetable, todayName]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2160F5] to-[#3B76F6] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-50">
              <CalendarDays className="h-3.5 w-3.5" />
              {todayLabel}
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {firstName}!
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-blue-100">
              Manage attendance, publish assignments, evaluate submissions, and monitor AI early-intervention insights.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/teacher/dashboard/attendance"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#2160F5] shadow-xs transition hover:bg-blue-50"
              >
                <ClipboardCheck className="h-4 w-4" />
                Mark Attendance
              </Link>
              <Link
                to="/teacher/dashboard/assignments"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <FileText className="h-4 w-4" />
                Review Submissions ({pendingEvaluationsCount})
              </Link>
              <Link
                to="/teacher/dashboard/ai-analytics"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Sparkles className="h-4 w-4" />
                AI Risk Analytics
              </Link>
            </div>
          </div>

          <div className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/15 md:flex">
            <GraduationCap className="h-11 w-11 text-white" />
          </div>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={BookOpen}
          label="Assigned Classes"
          value={assignedClasses.length}
          subtext="Active subject assignments"
          accent="blue"
        />
        <StatCard
          icon={Users}
          label="Total Students"
          value={students.length}
          subtext="Enrolled across your classes"
          accent="emerald"
        />
        <StatCard
          icon={FileText}
          label="Active Assignments"
          value={activeAssignmentsCount}
          subtext={`${pendingEvaluationsCount} pending review · ${reviewedSubmissionsCount} reviewed`}
          accent="amber"
        />
        <StatCard
          icon={BarChart3}
          label="Department"
          value={teacher?.department || "Faculty"}
          subtext={`ID: ${teacher?.teacherId || "—"}`}
          accent="indigo"
        />
      </div>

      {/* Panels Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Schedule */}
        <SectionCard
          title="Teaching Schedule"
          subtitle={
            demoMode
              ? `Sample classes (${todayName})`
              : "Derived from your active class assignments"
          }
          action={
            <Link
              to="/teacher/dashboard/timetable"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              Full timetable <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {todaysSessions.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {todaysSessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {session.subject}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {session.course} · Section {session.section} ·{" "}
                      {session.room}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5]">
                      <Clock className="h-3.5 w-3.5" />
                      {session.time}
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {session.day}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Clock}
              title="No Assigned Classes Yet"
              description="Your scheduled sessions will appear once an administrator assigns classes to your profile."
            />
          )}
        </SectionCard>

        {/* Recent Announcements */}
        <SectionCard
          title="Recent Announcements"
          subtitle="Updates shared with your students"
          action={
            <Link
              to="/teacher/dashboard/announcements"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              Manage <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {announcements.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {announcements.slice(0, 4).map((ann) => (
                <div
                  key={ann._id}
                  className="space-y-1 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {ann.title}
                    </p>
                    <span className="shrink-0 text-xs text-slate-400">
                      {ann.date
                        ? new Date(ann.date).toLocaleDateString("en-IN")
                        : ""}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-slate-500">
                    {ann.description}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Megaphone}
              title="No Announcements Yet"
              description="Create announcements for exam schedules, project deadlines, or class updates."
            />
          )}
        </SectionCard>

        {/* Recent Assignments */}
        <SectionCard
          title="Recent Assignments"
          subtitle="Submissions and evaluation progress"
          action={
            <Link
              to="/teacher/dashboard/assignments"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              Manage <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {assignments.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {assignments.slice(0, 4).map((item) => {
                const st = item.stats || {};
                const submitted =
                  st.submittedCount ?? item.submissionCount ?? 0;
                const reviewed = st.reviewedCount ?? item.reviewedCount ?? 0;
                return (
                  <div
                    key={item._id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.subject} · {item.course} Sec {item.section} ·{" "}
                        {submitted} submitted, {reviewed} reviewed
                      </p>
                    </div>
                    <StatusBadge label={item.status || "Active"} />
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={FileText}
              title="No Assignments Created"
              description="Publish your first assignment from the Assignments module."
            />
          )}
        </SectionCard>

        {/* Quick Class Roster */}
        <SectionCard
          title="Student Roster Snapshot"
          subtitle="Students enrolled in your assigned subjects"
          action={
            <Link
              to="/teacher/dashboard/students"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
            >
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          {students.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {students.slice(0, 4).map((student, idx) => (
                <div
                  key={student._id || idx}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {student.firstName} {student.lastName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {student.studentId} · {student.course} Sec{" "}
                      {student.section}
                    </p>
                  </div>
                  <StatusBadge
                    label={student.status || "Active"}
                    variant="success"
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title="No Students Assigned"
              description="Students enrolled in your assigned courses will appear here."
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

export default TeacherOverview;