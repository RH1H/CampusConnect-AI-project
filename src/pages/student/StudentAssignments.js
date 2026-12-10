import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  Calendar,
  ClipboardList,
  Eye,
  MessageSquare,
  RefreshCw,
  Search,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, { extractArray } from "../../services/studentService";
import { DEMO_STUDENT_ASSIGNMENTS } from "../../data/demo/studentDemoData";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Not Submitted" },
  { key: "submitted", label: "Submitted" },
  { key: "reviewed", label: "Reviewed" },
  { key: "overdue", label: "Overdue" },
];

function StudentAssignments() {
  const navigate = useNavigate();
  const { demoMode, refreshSummary } = useOutletContext();

  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const fetchAssignments = useCallback(async () => {
    if (demoMode) {
      setAssignments(DEMO_STUDENT_ASSIGNMENTS);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await studentService.getAssignments();
      if (data?.success) {
        setAssignments(extractArray(data, "assignments"));
        await refreshSummary?.();
      } else {
        setError(data?.message || "Unable to load assignments.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load assignments. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [demoMode, refreshSummary]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  const isOverdue = (item) => {
    if (typeof item.isOverdue === "boolean") return item.isOverdue;
    const deadline = item.submissionDeadline || item.deadline;
    if (!deadline) return false;
    const subStatus = String(
      item.submissionStatus || "Not Submitted"
    ).toLowerCase();
    const isSubmitted =
      subStatus === "submitted" ||
      subStatus === "reviewed" ||
      subStatus === "graded" ||
      subStatus === "late";
    if (isSubmitted) return false;
    const d = new Date(deadline);
    return !Number.isNaN(d.getTime()) && Date.now() > d.getTime();
  };

  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      const subStatus = String(
        item.submissionStatus || "Not Submitted"
      ).toLowerCase();
      const overdue = isOverdue(item);

      const matchesFilter =
        filter === "all" ||
        (filter === "pending" &&
          (subStatus === "not submitted" || subStatus === "pending")) ||
        (filter === "submitted" &&
          (subStatus === "submitted" || subStatus === "late")) ||
        (filter === "reviewed" &&
          (subStatus === "reviewed" || subStatus === "graded")) ||
        (filter === "overdue" && overdue);

      const matchesSearch = `${item.title || ""} ${item.subject || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());

      return matchesFilter && matchesSearch;
    });
  }, [assignments, filter, search]);

  if (loading) {
    return (
      <LoadingState
        title="Loading Assignments"
        description="Fetching assignments and submission status..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load Assignments"
        message={error}
        onRetry={fetchAssignments}
      />
    );
  }

  return (
    <SectionCard
      title="My Assignments"
      subtitle="Track deadlines, submit your work, and review teacher evaluation marks & feedback"
      action={
        <button
          type="button"
          onClick={fetchAssignments}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      }
    >
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filter === item.key
                  ? "bg-[#2160F5] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or subject..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
          />
        </div>
      </div>

      {filteredAssignments.length > 0 ? (
        <div className="space-y-3">
          {filteredAssignments.map((item) => {
            const id = item._id || item.id;
            const deadline = item.submissionDeadline || item.deadline;
            const overdue = isOverdue(item);
            const rawStatus = item.submissionStatus || "Not Submitted";
            const displayStatus =
              overdue && rawStatus === "Not Submitted" ? "Overdue" : rawStatus;
            const feedbackText = item.feedback || item.remarks || "";

            return (
              <div
                key={id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-blue-200 hover:shadow-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#2160F5]">
                      {item.subject || "Subject"}
                    </span>
                    <StatusBadge label={displayStatus} />
                    {item.lateSubmission && rawStatus !== "Late" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                        <AlertTriangle className="h-3 w-3" />
                        Late
                      </span>
                    ) : null}
                  </div>

                  <h3 className="text-sm font-semibold text-slate-900">
                    {item.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Due:{" "}
                      {deadline
                        ? new Date(deadline).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "Not specified"}
                    </span>
                    <span>Max Marks: {item.maxMarks ?? 100}</span>
                    {item.marks !== null && item.marks !== undefined ? (
                      <span className="font-semibold text-emerald-700">
                        Score: {item.marks} / {item.maxMarks ?? 100}
                        {item.grade ? ` (Grade ${item.grade})` : ""}
                      </span>
                    ) : null}
                    {feedbackText ? (
                      <span className="inline-flex items-center gap-1 text-[#2160F5]">
                        <MessageSquare className="h-3.5 w-3.5" />
                        Feedback available
                      </span>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    navigate(`/student/dashboard/assignments/${id}`)
                  }
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Details
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="No Assignments Match Your Filter"
          description="Try switching the status filter or check back when teachers publish new assignments."
        />
      )}
    </SectionCard>
  );
}

export default StudentAssignments;