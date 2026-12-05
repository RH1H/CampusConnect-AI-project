
import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import leaveService from "../../services/leaveService";

const STATUS_TABS = ["Pending", "Approved", "Rejected", "all"];

const STATUS_BADGE_CLASSES = {
  Pending: "border-amber-200 bg-amber-50 text-amber-700",
  Approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  Rejected: "border-rose-200 bg-rose-50 text-rose-700",
  Cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

const formatDateIst = (dateKey) => {
  if (!dateKey) return "N/A";
  const d = new Date(`${dateKey}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

function TeacherLeaveRequests() {
  const { demoMode } = useOutletContext() || {};

  const [leaves, setLeaves] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  });

  const [statusFilter, setStatusFilter] = useState("Pending");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  // Review confirmation dialog state
  const [reviewModal, setReviewModal] = useState(null); // { leave, action: "Approved" | "Rejected" }
  const [teacherRemarks, setTeacherRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [docBusyId, setDocBusyId] = useState("");

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await leaveService.getTeacherLeaves({
        status: statusFilter,
        search: appliedSearch,
      });
      if (res?.success) {
        setLeaves(res.leaves || []);
        setSummary(
          res.summary || {
            total: 0,
            pending: 0,
            approved: 0,
            rejected: 0,
            cancelled: 0,
          }
        );
      } else {
        setError(res?.message || "Failed to load leave requests.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load student leave requests."
      );
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, statusFilter]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleOpenReview = (leave, action) => {
    setReviewModal({ leave, action });
    setTeacherRemarks("");
    setFeedback({ type: "", text: "" });
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewModal) return;

    const { leave, action } = reviewModal;
    const cleanRemarks = teacherRemarks.trim();

    if (action === "Rejected" && !cleanRemarks) {
      setFeedback({
        type: "error",
        text: "Rejection remarks are mandatory when rejecting a leave request.",
      });
      return;
    }

    setReviewing(true);
    setFeedback({ type: "", text: "" });

    try {
      const res = await leaveService.reviewTeacherLeave(leave._id, {
        status: action,
        teacherRemarks: cleanRemarks,
      });
      setFeedback({
        type: "success",
        text:
          res?.message ||
          `Leave request ${action.toLowerCase()} successfully.`,
      });
      setReviewModal(null);
      setTeacherRemarks("");
      await loadLeaves();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.message || "Failed to process leave review.",
      });
    } finally {
      setReviewing(false);
    }
  };

  const handleOpenDocument = async (leave, download = false) => {
    setDocBusyId(leave._id);
    try {
      const blob = await leaveService.fetchSupportingDocumentBlob(
        leave._id,
        "teacher",
        { download }
      );
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download =
          leave.supportingDocument?.originalFileName ||
          `leave-${leave.leaveId}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.message ||
          "Unable to open supporting document.",
      });
    } finally {
      setDocBusyId("");
    }
  };

  return (
    <div className="space-y-6">
      {demoMode ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          Demo preview mode is active on the dashboard shell, but Leave Requests connects to your live database for assigned students only.
        </div>
      ) : null}

      {/* Summary Statistics */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          icon={FileText}
          label="Total Eligible Requests"
          value={summary.total}
          subtext="From your assigned students"
          accent="blue"
        />
        <StatCard
          icon={Clock}
          label="Pending Review"
          value={summary.pending}
          subtext="Needs action"
          accent="indigo"
        />
        <StatCard
          icon={CheckCircle2}
          label="Approved"
          value={summary.approved}
          subtext="Approved requests"
          accent="emerald"
        />
        <StatCard
          icon={XCircle}
          label="Rejected"
          value={summary.rejected}
          subtext="Declined requests"
          accent="rose"
        />
      </div>

      {feedback.text ? (
        <div
          role="alert"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback({ type: "", text: "" })}
            className="text-lg leading-none cursor-pointer"
          >
            ×
          </button>
        </div>
      ) : null}

      {/* Filter & Search Bar */}
      <SectionCard
        title="Student Leave Requests"
        subtitle="Review leave requests submitted by students enrolled in your assigned classes"
        action={
          <button
            type="button"
            onClick={loadLeaves}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      >
        <div className="mb-5 flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_TABS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  statusFilter === status
                    ? "bg-[#2160F5] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {status === "all" ? "All Requests" : status}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSearch(searchInput.trim());
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search student name, ID, leave ID..."
                className="w-64 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5]"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Search
            </button>
            {appliedSearch ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setAppliedSearch("");
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Clear
              </button>
            ) : null}
          </form>
        </div>

        {loading ? (
          <LoadingState
            title="Loading Leave Requests"
            description="Checking eligible assigned students and leave records..."
          />
        ) : error ? (
          <ErrorState
            title="Unable to Load Leave Requests"
            message={error}
            onRetry={loadLeaves}
          />
        ) : leaves.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No Leave Requests Found"
            description="No leave requests match the selected status or student search filter."
          />
        ) : (
          <div className="space-y-3">
            {leaves.map((leave) => {
              const hasDoc = Boolean(leave.supportingDocument?.fileKey);
              const isPending = leave.status === "Pending";

              return (
                <div
                  key={leave._id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {leave.studentName}
                        </span>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2160F5]">
                          {leave.studentId}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {leave.course} · Sem {leave.semester} · Sec{" "}
                          {leave.section}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE_CLASSES[leave.status] ||
                            "border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {leave.status}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-slate-700">
                        {leave.leaveId} · {leave.leaveType} ·{" "}
                        {formatDateIst(leave.startDateKey)}
                        {leave.startDateKey !== leave.endDateKey
                          ? ` to ${formatDateIst(leave.endDateKey)}`
                          : ""}{" "}
                        ({leave.totalDays} day{leave.totalDays > 1 ? "s" : ""})
                        {leave.appliedByRole === "parent"
                          ? ` · Applied by Parent (${leave.appliedByName || "Parent"})`
                          : ""}
                      </p>

                      <p className="text-xs leading-relaxed text-slate-600">
                        <strong className="text-slate-800">Reason:</strong>{" "}
                        {leave.reason}
                      </p>

                      {leave.reviewedByName || leave.teacherRemarks ? (
                        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <p className="font-semibold text-slate-900">
                            Reviewed by {leave.reviewedByName || "Faculty"}
                            {leave.reviewedAt
                              ? ` on ${new Date(leave.reviewedAt).toLocaleString(
                                  "en-IN",
                                  { timeZone: "Asia/Kolkata" }
                                )}`
                              : ""}
                          </p>
                          {leave.teacherRemarks ? (
                            <p className="mt-0.5 text-slate-600">
                              Remarks: {leave.teacherRemarks}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {hasDoc ? (
                        <>
                          <button
                            type="button"
                            disabled={docBusyId === leave._id}
                            onClick={() => handleOpenDocument(leave, false)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Document
                          </button>
                          <button
                            type="button"
                            disabled={docBusyId === leave._id}
                            onClick={() => handleOpenDocument(leave, true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </>
                      ) : null}

                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenReview(leave, "Approved")
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenReview(leave, "Rejected")
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Approve / Reject Modal */}
      {reviewModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {reviewModal.action === "Approved"
                ? "Approve Leave Request"
                : "Reject Leave Request"}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {reviewModal.leave.studentName} ({reviewModal.leave.studentId}) ·{" "}
              {formatDateIst(reviewModal.leave.startDateKey)} to{" "}
              {formatDateIst(reviewModal.leave.endDateKey)}
            </p>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Teacher Remarks{" "}
                {reviewModal.action === "Rejected" ? "* (Mandatory)" : "(Optional)"}
              </label>
              <textarea
                rows={3}
                value={teacherRemarks}
                onChange={(e) => setTeacherRemarks(e.target.value)}
                required={reviewModal.action === "Rejected"}
                maxLength={500}
                placeholder={
                  reviewModal.action === "Rejected"
                    ? "Provide clear reason for rejection..."
                    : "Optional remarks for student and parent..."
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#2160F5]"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={reviewing}
                onClick={() => setReviewModal(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewing}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                  reviewModal.action === "Approved"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {reviewing
                  ? "Submitting..."
                  : `Confirm ${reviewModal.action === "Approved" ? "Approval" : "Rejection"}`}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default TeacherLeaveRequests;