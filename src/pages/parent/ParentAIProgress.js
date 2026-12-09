
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import ImprovementPlan from "../../components/ImprovementPlan";
import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import analyticsService from "../../services/analyticsService";

const SUPPORTIVE_LABELS = {
  low: "On Track",
  moderate: "Extra Guidance Helpful",
  medium: "Extra Guidance Helpful",
  high: "Support Recommended",
  insufficient_data: "Building Baseline",
};

function ParentAIProgress() {
  const navigate = useNavigate();
  const outlet = useOutletContext() || {};
  const { student } = outlet;

  const [analytics, setAnalytics] = useState(null);
  const [riskAssessment, setRiskAssessment] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [interventions, setInterventions] = useState([]);
  const [warnings, setWarnings] = useState([]);

  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showPlan, setShowPlan] = useState(false);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [requestingMeeting, setRequestingMeeting] = useState(false);
  const [meetingForm, setMeetingForm] = useState({
    meetingDate: "",
    meetingTime: "10:30",
    purpose: "academic_progress",
    additionalNotes: "",
  });

  const childObjectId =
    analytics?.studentInfo?._id || student?._id || student?.id || "";
  const childName =
    analytics?.studentInfo?.name ||
    (student ? `${student.firstName || ""} ${student.lastName || ""}`.trim() : "Your Child");

  const loadChildAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [childRes, interventionsRes, notifRes] = await Promise.all([
        analyticsService.getParentChildAnalytics(),
        analyticsService.getInterventions("parent"),
        analyticsService.getParentNotifications({ limit: 15 }),
      ]);

      setAnalytics(childRes.analytics);
      setRiskAssessment(childRes.riskAssessment);
      setInterventions(interventionsRes.interventions || []);

      const relevantWarnings = (notifRes.notifications || []).filter((n) =>
        ["early_warning", "intervention", "attendance"].includes(n.type)
      );
      setWarnings(relevantWarnings.slice(0, 5));
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load child performance insights."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChildAnalytics();
  }, [loadChildAnalytics]);

  const handleGenerateParentSummary = async () => {
    if (!childObjectId) return;
    setAiLoading(true);
    setError("");
    try {
      const res = await analyticsService.generateRecommendations(
        "parent",
        childObjectId
      );
      setRecommendations(res.recommendations);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to generate AI parent summary."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleRequestMeetingSubmit = async (e) => {
    e.preventDefault();
    if (!childObjectId) return;
    setRequestingMeeting(true);
    setError("");
    setNotice("");
    try {
      await analyticsService.requestParentMeeting(childObjectId, meetingForm);
      setNotice("Meeting request sent to your child's assigned teacher.");
      setShowMeetingModal(false);
      setMeetingForm({
        meetingDate: "",
        meetingTime: "10:30",
        purpose: "academic_progress",
        additionalNotes: "",
      });
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to submit meeting request."
      );
    } finally {
      setRequestingMeeting(false);
    }
  };

  if (showPlan) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setShowPlan(false)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Child Performance Insights
        </button>
        <ImprovementPlan studentId={childObjectId} userRole="parent" />
      </div>
    );
  }

  if (loading) {
    return (
      <LoadingState
        title="Loading Child Performance Insights"
        description="Retrieving verified attendance, assignment, and academic records..."
      />
    );
  }

  if (error && !analytics) {
    return (
      <ErrorState
        title="Unable to Load Performance Insights"
        message={error}
        onRetry={loadChildAnalytics}
      />
    );
  }

  const att = analytics?.attendance || {};
  const acad = analytics?.academics || {};
  const asg = analytics?.assignments || {};
  const leaves = analytics?.leaves || {};
  const subjectPerf = analytics?.subjectWisePerformance || [];

  const trendData = (att.monthlyTrend || []).map((m) => {
    const perfMatch = (acad.monthlyTrend || []).find(
      (pm) => pm.period === m.period
    );
    return {
      period: m.period,
      attendance: m.attendancePercentage,
      performance: perfMatch ? perfMatch.averagePercentage : null,
    };
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2160F5]">
            <Sparkles className="h-3 w-3" />
            Verified Child Insights
          </span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">
            Performance Insights for {childName}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Live attendance, subject progress, early warnings, and teacher
            support updates
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadChildAnalytics}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleGenerateParentSummary}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiLoading ? "Generating..." : "AI Summary"}
          </button>
          <button
            type="button"
            onClick={() => setShowMeetingModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <CalendarDays className="h-4 w-4" />
            Request Teacher Meeting
          </button>
          <button
            type="button"
            onClick={() => setShowPlan(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Target className="h-4 w-4" />
            Improvement Plan
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Early Warning Alerts */}
      {warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold text-amber-900">
            <Bell className="h-4 w-4" />
            Recent Early Warning & Support Notifications
          </div>
          <div className="space-y-1.5">
            {warnings.map((w) => (
              <div
                key={w._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 text-xs text-slate-700"
              >
                <span>
                  <strong>{w.title}:</strong> {w.message}
                </span>
                <span className="text-[11px] text-slate-400">
                  {new Date(w.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={CalendarDays}
          label="Attendance"
          value={att.hasData ? `${att.effectivePercentage}%` : "No Records"}
          subtext={
            att.hasData
              ? `Approved leaves: ${leaves.approvedDays || 0} day(s)`
              : "Awaiting attendance logs"
          }
          accent="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Academic Average"
          value={acad.hasData ? `${acad.averagePercentage}%` : "No Marks Yet"}
          subtext={
            acad.hasData ? `Trend: ${acad.improvementTrend}` : "No evaluations yet"
          }
          accent="emerald"
        />
        <StatCard
          icon={BookOpen}
          label="Assignment Completion"
          value={asg.hasData ? `${asg.completionRate}%` : "No Tasks Yet"}
          subtext={
            asg.hasData
              ? `${asg.submitted}/${asg.total} submitted · ${asg.pending} pending`
              : "No active assignments"
          }
          accent="amber"
        />
        <StatCard
          icon={AlertTriangle}
          label="Support Status"
          value={
            SUPPORTIVE_LABELS[riskAssessment?.riskLevel || "insufficient_data"]
          }
          subtext="Supportive guidance"
          accent={
            riskAssessment?.riskLevel === "high"
              ? "amber"
              : riskAssessment?.riskLevel === "moderate"
              ? "amber"
              : "emerald"
          }
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Subject-wise Attendance & Performance">
          {subjectPerf.length > 0 ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <BarChart
                  data={subjectPerf.map((s) => ({
                    subject: s.subject,
                    attendance: s.attendancePercentage ?? 0,
                    marks: s.averageMarksPercentage ?? 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="subject" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="attendance"
                    name="Attendance (%)"
                    fill="#2160F5"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="marks"
                    name="Marks Avg (%)"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={BookOpen}
              title="No Subject Data Yet"
              description="Subject attendance and marks will appear once recorded."
            />
          )}
        </SectionCard>

        <SectionCard title="Academic & Attendance Trends">
          {trendData.length > 0 ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="attendance"
                    name="Attendance (%)"
                    stroke="#2160F5"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="performance"
                    name="Academic Avg (%)"
                    stroke="#10b981"
                    strokeWidth={2}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="No Monthly Trends Yet"
              description="Trend charts will populate over the semester."
            />
          )}
        </SectionCard>
      </div>

      {/* AI Parent-Friendly Summary */}
      {recommendations ? (
        <SectionCard
          title="AI Parent Summary & Recommended Home Support"
          subtitle={`Generated via ${recommendations.source}`}
        >
          <div className="space-y-4">
            <p className="rounded-xl bg-blue-50/70 p-4 text-xs leading-relaxed text-slate-700">
              {recommendations.parentSummary}
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-2 text-xs font-bold text-slate-900">
                  Weekly Goals
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {(recommendations.weeklyGoals || []).map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-2 text-xs font-bold text-slate-900">
                  Assignment & Attendance Support Tips
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {[
                    ...(recommendations.attendanceSuggestions || []),
                    ...(recommendations.assignmentStrategies || []),
                  ].map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="Recommended Actions"
          action={
            <button
              type="button"
              onClick={() => navigate("/parent/dashboard/messages")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Message Teacher
            </button>
          }
        >
          {riskAssessment?.recommendations?.length > 0 ? (
            <div className="space-y-2.5">
              {riskAssessment.recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                >
                  <span className="text-slate-700">{rec.action}</span>
                  <div className="flex gap-1.5">
                    <StatusBadge label={rec.priority} />
                    <StatusBadge label={rec.responsible} variant="primary" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CheckCircle2}
              title="Click 'AI Summary' Above"
              description="Generate a personalized, parent-friendly summary based on your child's current records."
            />
          )}
        </SectionCard>
      )}

      {/* Active Teacher Interventions */}
      {interventions.length > 0 && (
        <SectionCard title="Active Academic Support Plans">
          <div className="space-y-3">
            {interventions.map((iv) => (
              <div
                key={iv._id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-slate-900">
                    {iv.subjectName} —{" "}
                    {iv.teacher
                      ? `${iv.teacher.firstName} ${iv.teacher.lastName}`
                      : "Faculty"}
                  </strong>
                  <StatusBadge label={iv.status} />
                </div>
                <p className="mt-1.5 text-xs text-slate-700">
                  {iv.identifiedConcern}
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Request Meeting Modal */}
      {showMeetingModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowMeetingModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Request Meeting with Teacher
              </h3>
              <button
                type="button"
                onClick={() => setShowMeetingModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRequestMeetingSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Preferred Date *
                </label>
                <input
                  type="date"
                  required
                  value={meetingForm.meetingDate}
                  onChange={(e) =>
                    setMeetingForm({
                      ...meetingForm,
                      meetingDate: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Preferred Time
                </label>
                <input
                  type="time"
                  value={meetingForm.meetingTime}
                  onChange={(e) =>
                    setMeetingForm({
                      ...meetingForm,
                      meetingTime: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Meeting Purpose
                </label>
                <select
                  value={meetingForm.purpose}
                  onChange={(e) =>
                    setMeetingForm({ ...meetingForm, purpose: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="academic_progress">Academic Progress</option>
                  <option value="parent_communication">
                    Parent-Teacher Check-in
                  </option>
                  <option value="career_guidance">Academic Guidance</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Notes for Teacher
                </label>
                <textarea
                  rows={3}
                  value={meetingForm.additionalNotes}
                  onChange={(e) =>
                    setMeetingForm({
                      ...meetingForm,
                      additionalNotes: e.target.value,
                    })
                  }
                  placeholder="Share topics you would like to discuss..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMeetingModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={requestingMeeting}
                  className="rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {requestingMeeting ? "Submitting..." : "Send Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ParentAIProgress;
