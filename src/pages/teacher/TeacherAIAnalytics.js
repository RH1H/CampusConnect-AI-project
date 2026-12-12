
import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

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
import analyticsService from "../../services/analyticsService";
import predictiveService from "../../services/predictiveService";

const RISK_BADGE_MAP = {
  high: "High Risk",
  moderate: "Moderate Risk",
  medium: "Moderate Risk",
  low: "Low Risk",
  insufficient_data: "Building Baseline",
};

const PIE_COLORS = {
  high: "#dc2626",
  moderate: "#f59e0b",
  low: "#16a34a",
  insufficient_data: "#94a3b8",
};

function TeacherAIAnalytics() {
  const outlet = useOutletContext() || {};
  const demoMode = Boolean(outlet.demoMode);

  const [activeTab, setActiveTab] = useState("students");
  const [studentsData, setStudentsData] = useState([]);
  const [assignedSubjects, setAssignedSubjects] = useState([]);
  const [summary, setSummary] = useState({
    totalStudents: 0,
    highRisk: 0,
    moderateRisk: 0,
    lowRisk: 0,
    insufficientData: 0,
    averageAttendance: 0,
    averageMarks: 0,
    averageAssignmentCompletion: 0,
  });
  const [interventions, setInterventions] = useState([]);

  // Predictive tab state
  const [assignmentsList, setAssignmentsList] = useState([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [classPredData, setClassPredData] = useState(null);
  const [predLoading, setPredLoading] = useState(false);
  const [simStudentId, setSimStudentId] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [riskFilter, setRiskFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Student Detail Modal State
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedStudentFull, setSelectedStudentFull] = useState(null);
  const [selectedStudentPredView, setSelectedStudentPredView] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRecommendations, setAiRecommendations] = useState(null);

  // Create Intervention Modal State
  const [showInterventionModal, setShowInterventionModal] = useState(false);
  const [savingIntervention, setSavingIntervention] = useState(false);
  const [interventionForm, setInterventionForm] = useState({
    studentId: "",
    studentLabel: "",
    subjectName: "",
    identifiedConcern: "",
    recommendedActions: "",
    teacherNotes: "",
    followUpDate: "",
  });

  // Update Intervention Modal State
  const [editingIntervention, setEditingIntervention] = useState(null);
  const [updateForm, setUpdateForm] = useState({
    status: "In Progress",
    teacherNotes: "",
    followUpDate: "",
    progressNote: "",
  });

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [analyticsRes, interventionsRes, assignRes] = await Promise.all([
        analyticsService.getTeacherStudentsAnalytics({
          riskCategory: riskFilter,
          subject: subjectFilter,
        }),
        analyticsService.getInterventions("teacher"),
        predictiveService.getTeacherAssignments().catch(() => ({ assignments: [] })),
      ]);

      const list = analyticsRes.students || [];
      setStudentsData(list);
      setAssignedSubjects(analyticsRes.assignedSubjects || []);
      if (analyticsRes.summary) setSummary(analyticsRes.summary);
      setInterventions(interventionsRes.interventions || []);

      const assigns = assignRes.assignments || [];
      setAssignmentsList(assigns);
      if (assigns.length > 0) {
        setSelectedAssignmentId((prev) => prev || assigns[0]._id);
      }
      if (list.length > 0) {
        setSimStudentId((prev) => prev || list[0].student._id);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load assigned student analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [riskFilter, subjectFilter]);

  const loadClassPredictions = useCallback(async (assignmentId) => {
    if (!assignmentId) return;
    setPredLoading(true);
    setError("");
    try {
      const res = await predictiveService.getClassPredictions(assignmentId);
      setClassPredData(res);
      if (res?.students?.length > 0) {
        setSimStudentId((prev) => prev || res.students[0].student._id);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load class predictions."
      );
    } finally {
      setPredLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    if (activeTab === "predictive" && selectedAssignmentId) {
      loadClassPredictions(selectedAssignmentId);
    }
  }, [activeTab, selectedAssignmentId, loadClassPredictions]);

  const handleOpenStudentDetail = async (row) => {
    setDetailLoading(true);
    setAiRecommendations(null);
    setSelectedStudentPredView(null);
    setSelectedStudentFull({
      analytics: null,
      riskAssessment: row.riskAssessment,
      student: row.student,
    });
    try {
      const [res, predRes] = await Promise.all([
        analyticsService.getStudentAnalyticsById("teacher", row.student._id),
        predictiveService
          .getStudentPredictions("teacher", row.student._id, false)
          .catch(() => null),
      ]);
      setSelectedStudentFull({
        analytics: res.analytics,
        riskAssessment: res.riskAssessment,
        student: res.analytics?.studentInfo || row.student,
      });
      setSelectedStudentPredView(predRes);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load student detail records."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleGenerateAI = async (studentObjectId) => {
    setAiLoading(true);
    setError("");
    try {
      const res = await analyticsService.generateRecommendations(
        "teacher",
        studentObjectId
      );
      setAiRecommendations(res.recommendations);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to generate AI recommendations."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuggestMlIntervention = async (studentId, subjectName = "") => {
    setError("");
    setNotice("");
    try {
      await predictiveService.createMlSuggestedIntervention({
        studentId,
        subjectName,
      });
      setNotice(
        "ML-suggested intervention created as 'Suggested'. Review, approve, or modify it in the Academic Interventions tab."
      );
      await loadAllData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to generate intervention suggestion."
      );
    }
  };

  const handleReviewIntervention = async (id, reviewStatus) => {
    setError("");
    setNotice("");
    try {
      await predictiveService.reviewIntervention(id, { reviewStatus });
      setNotice(`Intervention marked as ${reviewStatus}.`);
      await loadAllData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to review intervention."
      );
    }
  };

  const openCreateIntervention = (row, prefillSubject = "") => {
    const st = row.student;
    const reasonsText = (row.riskAssessment?.reasons || [])
      .map((r) => r.description)
      .join("; ");

    setInterventionForm({
      studentId: st._id,
      studentLabel: `${st.name} (${st.studentId})`,
      subjectName: prefillSubject || row.assignedSubjects?.[0] || "",
      identifiedConcern: reasonsText || "",
      recommendedActions: (row.riskAssessment?.recommendations || [])
        .map((r) => r.action)
        .join("\n"),
      teacherNotes: "",
      followUpDate: "",
    });
    setShowInterventionModal(true);
  };

  const handleCreateInterventionSubmit = async (e) => {
    e.preventDefault();
    setSavingIntervention(true);
    setError("");
    setNotice("");
    try {
      await analyticsService.createIntervention({
        studentId: interventionForm.studentId,
        subjectName: interventionForm.subjectName,
        identifiedConcern: interventionForm.identifiedConcern,
        recommendedActions: interventionForm.recommendedActions,
        teacherNotes: interventionForm.teacherNotes,
        followUpDate: interventionForm.followUpDate || null,
      });
      setNotice(
        "Academic support intervention plan created and stakeholders notified."
      );
      setShowInterventionModal(false);
      await loadAllData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to create intervention plan."
      );
    } finally {
      setSavingIntervention(false);
    }
  };

  const openEditIntervention = (item) => {
    setEditingIntervention(item);
    setUpdateForm({
      status: item.status || "In Progress",
      teacherNotes: item.teacherNotes || "",
      followUpDate: item.followUpDate
        ? new Date(item.followUpDate).toISOString().slice(0, 10)
        : "",
      progressNote: "",
    });
  };

  const handleUpdateInterventionSubmit = async (e) => {
    e.preventDefault();
    if (!editingIntervention) return;
    setSavingIntervention(true);
    setError("");
    setNotice("");
    try {
      await analyticsService.updateIntervention(
        "teacher",
        editingIntervention._id,
        {
          status: updateForm.status,
          teacherNotes: updateForm.teacherNotes,
          followUpDate: updateForm.followUpDate || null,
          progressNote: updateForm.progressNote,
        }
      );
      setNotice("Intervention progress updated.");
      setEditingIntervention(null);
      await loadAllData();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to update intervention."
      );
    } finally {
      setSavingIntervention(false);
    }
  };

  const handleRunTeacherRiskCheck = async () => {
    setLoading(true);
    setNotice("");
    setError("");
    try {
      const res = await analyticsService.runRiskEvaluation("teacher");
      setNotice(
        `${res.message} Early warnings sent: ${res.notifications?.sent || 0}.`
      );
      await loadAllData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to refresh risk scores.");
      setLoading(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studentsData.filter((row) => {
      if (!q) return true;
      return (
        row.student.name.toLowerCase().includes(q) ||
        String(row.student.studentId || "").toLowerCase().includes(q)
      );
    });
  }, [studentsData, searchTerm]);

  const pieData = useMemo(
    () =>
      [
        { name: "High Risk", key: "high", value: summary.highRisk },
        { name: "Moderate Risk", key: "moderate", value: summary.moderateRisk },
        { name: "Low Risk", key: "low", value: summary.lowRisk },
        {
          name: "Insufficient Data",
          key: "insufficient_data",
          value: summary.insufficientData,
        },
      ].filter((d) => d.value > 0),
    [summary]
  );

  const subjectChartData = useMemo(() => {
    const map = new Map();
    for (const row of studentsData) {
      for (const sp of row.subjectWisePerformance || []) {
        const entry = map.get(sp.subject) || {
          subject: sp.subject,
          attSum: 0,
          attCount: 0,
          marksSum: 0,
          marksCount: 0,
        };
        if (sp.attendancePercentage !== null) {
          entry.attSum += sp.attendancePercentage;
          entry.attCount += 1;
        }
        if (sp.averageMarksPercentage !== null) {
          entry.marksSum += sp.averageMarksPercentage;
          entry.marksCount += 1;
        }
        map.set(sp.subject, entry);
      }
    }
    return Array.from(map.values()).map((e) => ({
      subject: e.subject,
      attendance: e.attCount ? Number((e.attSum / e.attCount).toFixed(1)) : 0,
      marks: e.marksCount ? Number((e.marksSum / e.marksCount).toFixed(1)) : 0,
    }));
  }, [studentsData]);

  if (loading) {
    return (
      <LoadingState
        title="Loading Assigned Student Analytics"
        description="Analyzing attendance, assignment completion, and academic progress for your assigned classes..."
      />
    );
  }

  if (error && studentsData.length === 0) {
    return (
      <ErrorState
        title="Unable to Load Analytics"
        message={error}
        onRetry={loadAllData}
      />
    );
  }

  return (
    <div className="space-y-6">
      {demoMode && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          Live MongoDB analytics are always displayed here so student support
          plans reflect actual academic records.
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={AlertTriangle}
          label="Students Needing Immediate Support"
          value={summary.highRisk}
          subtext={`${summary.moderateRisk} in moderate support tier`}
          accent="rose"
        />
        <StatCard
          icon={Users}
          label="Assigned Students"
          value={summary.totalStudents}
          subtext={`${summary.lowRisk} on track`}
          accent="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Avg Class Attendance"
          value={`${summary.averageAttendance}%`}
          subtext={`Avg marks: ${summary.averageMarks}%`}
          accent="emerald"
        />
        <StatCard
          icon={ClipboardCheck}
          label="Active Interventions"
          value={
            interventions.filter((i) =>
              ["Open", "In Progress"].includes(i.status)
            ).length
          }
          subtext={`Assignment completion: ${summary.averageAssignmentCompletion}%`}
          accent="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Assigned Subject Performance">
          {subjectChartData.length > 0 ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={subjectChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="subject" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="attendance" name="Attendance (%)" fill="#2160F5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="marks" name="Academic Avg (%)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="No Subject Data Yet"
              description="Attendance and evaluation metrics will visualize once logged."
            />
          )}
        </SectionCard>

        <SectionCard title="Student Support Tier Distribution">
          {pieData.length > 0 ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                    {pieData.map((entry) => (
                      <Cell key={entry.key} fill={PIE_COLORS[entry.key] || "#64748b"} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title="No Assigned Students"
              description="Risk distribution appears when students are enrolled in your assigned classes."
            />
          )}
        </SectionCard>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("students")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === "students"
                ? "bg-[#2160F5] text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Assigned Students ({filteredStudents.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("predictive")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === "predictive"
                ? "bg-[#2160F5] text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            Predictive Forecasts & What-If
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("interventions")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === "interventions"
                ? "bg-[#2160F5] text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Academic Interventions ({interventions.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleRunTeacherRiskCheck}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Recalculate & Notify
        </button>
      </div>

      {activeTab === "predictive" ? (
        <div className="space-y-6">
          <SectionCard
            title="Class & Subject Predictive Forecasts"
            subtitle="Scoped strictly to your assigned classes and subjects"
            action={
              <select
                value={selectedAssignmentId}
                onChange={(e) => setSelectedAssignmentId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
              >
                {assignmentsList.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.subject} — {a.course} Sem {a.semester} Sec {a.section}
                  </option>
                ))}
              </select>
            }
          >
            {predLoading ? (
              <p className="text-xs text-slate-500">Generating cohort forecasts...</p>
            ) : classPredData ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-blue-50 p-3">
                    <p className="text-[11px] font-semibold text-blue-700">Assigned Cohort Size</p>
                    <p className="text-xl font-bold text-slate-900">{classPredData.studentCount}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3">
                    <p className="text-[11px] font-semibold text-emerald-700">Avg Forecasted Score</p>
                    <p className="text-xl font-bold text-slate-900">
                      {classPredData.averageForecastedScore !== null
                        ? `${classPredData.averageForecastedScore}%`
                        : "Insufficient Data"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3">
                    <p className="text-[11px] font-semibold text-amber-800">Predicted At-Risk Count</p>
                    <p className="text-xl font-bold text-slate-900">{classPredData.atRiskCount}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {(classPredData.students || []).map((row) => {
                    const combined = [
                      row.scorePrediction,
                      row.riskPrediction,
                      row.subjectPrediction,
                    ].filter(Boolean);
                    return (
                      <div key={row.student._id} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="text-sm text-slate-900">
                              {row.student.name} ({row.student.studentId})
                            </strong>
                            <p className="text-xs text-slate-500">
                              {row.student.course} · Sem {row.student.semester} / Sec {row.student.section}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setSimStudentId(row.student._id)}
                              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Load in What-If
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSuggestMlIntervention(
                                  row.student._id,
                                  classPredData.assignment?.subject || ""
                                )
                              }
                              className="rounded-xl bg-[#2160F5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                            >
                              Suggest ML Intervention
                            </button>
                          </div>
                        </div>
                        <PredictionExplanationPanel
                          predictions={combined}
                          guidance={row.guidance}
                          title={`Forecast: ${classPredData.assignment?.subject || "Overall"}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={BrainCircuit}
                title="No Assigned Classes Found"
                description="Class forecasts require an active teacher assignment."
              />
            )}
          </SectionCard>

          {studentsData.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <label className="text-xs font-bold text-slate-700">Simulate Scenario For Student:</label>
                <select
                  value={simStudentId}
                  onChange={(e) => setSimStudentId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {studentsData.map((row) => (
                    <option key={row.student._id} value={row.student._id}>
                      {row.student.name} ({row.student.studentId})
                    </option>
                  ))}
                </select>
              </div>
              {simStudentId && <WhatIfSimulatorCard role="teacher" studentId={simStudentId} />}
            </div>
          )}
        </div>
      ) : activeTab === "students" ? (
        <SectionCard
          title="Assigned Student Analytics & Early Warnings"
          subtitle="Scoped strictly to your active class and subject assignments"
        >
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {["all", "high", "moderate", "low", "insufficient_data"].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setRiskFilter(lvl)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                    riskFilter === lvl
                      ? "bg-[#2160F5] text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {lvl === "insufficient_data" ? "No Data Yet" : lvl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2160F5]"
              >
                <option value="all">All Assigned Subjects</option>
                {assignedSubjects.map((subj) => (
                  <option key={subj} value={subj}>{subj}</option>
                ))}
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  placeholder="Search student name or ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
                />
              </div>
            </div>
          </div>

          {filteredStudents.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredStudents.map((row) => {
                const st = row.student;
                const risk = row.riskAssessment;
                return (
                  <div
                    key={st._id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-blue-200"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{st.name}</p>
                          <p className="text-xs text-slate-500">
                            {st.studentId} · {st.course} Sec {st.section}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-[#2160F5]">
                            Subjects: {row.assignedSubjects.join(", ")}
                          </p>
                        </div>
                        <StatusBadge label={RISK_BADGE_MAP[risk.riskLevel] || risk.riskLevel} />
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                        <div>
                          <p className="text-[11px] text-slate-500">Attendance</p>
                          <p className="mt-0.5 text-sm font-bold text-slate-900">
                            {row.attendance.hasData ? `${row.attendance.percentage}%` : "N/A"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Marks Avg</p>
                          <p className="mt-0.5 text-sm font-bold text-slate-900">
                            {row.academics.hasData ? `${row.academics.averagePercentage}%` : "N/A"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Tasks Done</p>
                          <p className="mt-0.5 text-sm font-bold text-slate-900">
                            {row.assignments.hasData ? `${row.assignments.completionRate}%` : "N/A"}
                          </p>
                        </div>
                      </div>

                      {risk.reasons?.length > 0 && (
                        <ul className="mt-3 list-disc space-y-1 rounded-xl bg-amber-50/70 p-3 pl-6 text-xs text-amber-900">
                          {risk.reasons.map((r, i) => (<li key={i}>{r.description}</li>))}
                        </ul>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenStudentDetail(row)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2160F5] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Analyze & AI Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreateIntervention(row)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Support Plan
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title="No Matching Students"
              description="Adjust your filters or wait for student enrollments in your assigned classes."
            />
          )}
        </SectionCard>
      ) : (
        <SectionCard
          title="Academic Intervention Plans"
          subtitle="Review ML suggestions, track follow-up dates, notes, and student improvement status"
        >
          {interventions.length > 0 ? (
            <div className="space-y-4">
              {interventions.map((item) => (
                <div key={item._id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900">
                          {item.student?.firstName} {item.student?.lastName} ({item.studentId})
                        </h4>
                        <StatusBadge label={item.status} />
                        {item.sourceType === "predictive_ml" && (
                          <StatusBadge label={`ML: ${item.reviewStatus || "Suggested"}`} variant="primary" />
                        )}
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#2160F5]">
                        Subject: {item.subjectName}
                        {item.followUpDate
                          ? ` · Follow-up: ${new Date(item.followUpDate).toLocaleDateString()}`
                          : ""}
                      </p>
                      <p className="mt-2 text-xs text-slate-700">
                        <strong>Concern:</strong> {item.identifiedConcern}
                      </p>
                      {item.teacherNotes && (
                        <p className="mt-1 text-xs text-slate-600">
                          <strong>Notes:</strong> {item.teacherNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {item.reviewStatus === "Suggested" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewIntervention(item._id, "Approved")}
                            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewIntervention(item._id, "Rejected")}
                            className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditIntervention(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Update / Modify
                      </button>
                    </div>
                  </div>

                  {item.progressUpdates?.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Recent Progress Updates
                      </p>
                      <div className="space-y-1">
                        {item.progressUpdates.slice(-3).map((pu, idx) => (
                          <p key={idx} className="text-xs text-slate-600">
                            <span className="font-semibold text-slate-800">[{pu.statusAtUpdate}]</span>{" "}
                            {pu.note}{" "}
                            <span className="text-slate-400">({new Date(pu.updatedAt).toLocaleDateString()})</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={ClipboardCheck}
              title="No Interventions Created Yet"
              description="Select any student from Assigned Students or Predictive Forecasts to begin tracking an intervention."
            />
          )}
        </SectionCard>
      )}

      {/* Student Detail & AI Recommendation Modal */}
      {selectedStudentFull && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedStudentFull(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Student Analytics:{" "}
                  {selectedStudentFull.student?.name ||
                    `${selectedStudentFull.student?.firstName || ""} ${
                      selectedStudentFull.student?.lastName || ""
                    }`}
                </h3>
                <p className="text-xs text-slate-500">
                  ID: {selectedStudentFull.student?.studentId} ·{" "}
                  {selectedStudentFull.student?.course} Sec{" "}
                  {selectedStudentFull.student?.section}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentFull(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              {detailLoading ? (
                <p className="text-sm text-slate-500">Loading full performance breakdown...</p>
              ) : selectedStudentFull.analytics ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3 text-center">
                      <p className="text-[11px] text-slate-500">Effective Attendance</p>
                      <p className="mt-1 text-lg font-bold text-[#2160F5]">
                        {selectedStudentFull.analytics.attendance.hasData
                          ? `${selectedStudentFull.analytics.attendance.effectivePercentage}%`
                          : "No Data"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 text-center">
                      <p className="text-[11px] text-slate-500">Academic Avg</p>
                      <p className="mt-1 text-lg font-bold text-emerald-600">
                        {selectedStudentFull.analytics.academics.hasData
                          ? `${selectedStudentFull.analytics.academics.averagePercentage}%`
                          : "No Data"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 text-center">
                      <p className="text-[11px] text-slate-500">Assignments</p>
                      <p className="mt-1 text-lg font-bold text-amber-600">
                        {selectedStudentFull.analytics.assignments.hasData
                          ? `${selectedStudentFull.analytics.assignments.completionRate}%`
                          : "No Data"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 text-center">
                      <p className="text-[11px] text-slate-500">Approved Leaves</p>
                      <p className="mt-1 text-lg font-bold text-slate-800">
                        {selectedStudentFull.analytics.leaves.approvedDays} day(s)
                      </p>
                    </div>
                  </div>

                  {selectedStudentPredView && (
                    <PredictionExplanationPanel
                      predictions={selectedStudentPredView.predictions}
                      guidance={selectedStudentPredView.guidance}
                    />
                  )}

                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Subject-wise Breakdown
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="p-2.5">Subject</th>
                            <th className="p-2.5">Attendance</th>
                            <th className="p-2.5">Marks Avg</th>
                            <th className="p-2.5">Assignments Pending</th>
                            <th className="p-2.5">Trend</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedStudentFull.analytics.subjectWisePerformance.map((sp) => (
                            <tr key={sp.subject} className="border-t border-slate-100">
                              <td className="p-2.5 font-semibold">{sp.subject}</td>
                              <td className="p-2.5">{sp.attendancePercentage !== null ? `${sp.attendancePercentage}%` : "—"}</td>
                              <td className="p-2.5">{sp.averageMarksPercentage !== null ? `${sp.averageMarksPercentage}%` : "—"}</td>
                              <td className="p-2.5">{sp.assignmentsPending}</td>
                              <td className="p-2.5 capitalize">{sp.trend.replace(/_/g, " ")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                    <div>
                      <p className="text-xs font-bold text-slate-900">AI Academic Support Recommendations</p>
                      <p className="text-[11px] text-slate-600">Generated strictly from anonymized performance metrics</p>
                    </div>
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => handleGenerateAI(selectedStudentFull.student._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {aiLoading ? "Generating..." : "Generate AI Recommendations"}
                    </button>
                  </div>

                  {aiRecommendations && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <strong className="text-slate-900">Performance Summary</strong>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          Source: {aiRecommendations.source}
                        </span>
                      </div>
                      <p className="text-slate-700">{aiRecommendations.performanceSummary}</p>

                      {aiRecommendations.teacherInterventions?.length > 0 && (
                        <div>
                          <strong className="text-slate-900">Recommended Teacher Interventions:</strong>
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700">
                            {aiRecommendations.teacherInterventions.map((t, idx) => (<li key={idx}>{t}</li>))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Create Intervention Modal */}
      {showInterventionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowInterventionModal(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create Academic Intervention Plan</h3>
              <button type="button" onClick={() => setShowInterventionModal(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInterventionSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Student</label>
                <input type="text" value={interventionForm.studentLabel} readOnly className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Subject</label>
                <input type="text" value={interventionForm.subjectName} onChange={(e) => setInterventionForm({ ...interventionForm, subjectName: e.target.value })} placeholder="Subject name" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Identified Academic Concern *</label>
                <textarea rows={2} required value={interventionForm.identifiedConcern} onChange={(e) => setInterventionForm({ ...interventionForm, identifiedConcern: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Recommended Actions (one per line)</label>
                <textarea rows={3} value={interventionForm.recommendedActions} onChange={(e) => setInterventionForm({ ...interventionForm, recommendedActions: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Teacher Notes</label>
                <textarea rows={2} value={interventionForm.teacherNotes} onChange={(e) => setInterventionForm({ ...interventionForm, teacherNotes: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Follow-Up Date</label>
                <input type="date" value={interventionForm.followUpDate} onChange={(e) => setInterventionForm({ ...interventionForm, followUpDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowInterventionModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingIntervention} className="rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                  {savingIntervention ? "Saving..." : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Intervention Modal */}
      {editingIntervention && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setEditingIntervention(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Update Intervention Progress</h3>
              <button type="button" onClick={() => setEditingIntervention(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateInterventionSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Intervention Status</label>
                <select value={updateForm.status} onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Improved">Improved</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Progress Update Note *</label>
                <textarea rows={2} required value={updateForm.progressNote} onChange={(e) => setUpdateForm({ ...updateForm, progressNote: e.target.value })} placeholder="Describe student improvement or next check-in action..." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Teacher Notes</label>
                <textarea rows={2} value={updateForm.teacherNotes} onChange={(e) => setUpdateForm({ ...updateForm, teacherNotes: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Next Follow-Up Date</label>
                <input type="date" value={updateForm.followUpDate} onChange={(e) => setUpdateForm({ ...updateForm, followUpDate: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingIntervention(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingIntervention} className="rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                  {savingIntervention ? "Updating..." : "Save Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default TeacherAIAnalytics;