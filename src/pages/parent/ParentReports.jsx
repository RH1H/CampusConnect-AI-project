import { useOutletContext } from "react-router-dom";
import {
  CalendarCheck,
  ClipboardList,
  Download,
  FileText,
  Printer,
  TrendingUp,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/StateViews";

function ParentReports() {
  const { student, attendanceData, assignments, results, demoMode } =
    useOutletContext();

  const summary = attendanceData?.summary || {};
  const attendanceRate = Number(summary.attendanceRate ?? 0);

  const avgScore =
    results.length > 0
      ? results.reduce((sum, r) => sum + Number(r.percentage || 0), 0) /
        results.length
      : null;

  const exportCsv = () => {
    const rows = [
      ["Subject", "Assessment", "Marks Obtained", "Max Marks", "Percentage", "Grade"],
      ...results.map((r) => [
        r.subject || "",
        r.assessmentTitle || r.assessmentName || "",
        r.marksObtained ?? "",
        r.maxMarks ?? "",
        r.percentage ?? "",
        r.grade || "",
      ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "child-academic-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!student) {
    return (
      <EmptyState
        icon={FileText}
        title="No Linked Student Profile"
        description="Contact your institution administrator to link your child's student ID."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={CalendarCheck}
          label="Attendance Rate"
          value={`${attendanceRate.toFixed(1)}%`}
          subtext={`${summary.present ?? 0} present of ${summary.total ?? 0}`}
          accent="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Assessment Average"
          value={avgScore !== null ? `${avgScore.toFixed(1)}%` : "—"}
          subtext={`${results.length} graded assessment(s)`}
          accent="emerald"
        />
        <StatCard
          icon={ClipboardList}
          label="Tracked Assignments"
          value={assignments.length}
          subtext={
            demoMode
              ? "Sample coursework summary"
              : "Enable Demo Preview for sample assignments"
          }
          accent="indigo"
        />
      </div>

      <SectionCard
        title={`Academic Report · ${student.firstName} ${student.lastName}`}
        subtitle={`Student ID: ${student.studentId || "—"} · ${
          student.course || "—"
        } · Sec ${student.section || "—"}`}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={results.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
          </div>
        }
      >
        {results.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {results.map((result, idx) => (
              <div
                key={result._id || idx}
                className="flex flex-col justify-between gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {result.subject || "Assessment"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {result.assessmentTitle || result.assessmentName || "Result"} ·{" "}
                    {result.marksObtained ?? 0} / {result.maxMarks ?? 100}
                    {result.remarks ? ` · ${result.remarks}` : ""}
                  </p>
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
            title="No Graded Assessments Published"
            description="Your child's live attendance summary is active above. Toggle Demo Preview in the top bar to preview sample assessment reports."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default ParentReports;