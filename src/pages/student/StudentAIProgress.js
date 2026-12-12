
import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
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
import PredictionExplanationPanel from "../../components/predictive/PredictionExplanationPanel";
import WhatIfSimulatorCard from "../../components/predictive/SimulatorCard";
import { getStudentIdentityId } from "../../services/studentService";
import analyticsService from "../../services/analyticsService";
import predictiveService from "../../services/predictiveService";

const SUPPORTIVE_STATUS_LABELS = {
  low: "On Track",
  moderate: "Growth Opportunity",
  medium: "Growth Opportunity",
  high: "Extra Support Recommended",
  insufficient_data: "Building Baseline",
};

function StudentAIProgress() {
  const outlet = useOutletContext() || {};
  const { student, demoMode } = outlet;

  const [analytics, setAnalytics] = useState(null);
  const [riskAssessment, setRiskAssessment] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [interventions, setInterventions] = useState([]);
  const [predView, setPredView] = useState(null);
  const [trendMode, setTrendMode] = useState("monthly");

  const [loading, setLoading] = useState(true);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [error, setError] = useState("");
  const [showPlan, setShowPlan] = useState(false);

  const studentId = getStudentIdentityId(student);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [analyticsRes, interventionsRes] = await Promise.all([
        analyticsService.getStudentMeAnalytics(),
        analyticsService.getInterventions("student"),
      ]);
      setAnalytics(analyticsRes.analytics);
      setRiskAssessment(analyticsRes.riskAssessment);
      setInterventions(interventionsRes.interventions || []);

      const mongoId = analyticsRes?.analytics?.studentInfo?._id || student?._id;
      if (mongoId) {
        const predRes = await predictiveService
          .getStudentPredictions("student", mongoId, false)
          .catch(() => null);
        setPredView(predRes);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load your academic progress."
      );
    } finally {
      setLoading(false);
    }
  }, [student?._id]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const handleGenerateStudyPlan = async () => {
    setGeneratingPlan(true);
    setError("");
    try {
      const res = await analyticsService.generateRecommendations("student");
      setRecommendations(res.recommendations);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to generate personalized study recommendations right now."
      );
    } finally {
      setGeneratingPlan(false);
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
          Back to AI Progress
        </button>
        <ImprovementPlan studentId={studentId} userRole="student" />
      </div>
    );
  }

  if (loading) {
    return (
      <LoadingState
        title="Analyzing Your Academic Progress"
        description="Retrieving your attendance, assignments, leave records, and subject performance from MongoDB..."
      />
    );
  }

  if (error && !analytics) {
    return (
      <ErrorState
        title="Unable to Load AI Progress"
        message={error}
        onRetry={loadProgress}
      />
    );
  }

  const att = analytics?.attendance || {};
  const acad = analytics?.academics || {};
  const asg = analytics?.assignments || {};
  const leaves = analytics?.leaves || {};
  const subjectPerf = analytics?.subjectWisePerformance || [];
  const mongoStudentId = analytics?.studentInfo?._id || student?._id || "";
  const supportStatus =
    SUPPORTIVE_STATUS_LABELS[riskAssessment?.riskLevel || "insufficient_data"] ||
    "On Track";

  const trendSeries =
    trendMode === "weekly"
      ? (att.weeklyTrend || []).map((w) => ({
          period: w.period,
          attendance: w.attendancePercentage,
        }))
      : (att.monthlyTrend || []).map((m) => {
          const perfMatch = (acad.monthlyTrend || []).find(
            (pm) => pm.period === m.period
          );
          return {
            period: m.period,
            attendance: m.attendancePercentage,
            performance: perfMatch ? perfMatch.averagePercentage : null,
          };
        });

  const subjectsToStrengthen = subjectPerf.filter(
    (s) =>
      (s.averageMarksPercentage !== null && s.averageMarksPercentage < 75) ||
      (s.attendancePercentage !== null && s.attendancePercentage < 80) ||
      s.assignmentsPending > 0
  );

  return (
    <div className="space-y-6">
      {demoMode && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          Live MongoDB data is displayed here so your study plan reflects your
          actual academic records.
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2160F5]">
            <Sparkles className="h-3 w-3" />
            Personalized Learning & Predictive Insights
          </span>
          <h2 className="mt-2 text-xl font-bold text-slate-900">Your Academic Progress</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Supportive insights across attendance, assignments, leave records,
            and ML academic forecasts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadProgress}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleGenerateStudyPlan}
            disabled={generatingPlan}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {generatingPlan ? "Generating Plan..." : "Generate Personalized Study Plan"}
          </button>
          <button
            type="button"
            onClick={() => setShowPlan(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Target className="h-4 w-4" />
            Collaborative Plan
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {acad.examModuleNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{acad.examModuleNotice}</span>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={CalendarDays}
          label="Attendance"
          value={att.hasData ? `${att.effectivePercentage}%` : "No Records"}
          subtext={
            att.hasData
              ? `Raw: ${att.rawPercentage}% · Approved leaves: ${leaves.approvedDays || 0} day(s)`
              : "Awaiting attendance sessions"
          }
          accent="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Academic Average"
          value={acad.hasData ? `${acad.averagePercentage}%` : "No Marks Yet"}
          subtext={acad.hasData ? `Trend: ${acad.improvementTrend}` : "Evaluations will appear here"}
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
          icon={Target}
          label="Progress Standing"
          value={supportStatus}
          subtext="Support-focused guidance"
          accent={
            riskAssessment?.riskLevel === "high"
              ? "amber"
              : riskAssessment?.riskLevel === "moderate"
              ? "amber"
              : "emerald"
          }
        />
      </div>

      {/* Phase 6: Predictive Forecast & What-If Simulator */}
      {predView && (
        <div className="space-y-4">
          <PredictionExplanationPanel
            predictions={predView.predictions}
            guidance={predView.guidance}
            title="Your Predicted Academic Forecast"
          />
          {mongoStudentId && !predView.fallbackUsed && (
            <WhatIfSimulatorCard role="student" studentId={mongoStudentId} />
          )}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Weekly & Monthly Progress Trends"
          action={
            <div className="flex gap-1.5">
              {["monthly", "weekly"].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTrendMode(m)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    trendMode === m ? "bg-[#2160F5] text-white" : "border border-slate-200 text-slate-600"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          }
        >
          {trendSeries.length > 0 ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <LineChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="attendance" name="Attendance (%)" stroke="#2160F5" strokeWidth={2} />
                  {trendMode === "monthly" && (
                    <Line type="monotone" dataKey="performance" name="Academic Avg (%)" stroke="#10b981" strokeWidth={2} connectNulls />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="No Trend Data Yet"
              description="Weekly and monthly charts will populate as classes and evaluations accumulate."
            />
          )}
        </SectionCard>

        <SectionCard title="Subject-wise Performance">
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
                  <Bar dataKey="attendance" name="Attendance (%)" fill="#2160F5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="marks" name="Marks Avg (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={BookOpen}
              title="No Subject Analytics Yet"
              description="Enroll in subjects and complete assignments to see subject-level breakdowns."
            />
          )}
        </SectionCard>
      </div>

      {/* Upcoming Tasks & Focus Subjects */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Upcoming & Pending Assignments">
          {asg.pendingList?.length > 0 ? (
            <div className="space-y-2.5">
              {asg.pendingList.map((task) => (
                <div
                  key={task._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">{task.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {task.subject} · Due: {new Date(task.submissionDeadline).toLocaleDateString()}
                    </p>
                  </div>
                  <StatusBadge label={task.isOverdue ? "Needs Attention" : "Upcoming"} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={CheckCircle2} title="All Caught Up" description="You have no pending assignments right now." />
          )}
        </SectionCard>

        <SectionCard title="Focus Areas for Growth">
          {subjectsToStrengthen.length > 0 ? (
            <div className="space-y-2.5">
              {subjectsToStrengthen.map((subj) => (
                <div key={subj.subject} className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5">
                  <p className="text-xs font-bold text-slate-900">{subj.subject}</p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {subj.attendancePercentage !== null ? `Attendance: ${subj.attendancePercentage}% · ` : ""}
                    {subj.averageMarksPercentage !== null ? `Marks Avg: ${subj.averageMarksPercentage}% · ` : ""}
                    Pending tasks: {subj.assignmentsPending}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={CheckCircle2} title="Steady Progress Across Subjects" description="Keep up your regular study routine and class attendance." />
          )}
        </SectionCard>
      </div>

      {/* Suggested Study Materials from RAG AI Learning Assistant */}
      {predView?.suggestedStudyMaterials?.length > 0 && (
        <SectionCard
          title="Suggested Study Materials (AI Learning Assistant)"
          action={
            <Link
              to="/student/dashboard/ai-learning"
              className="text-xs font-semibold text-[#2160F5] hover:underline"
            >
              Open AI Learning Assistant →
            </Link>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {predView.suggestedStudyMaterials.map((doc) => (
              <div key={doc._id} className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#2160F5]" />
                <div>
                  <p className="text-xs font-bold text-slate-900">{doc.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {doc.subjectName || "Course Material"} · {doc.fileType?.toUpperCase()}
                    {doc.totalPages ? ` · ${doc.totalPages} pages` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Generated Personalized Study Plan & Weekly Goals */}
      {recommendations && (
        <SectionCard title="Your Personalized Study Plan & Weekly Goals" subtitle={`Generated via ${recommendations.source}`}>
          <div className="space-y-4">
            <p className="rounded-xl bg-blue-50/70 p-4 text-xs leading-relaxed text-slate-700">
              {recommendations.performanceSummary}
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-2 text-xs font-bold text-slate-900">Weekly Improvement Goals</h4>
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                  {(recommendations.weeklyGoals || []).map((goal, idx) => (<li key={idx}>{goal}</li>))}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-2 text-xs font-bold text-slate-900">Recommended Study Schedule</h4>
                <div className="space-y-2">
                  {(recommendations.personalizedStudyPlan || []).map((step, idx) => (
                    <div key={idx} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                      <span className="font-bold text-[#2160F5]">{step.dayBlock} ({step.focus}):</span>{" "}
                      <span className="text-slate-700">{step.activity}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-2 text-xs font-bold text-slate-900">Attendance Tips</h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {(recommendations.attendanceSuggestions || []).map((tip, idx) => (<li key={idx}>{tip}</li>))}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <h4 className="mb-2 text-xs font-bold text-slate-900">Assignment Strategies</h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {(recommendations.assignmentStrategies || []).map((tip, idx) => (<li key={idx}>{tip}</li>))}
                </ul>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Faculty Support Plans */}
      {interventions.length > 0 && (
        <SectionCard title="Faculty Support Plans">
          <div className="space-y-3">
            {interventions.map((iv) => (
              <div key={iv._id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-slate-900">
                    {iv.subjectName} — {iv.teacher ? `${iv.teacher.firstName} ${iv.teacher.lastName}` : "Faculty"}
                  </strong>
                  <StatusBadge label={iv.status} />
                </div>
                <p className="mt-1.5 text-xs text-slate-700">{iv.identifiedConcern}</p>
                {iv.followUpDate && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    Next check-in: {new Date(iv.followUpDate).toLocaleDateString()}
                  </p>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

export default StudentAIProgress;