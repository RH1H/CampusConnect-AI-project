import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  MessageSquare,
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
import teacherService from "../../services/teacherService";
import { DEMO_TEACHER_RISK_ASSESSMENTS } from "../../data/demo/teacherDemoData";

function TeacherAIAnalytics() {
  const navigate = useNavigate();
  const { demoMode } = useOutletContext();

  const [riskAssessments, setRiskAssessments] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [filter, setFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const loadRiskAssessments = useCallback(async () => {
    const res = await teacherService.getRiskAssessments();
    if (!res?.success) {
      throw new Error(res?.message || "Unable to fetch risk analytics.");
    }
    return res.students || [];
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const list = await loadRiskAssessments();
        if (!cancelled) {
          setRiskAssessments(list);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Failed to load AI risk assessments."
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
  }, [demoMode, loadRiskAssessments]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const list = await loadRiskAssessments();
      setRiskAssessments(list);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to refresh AI risk assessments."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeList = demoMode
    ? DEMO_TEACHER_RISK_ASSESSMENTS
    : riskAssessments;

  const riskCounts = useMemo(
    () => ({
      high: activeList.filter((r) => r.riskLevel === "high").length,
      medium: activeList.filter((r) => r.riskLevel === "medium").length,
      low: activeList.filter((r) => r.riskLevel === "low").length,
    }),
    [activeList]
  );

  const filteredStudents = useMemo(
    () =>
      activeList.filter((r) => {
        if (filter !== "all" && r.riskLevel !== filter) return false;
        const q = searchTerm.toLowerCase();
        const name = `${r.student?.firstName || ""} ${
          r.student?.lastName || ""
        }`.toLowerCase();
        const id = (r.student?.studentId || "").toLowerCase();
        return name.includes(q) || id.includes(q);
      }),
    [activeList, filter, searchTerm]
  );

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading AI Risk Analytics"
        description="Evaluating attendance, grades, and assignment completion scores..."
      />
    );
  }

  if (error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load AI Analytics"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={AlertTriangle}
          label="High Risk"
          value={riskCounts.high}
          subtext="Needs immediate attention"
          accent="rose"
        />
        <StatCard
          icon={AlertCircle}
          label="Medium Risk"
          value={riskCounts.medium}
          subtext="Requires monitoring"
          accent="amber"
        />
        <StatCard
          icon={CheckCircle2}
          label="Low Risk"
          value={riskCounts.low}
          subtext="On track"
          accent="emerald"
        />
        <StatCard
          icon={Users}
          label="Total Analyzed"
          value={activeList.length}
          subtext="Weighted: 40% Att · 35% Grades · 25% Tasks"
          accent="blue"
        />
      </div>

      <SectionCard
        title="AI Risk Detection & Early Intervention"
        subtitle="Rule-based risk scoring updated by your institution"
        action={
          !demoMode ? (
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          ) : null
        }
      >
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {["all", "high", "medium", "low"].map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setFilter(level)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                  filter === level
                    ? "bg-[#2160F5] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {level}
                {level !== "all" ? ` (${riskCounts[level]})` : ""}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64">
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

        {filteredStudents.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredStudents.map((risk) => {
              const st = risk.student;
              return (
                <div
                  key={risk._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:border-blue-200 hover:shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-[#2160F5]">
                          {(st?.firstName || "S").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {st?.firstName} {st?.lastName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {st?.studentId}
                          </p>
                        </div>
                      </div>
                      <StatusBadge label={`${risk.riskLevel} Risk`} />
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                      <div>
                        <p className="text-[11px] text-slate-500">Attendance</p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {risk.latestAttendancePercentage ?? 0}%
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Avg Grade</p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {risk.avgGrade ?? 0}%
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Pending</p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {risk.pendingAssignments ?? 0}
                        </p>
                      </div>
                    </div>

                    {risk.reasons?.length > 0 ? (
                      <ul className="mt-3 list-disc space-y-1 rounded-xl bg-rose-50/70 p-3 pl-7 text-xs text-rose-700">
                        {risk.reasons.map((r, i) => (
                          <li key={i}>{r.description}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(risk)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2160F5] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/teacher/dashboard/messages")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Message
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={TrendingUp}
            title="No Risk Assessments Found"
            description="Student risk evaluations will appear here once generated for your institution."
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
                  AI Analysis: {selectedStudent.student?.firstName}{" "}
                  {selectedStudent.student?.lastName}
                </h3>
                <p className="text-xs text-slate-500">
                  ID: {selectedStudent.student?.studentId} · Risk Score:{" "}
                  {Math.round(Number(selectedStudent.riskScore || 0) * 100)}%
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

            <div className="space-y-4 p-6">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
                <span className="text-sm font-semibold text-slate-700">
                  Classification
                </span>
                <StatusBadge label={`${selectedStudent.riskLevel} Risk`} />
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Identified Risk Factors
                </h4>
                {selectedStudent.reasons?.length > 0 ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-rose-700">
                    {selectedStudent.reasons.map((r, i) => (
                      <li key={i}>
                        <strong className="capitalize">{r.category}:</strong>{" "}
                        {r.description}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    No specific risk factors flagged.
                  </p>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Intervention Recommendations
                </h4>
                <div className="space-y-2">
                  {(selectedStudent.recommendations?.length
                    ? selectedStudent.recommendations
                    : [
                        {
                          priority: "medium",
                          responsible: "teacher",
                          action:
                            "Schedule weekly progress check-ins and share targeted practice materials.",
                        },
                      ]
                  ).map((rec, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                    >
                      <span className="text-slate-700">{rec.action}</span>
                      <div className="flex gap-1.5">
                        <StatusBadge label={rec.priority} />
                        <StatusBadge
                          label={rec.responsible}
                          variant="primary"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default TeacherAIAnalytics;