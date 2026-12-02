import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Award, FileText, RefreshCw, TrendingUp } from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, { extractArray } from "../../services/studentService";
import { DEMO_STUDENT_RESULTS } from "../../data/demo/studentDemoData";

function StudentExaminations() {
  const { demoMode } = useOutletContext();

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");

  const fetchResults = useCallback(async () => {
    if (demoMode) {
      setResults(DEMO_STUDENT_RESULTS);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await studentService.getResults();
      if (data?.success) {
        setResults(extractArray(data, "results"));
      } else {
        setError(data?.message || "Unable to load examination results.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load examination results."
      );
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const stats = useMemo(() => {
    if (!results.length) {
      return { count: 0, avg: 0, highest: 0, cgpa: "0.00" };
    }
    const percentages = results.map((r) => Number(r.percentage || 0));
    const avg = percentages.reduce((a, b) => a + b, 0) / percentages.length;
    const highest = Math.max(...percentages);
    return {
      count: results.length,
      avg,
      highest,
      cgpa: (avg / 10).toFixed(2),
    };
  }, [results]);

  const subjects = useMemo(
    () =>
      Array.from(
        new Set(results.map((r) => r.subject).filter(Boolean))
      ),
    [results]
  );

  const filteredResults = useMemo(() => {
    if (subjectFilter === "all") return results;
    return results.filter((r) => r.subject === subjectFilter);
  }, [results, subjectFilter]);

  if (loading) {
    return (
      <LoadingState
        title="Loading Examination Results"
        description="Fetching your graded assessments and exam scores..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load Results"
        message={error}
        onRetry={fetchResults}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FileText}
          label="Evaluated Assessments"
          value={stats.count}
          subtext="Graded records"
          accent="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Average Score"
          value={`${stats.avg.toFixed(1)}%`}
          subtext="Across all graded work"
          accent="emerald"
        />
        <StatCard
          icon={Award}
          label="Highest Score"
          value={`${stats.highest.toFixed(1)}%`}
          subtext="Best assessment result"
          accent="indigo"
        />
        <StatCard
          icon={TrendingUp}
          label="Performance Index"
          value={stats.cgpa}
          subtext="Approximate 10-point indicator"
          accent="amber"
        />
      </div>

      <SectionCard
        title="Examination & Assessment Results"
        subtitle="Scores, grades, and faculty remarks"
        action={
          <div className="flex items-center gap-2">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#2160F5]"
            >
              <option value="all">All Subjects</option>
              {subjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={fetchResults}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        }
      >
        {filteredResults.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {filteredResults.map((result, idx) => (
              <div
                key={result._id || idx}
                className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {result.subject || "Assessment"}
                    </h3>
                    {result.assessmentTitle ? (
                      <span className="text-xs text-slate-500">
                        · {result.assessmentTitle}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">
                    Marks: {result.marksObtained ?? 0} / {result.maxMarks ?? 100}
                    {result.examDate
                      ? ` · ${new Date(result.examDate).toLocaleDateString(
                          "en-IN"
                        )}`
                      : ""}
                    {result.gradedByName ? ` · By ${result.gradedByName}` : ""}
                  </p>
                  {result.remarks ? (
                    <p className="text-xs text-slate-600">{result.remarks}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {result.grade ? (
                    <StatusBadge
                      label={`Grade ${result.grade}`}
                      variant="primary"
                    />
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
            icon={FileText}
            title="No Examination Results Yet"
            description="Once your teacher grades assignments or exams, your scores and feedback will appear here."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default StudentExaminations;
