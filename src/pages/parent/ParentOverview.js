import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  MessageSquare,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/StateViews";

function ParentOverview() {
  const {
    parent,
    student,
    demoMode,
    attendanceData,
    assignments,
    results,
    refreshSummary,
  } = useOutletContext();

  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (demoMode) return;
    setRefreshing(true);
    await refreshSummary?.();
    setRefreshing(false);
  };

  const summary = attendanceData?.summary || {};
  const records = attendanceData?.records || [];
  const attendanceRate = Number(summary.attendanceRate ?? 0);
  const presentCount = Number(summary.present ?? 0);
  const absentCount = Number(summary.absent ?? 0);
  const totalCount = Number(summary.total ?? records.length ?? 0);

  const avgScore =
    results.length > 0
      ? results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) /
        results.length
      : null;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2160F5] to-[#3B76F6] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-50">
              <Sparkles className="h-3.5 w-3.5" />
              Family Collaboration Portal
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome, {parent?.firstName || "Parent"}!
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-blue-100">
              {student
                ? `Monitoring ${student.firstName} ${student.lastName}'s attendance, coursework, and teacher updates.`
                : "Stay connected with your child's attendance, progress, and teachers."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/parent/dashboard/attendance"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#2160F5] shadow-xs transition hover:bg-blue-50"
              >
                <CalendarCheck className="h-4 w-4" />
                Attendance Details
              </Link>
              <Link
                to="/parent/dashboard/messages"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <MessageSquare className="h-4 w-4" />
                Message Teacher
              </Link>
            </div>
          </div>

          {!demoMode ? (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          ) : null}
        </div>
      </div>

      {student ? (
        <>
          {/* Linked Student Card */}
          <SectionCard
            title="Linked Student Profile"
            subtitle={
              student.collegeName ||
              `Institution: ${parent?.institutionCode || "—"}`
            }
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Student Name</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {student.firstName} {student.lastName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Student ID</p>
                <p className="mt-0.5 text-sm font-semibold text-[#2160F5]">
                  {student.studentId || "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Course & Department</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {student.course || "—"}
                  {student.department ? ` · ${student.department}` : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Semester / Section</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  Sem {student.semester || "—"} · Sec{" "}
                  {student.section || "—"}
                </p>
              </div>
            </div>
          </SectionCard>

          {/* KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={CalendarCheck}
              label="Attendance Rate"
              value={`${attendanceRate.toFixed(1)}%`}
              subtext={
                attendanceRate >= 75
                  ? "Good standing (≥ 75%)"
                  : totalCount > 0
                  ? "Needs attention (< 75%)"
                  : "No sessions recorded yet"
              }
              accent={attendanceRate >= 75 ? "emerald" : "amber"}
            />
            <StatCard
              icon={CheckCircle2}
              label="Days Present"
              value={presentCount}
              subtext={`Out of ${totalCount} recorded sessions`}
              accent="blue"
            />
            <StatCard
              icon={AlertCircle}
              label="Days Absent"
              value={absentCount}
              subtext="Missed sessions"
              accent={absentCount > 0 ? "rose" : "emerald"}
            />
            <StatCard
              icon={TrendingUp}
              label="Assessment Average"
              value={avgScore !== null ? `${avgScore.toFixed(1)}%` : "—"}
              subtext={
                results.length > 0
                  ? `${results.length} graded assessments`
                  : "Enable Demo Preview or check AI Progress"
              }
              accent="indigo"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Recent Attendance */}
            <SectionCard
              title="Recent Attendance"
              subtitle="Latest classroom attendance records"
              action={
                <Link
                  to="/parent/dashboard/attendance"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
                >
                  View all <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              }
            >
              {records.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {records.slice(0, 5).map((rec, idx) => (
                    <div
                      key={`${rec.date}-${rec.subject}-${idx}`}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {rec.subject || "Subject"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {rec.date
                            ? new Date(rec.date).toLocaleDateString("en-IN")
                            : "—"}
                          {rec.teacher && rec.teacher !== "N/A"
                            ? ` · ${rec.teacher}`
                            : ""}
                        </p>
                      </div>
                      <StatusBadge label={rec.status || "Unknown"} />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={CalendarCheck}
                  title="No Attendance Recorded Yet"
                  description="Attendance marked by your child's teachers will appear here."
                />
              )}
            </SectionCard>

            {/* Quick Collaboration & Assignments Snapshot */}
            <SectionCard
              title="Academic & AI Highlights"
              subtitle={
                demoMode
                  ? "Sample assignments & assessment scores"
                  : "Explore AI progress and teacher communication"
              }
              action={
                <Link
                  to="/parent/dashboard/ai-progress"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2160F5] hover:underline"
                >
                  AI Progress <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              }
            >
              {assignments.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {assignments.slice(0, 4).map((item) => (
                    <div
                      key={item._id || item.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.subject}
                        </p>
                      </div>
                      <StatusBadge
                        label={item.submissionStatus || "Not Submitted"}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <BookOpen className="h-4 w-4 text-[#2160F5]" />
                      Coursework & Results
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Review AI Progress insights, communicate with teachers, or toggle Demo Preview in the top bar to view full sample coursework.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/parent/dashboard/ai-progress"
                      className="rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Open AI Progress
                    </Link>
                    <Link
                      to="/parent/dashboard/meetings"
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      View Meetings
                    </Link>
                  </div>
                </div>
              )}
            </SectionCard>
          </div>
        </>
      ) : (
        <EmptyState
          icon={GraduationCap}
          title="No Linked Student Found"
          description="Your parent account is not linked to an active student record yet. Please contact your institution administrator."
        />
      )}
    </div>
  );
}

export default ParentOverview;