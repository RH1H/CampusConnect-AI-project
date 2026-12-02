import { useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  FileText,
  MessageSquare,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";

import ImprovementPlan from "../../components/ImprovementPlan";
import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/StateViews";
import { getDemoProgressSummary } from "../../services/aiService";

function ParentAIProgress() {
  const navigate = useNavigate();
  const { student, attendanceData } = useOutletContext();

  const [showPlan, setShowPlan] = useState(false);
  const [activeTab, setActiveTab] = useState("summary");

  const childName = student
    ? `${student.firstName || ""} ${student.lastName || ""}`.trim()
    : "Rahul Sharma";

  const studentObjectId = student?._id || student?.id || "demo-student-1";

  const summary = useMemo(() => getDemoProgressSummary(childName), [childName]);

  const parentSummary = summary.parentSummary || {};
  const teacherSummary = summary.teacherSummary || {};
  const rawData = summary.rawData || {};

  const liveAttendanceRate = attendanceData?.summary?.attendanceRate;
  const attendanceDisplay =
    liveAttendanceRate !== undefined
      ? `${Number(liveAttendanceRate).toFixed(1)}%`
      : parentSummary.overall?.attendance || "—";
  const numericAttendance = parseFloat(attendanceDisplay) || 0;

  if (showPlan) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setShowPlan(false)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to AI Progress
        </button>
        <ImprovementPlan studentId={studentObjectId} userRole="parent" />
      </div>
    );
  }

  const tabs = [
    { id: "summary", label: "Overview" },
    { id: "subjects", label: "Subjects" },
    { id: "attendance", label: "Attendance" },
    { id: "assignments", label: "Assignments" },
    { id: "recommendations", label: "Recommendations" },
  ];

  const subjectEntries = Object.entries(rawData.subjectStats || {});

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2160F5]">
            <Sparkles className="h-3 w-3" />
            AI Progress Summary
          </span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">
            Progress Insights for {childName}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Attendance, subject trends, and collaborative action items
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPlan(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          <Target className="h-4 w-4" />
          View Improvement Plan
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === tab.id
                ? "bg-[#2160F5] text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "summary" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={CalendarDays}
              label="Attendance"
              value={attendanceDisplay}
              subtext="Overall attendance rate"
              accent="blue"
            />
            <StatCard
              icon={TrendingUp}
              label="Academics"
              value={parentSummary.overall?.academics || "—"}
              subtext="Average academic score"
              accent="emerald"
            />
            <StatCard
              icon={BookOpen}
              label="Assignments"
              value={parentSummary.overall?.assignments || "—"}
              subtext="Completion rate"
              accent="amber"
            />
            <StatCard
              icon={AlertTriangle}
              label="Risk Level"
              value={String(parentSummary.riskLevel || "low").toUpperCase()}
              subtext="AI risk assessment"
              accent={
                parentSummary.riskLevel === "high"
                  ? "rose"
                  : parentSummary.riskLevel === "medium"
                  ? "amber"
                  : "emerald"
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SectionCard title="Strengths">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <p className="text-sm leading-relaxed text-slate-600">
                  {parentSummary.strengths ||
                    "Consistent effort across core subjects."}
                </p>
              </div>
            </SectionCard>

            <SectionCard title="Areas for Improvement">
              <div className="flex items-start gap-3">
                <Target className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <p className="text-sm leading-relaxed text-slate-600">
                  {parentSummary.areasForImprovement ||
                    "Maintain steady study schedule."}
                </p>
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Quick Actions">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <button
                type="button"
                onClick={() => navigate("/parent/dashboard/messages")}
                className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-xs font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50 hover:text-[#2160F5] cursor-pointer"
              >
                <MessageSquare className="h-5 w-5 text-[#2160F5]" />
                Message Teacher
              </button>
              <button
                type="button"
                onClick={() => navigate("/parent/dashboard/meetings")}
                className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-xs font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50 hover:text-[#2160F5] cursor-pointer"
              >
                <CalendarDays className="h-5 w-5 text-[#2160F5]" />
                View Meetings
              </button>
              <button
                type="button"
                onClick={() => navigate("/parent/dashboard/reports")}
                className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-xs font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50 hover:text-[#2160F5] cursor-pointer"
              >
                <FileText className="h-5 w-5 text-[#2160F5]" />
                View Reports
              </button>
              <button
                type="button"
                onClick={() => setShowPlan(true)}
                className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-xs font-semibold text-slate-800 transition hover:border-blue-200 hover:bg-blue-50 hover:text-[#2160F5] cursor-pointer"
              >
                <Users className="h-5 w-5 text-[#2160F5]" />
                Improvement Plan
              </button>
            </div>
          </SectionCard>
        </div>
      ) : null}

      {activeTab === "subjects" ? (
        <SectionCard title="Subject-wise Performance">
          {subjectEntries.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {subjectEntries.map(([subject, data]) => (
                <div
                  key={subject}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {subject}
                    </h4>
                    <span className="text-sm font-bold text-[#2160F5]">
                      {Number(data.avg || 0).toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#2160F5]"
                      style={{
                        width: `${Math.min(100, Number(data.avg || 0))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={BookOpen}
              title="No Subject Data"
              description="Subject analytics will appear after assessments are graded."
            />
          )}
        </SectionCard>
      ) : null}

      {activeTab === "attendance" ? (
        <SectionCard title="Attendance Overview">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4 text-center">
              <p className="text-xs text-slate-500">Attendance Rate</p>
              <p className="mt-1 text-2xl font-bold text-[#2160F5]">
                {attendanceDisplay}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-4 text-center">
              <p className="text-xs text-emerald-700">Days Present</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {attendanceData?.summary?.present ?? "—"}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-4 text-center">
              <p className="text-xs text-rose-700">Days Absent</p>
              <p className="mt-1 text-2xl font-bold text-rose-700">
                {attendanceData?.summary?.absent ?? "—"}
              </p>
            </div>
          </div>
          <p className="mt-4 rounded-xl bg-blue-50 px-4 py-3 text-center text-xs font-semibold text-[#2160F5]">
            {numericAttendance >= 90
              ? "Excellent attendance record!"
              : numericAttendance >= 75
              ? "Good attendance — meets the 75% benchmark."
              : "Attendance is below 75%. Consider coordinating with faculty."}
          </p>
        </SectionCard>
      ) : null}

      {activeTab === "assignments" ? (
        <SectionCard title="Assignment Completion">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4 text-center">
              <p className="text-xs text-slate-500">Completion Rate</p>
              <p className="mt-1 text-2xl font-bold text-[#2160F5]">
                {rawData.assignmentStats?.completionRate
                  ? `${Number(rawData.assignmentStats.completionRate).toFixed(
                      0
                    )}%`
                  : parentSummary.overall?.assignments || "—"}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-4 text-center">
              <p className="text-xs text-emerald-700">Submitted</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {rawData.assignmentStats?.submitted ?? "—"}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/70 p-4 text-center">
              <p className="text-xs text-amber-700">Pending</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {rawData.assignmentStats?.pending ?? "—"}
              </p>
            </div>
          </div>
        </SectionCard>
      ) : null}

      {activeTab === "recommendations" ? (
        <SectionCard
          title="AI & Teacher Recommendations"
          subtitle={`Trend: ${teacherSummary.performanceTrend || "stable"}`}
        >
          {parentSummary.recommendations?.length > 0 ? (
            <div className="space-y-3">
              {parentSummary.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                >
                  <p className="text-sm text-slate-700">{rec.action}</p>
                  <div className="flex gap-2">
                    <StatusBadge label={rec.priority} />
                    <StatusBadge label={rec.responsible} variant="primary" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CheckCircle2}
              title="No Action Items Needed"
              description="Everything looks on track."
            />
          )}
        </SectionCard>
      ) : null}
    </div>
  );
}

export default ParentAIProgress;