import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";

import ImprovementPlan from "../../components/ImprovementPlan";
import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, {
  getStudentIdentityId,
} from "../../services/studentService";
import { getDemoProgressSummary } from "../../services/aiService";

function StudentAIProgress() {
  const { student, demoMode } = useOutletContext();

  const [summary, setSummary] = useState(null);
  const [isFallbackDemo, setIsFallbackDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showPlan, setShowPlan] = useState(false);

  const studentId = getStudentIdentityId(student) || "demo-1";
  const studentName =
    [student?.firstName, student?.lastName].filter(Boolean).join(" ") ||
    "Rahul Sharma";

  const fetchSummary = useCallback(async () => {
    if (demoMode) {
      setSummary(getDemoProgressSummary(studentName));
      setIsFallbackDemo(true);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      setIsFallbackDemo(false);

      const data = await studentService.getAIAnalytics(studentId);
      if (data?.success && (data.summary || data.parentSummary || data.rawData)) {
        setSummary(data.summary || data);
      } else if (data && (data.parentSummary || data.rawData)) {
        setSummary(data);
      } else {
        setSummary(getDemoProgressSummary(studentName));
        setIsFallbackDemo(true);
      }
    } catch (err) {
      if (err.response?.status === 404) {
        setSummary(getDemoProgressSummary(studentName));
        setIsFallbackDemo(true);
      } else {
        setError(
          err.response?.data?.message ||
            "Failed to load AI progress summary."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [demoMode, studentId, studentName]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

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
        <ImprovementPlan studentId={studentId} userRole="student" />
      </div>
    );
  }

  if (loading) {
    return (
      <LoadingState
        title="Analyzing Academic Progress"
        description="Computing attendance, assignment completion, and subject trends..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load AI Progress"
        message={error}
        onRetry={fetchSummary}
      />
    );
  }

  const parentSummary = summary?.parentSummary || {};
  const teacherSummary = summary?.teacherSummary || {};
  const rawData = summary?.rawData || {};
  const subjectEntries = Object.entries(rawData.subjectStats || {});

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2160F5]">
              <Sparkles className="h-3 w-3" />
              Rule-Based Analytics
            </span>
            {isFallbackDemo ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                Sample Preview Data
              </span>
            ) : null}
          </div>
          <h2 className="mt-2 text-xl font-bold text-slate-900">
            AI Progress Summary
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Weighted insights across attendance (40%), academic performance (35%), and assignment completion (25%).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowPlan(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Target className="h-4 w-4" />
            View Improvement Plan
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={CalendarDays}
          label="Attendance"
          value={parentSummary.overall?.attendance || "—"}
          subtext="Overall attendance rate"
          accent="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Academics"
          value={parentSummary.overall?.academics || "—"}
          subtext="Average academic performance"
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
          subtext="Weighted risk classification"
          accent={
            parentSummary.riskLevel === "high"
              ? "rose"
              : parentSummary.riskLevel === "medium"
              ? "amber"
              : "emerald"
          }
        />
      </div>

      {/* Strengths & Focus Areas */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <SectionCard title="Your Strengths">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <p className="text-sm leading-relaxed text-slate-600">
              {parentSummary.strengths ||
                "Consistent effort across all subjects. Keep up the good work!"}
            </p>
          </div>
        </SectionCard>

        <SectionCard title="Areas for Improvement">
          <div className="flex items-start gap-3">
            <Target className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm leading-relaxed text-slate-600">
              {parentSummary.areasForImprovement ||
                "No specific areas identified. Maintain current progress!"}
            </p>
          </div>
        </SectionCard>
      </div>

      {/* Subject Performance */}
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
                    style={{ width: `${Math.min(100, Number(data.avg || 0))}%` }}
                  />
                </div>
                {Array.isArray(data.percentages) && data.percentages.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {data.percentages.map((p, idx) => (
                      <span
                        key={idx}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {p}%
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={TrendingUp}
            title="No Subject Analytics Yet"
            description="Subject performance trends will appear here after assessments are graded."
          />
        )}
      </SectionCard>

      {/* Recommendations */}
      <SectionCard title="Recommended Next Actions">
        {parentSummary.recommendations?.length > 0 ? (
          <div className="space-y-3">
            {parentSummary.recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 sm:flex-row sm:items-center"
              >
                <p className="text-sm text-slate-700">{rec.action}</p>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge label={rec.priority || "medium"} />
                  <StatusBadge
                    label={rec.responsible || "student"}
                    variant="primary"
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CheckCircle2}
            title="No Action Items Needed"
            description="You are currently on track across all monitored indicators."
          />
        )}
      </SectionCard>

      {/* Academic Planning Summary */}
      <SectionCard
        title="Academic Trend Summary"
        subtitle="Signals shared with teachers and parents"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Attendance Trend</p>
            <p className="mt-1 text-sm font-semibold capitalize text-slate-900">
              {teacherSummary.attendanceTrend || "good"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Performance Trend</p>
            <p className="mt-1 text-sm font-semibold capitalize text-slate-900">
              {teacherSummary.performanceTrend || "stable"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Intervention Needed</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {teacherSummary.interventionNeeded ? "Yes — Support Active" : "No — On Track"}
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

export default StudentAIProgress;