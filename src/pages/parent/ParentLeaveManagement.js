
import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Paperclip,
  Plus,
  RefreshCw,
  UserCheck,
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

const LEAVE_TYPES = [
  "Medical",
  "Personal",
  "Family Emergency",
  "Other",
];

const STATUS_FILTERS = ["all", "Pending", "Approved", "Rejected", "Cancelled"];

const STATUS_BADGE_CLASSES = {
  Pending: "border-amber-200 bg-amber-50 text-amber-700",
  Approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  Rejected: "border-rose-200 bg-rose-50 text-rose-700",
  Cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

const getTodayIstInput = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const calculateDaysInclusive = (startDate, endDate) => {
  if (!startDate || !endDate) return 0;
  const startMs = Date.parse(`${startDate}T00:00:00.000Z`);
  const endMs = Date.parse(`${endDate}T00:00:00.000Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return 0;
  }
  return Math.floor((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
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

function ParentLeaveManagement() {
  const { student: contextStudent, demoMode } = useOutletContext() || {};

  const [linkedStudent, setLinkedStudent] = useState(contextStudent || null);
  const [leaves, setLeaves] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  });

  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  // Form state
  const [leaveType, setLeaveType] = useState("Medical");
  const [startDate, setStartDate] = useState(() => getTodayIstInput());
  const [endDate, setEndDate] = useState(() => getTodayIstInput());
  const [reason, setReason] = useState("");
  const [file, setFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellingId, setCancellingId] = useState("");
  const [docBusyId, setDocBusyId] = useState("");

  const totalDays = useMemo(
    () => calculateDaysInclusive(startDate, endDate),
    [startDate, endDate]
  );

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await leaveService.getParentLeaves({
        status: statusFilter,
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
        if (res.student) {
          setLinkedStudent(res.student);
        }
      } else {
        setError(res?.message || "Failed to load child's leave requests.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load linked child's leave records."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0] || null;
    if (!selected) {
      setFile(null);
      return;
    }

    const allowed = [
      "application/pdf",
      "image/jpeg",
      "image/pjpeg",
      "image/png",
    ];
    if (!allowed.includes(selected.type)) {
      setFeedback({
        type: "error",
        text: "Supporting document must be PDF, JPG, JPEG, or PNG.",
      });
      setFile(null);
      setFileInputKey((k) => k + 1);
      return;
    }

    if (selected.size > 5 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "Supporting document must not exceed 5 MB.",
      });
      setFile(null);
      setFileInputKey((k) => k + 1);
      return;
    }

    setFeedback({ type: "", text: "" });
    setFile(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", text: "" });

    if (totalDays <= 0) {
      setFeedback({
        type: "error",
        text: "End date must be on or after the start date.",
      });
      return;
    }

    if (reason.trim().length < 5) {
      setFeedback({
        type: "error",
        text: "Please enter a clear leave reason (at least 5 characters).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await leaveService.applyParentLeave({
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
        file,
      });

      setFeedback({
        type: "success",
        text:
          res?.message ||
          "Leave application submitted on behalf of your child.",
      });
      setReason("");
      setFile(null);
      setFileInputKey((k) => k + 1);
      await loadLeaves();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.message ||
          "Failed to submit leave application.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancellingId(cancelTarget._id);
    setFeedback({ type: "", text: "" });
    try {
      const res = await leaveService.cancelParentLeave(cancelTarget._id);
      setFeedback({
        type: "success",
        text: res?.message || "Leave request cancelled.",
      });
      setCancelTarget(null);
      await loadLeaves();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.message || "Failed to cancel leave request.",
      });
      setCancelTarget(null);
    } finally {
      setCancellingId("");
    }
  };

  const handleOpenDocument = async (leave, download = false) => {
    setDocBusyId(leave._id);
    try {
      const blob = await leaveService.fetchSupportingDocumentBlob(
        leave._id,
        "parent",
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
          Demo preview mode is active on your dashboard shell, but Leave Management communicates with your verified linked student record in MongoDB.
        </div>
      ) : null}

      {linkedStudent ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#2160F5]" />
            <span>
              Verified Linked Child:{" "}
              <strong className="text-slate-900">
                {linkedStudent.firstName} {linkedStudent.lastName}
              </strong>{" "}
              ({linkedStudent.studentId})
            </span>
          </div>
          {linkedStudent.course ? (
            <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#2160F5]">
              {linkedStudent.course} · Sem {linkedStudent.semester} · Sec{" "}
              {linkedStudent.section}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          icon={FileText}
          label="Total Requests"
          value={summary.total}
          subtext="Child's leave applications"
          accent="blue"
        />
        <StatCard
          icon={Clock}
          label="Pending"
          value={summary.pending}
          subtext="Awaiting teacher review"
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

      {/* Submit Leave on Behalf of Child */}
      <SectionCard
        title="Submit Leave for Linked Child"
        subtitle="Apply for leave on behalf of your verified child with optional supporting document"
        action={
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2160F5]">
            <CalendarDays className="h-3.5 w-3.5" />
            {totalDays > 0
              ? `${totalDays} Day${totalDays > 1 ? "s" : ""}`
              : "Invalid Range"}
          </span>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Leave Type *
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#2160F5]"
              >
                {LEAVE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Start Date *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate && val > endDate) {
                    setEndDate(val);
                  }
                }}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#2160F5]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                End Date *
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#2160F5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Leave Reason *
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Provide reason for child's leave (5–1000 characters)..."
                required
                maxLength={1000}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-900 outline-none focus:border-[#2160F5]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Supporting Document (Optional)
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center transition hover:border-[#2160F5] hover:bg-blue-50/40">
                <Paperclip className="mb-1.5 h-5 w-5 text-[#2160F5]" />
                <span className="text-xs font-semibold text-slate-700">
                  {file ? file.name : "Upload PDF, JPG, PNG"}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">
                  Max size: 5 MB
                </span>
                <input
                  key={fileInputKey}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-3">
            <button
              type="submit"
              disabled={submitting || totalDays <= 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2160F5] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "Submitting..." : "Submit Leave Request"}
            </button>
          </div>
        </form>
      </SectionCard>

      {/* Child's Leave History */}
      <SectionCard
        title="Child's Leave History"
        subtitle="Track approval status and view teacher remarks"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  statusFilter === status
                    ? "bg-[#2160F5] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {status === "all" ? "All" : status}
              </button>
            ))}
            <button
              type="button"
              onClick={loadLeaves}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        }
      >
        {loading ? (
          <LoadingState
            title="Loading Child Leave History"
            description="Fetching leave records for your linked student..."
          />
        ) : error ? (
          <ErrorState
            title="Unable to Load Leave History"
            message={error}
            onRetry={loadLeaves}
          />
        ) : leaves.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No Leave Requests Found"
            description="Leave applications for your child will appear here."
          />
        ) : (
          <div className="space-y-3">
            {leaves.map((leave) => {
              const hasDoc = Boolean(leave.supportingDocument?.fileKey);
              return (
                <div
                  key={leave._id}
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#2160F5]">
                          {leave.leaveId}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {leave.leaveType}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE_CLASSES[leave.status] ||
                            "border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {leave.status}
                        </span>
                        <span className="rounded-full bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                          Applied by{" "}
                          {leave.appliedByRole === "parent"
                            ? "Parent"
                            : "Student"}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-slate-900">
                        {formatDateIst(leave.startDateKey)}
                        {leave.startDateKey !== leave.endDateKey
                          ? ` — ${formatDateIst(leave.endDateKey)}`
                          : ""}{" "}
                        <span className="text-xs font-medium text-slate-500">
                          ({leave.totalDays} day{leave.totalDays > 1 ? "s" : ""})
                        </span>
                      </p>

                      <p className="text-xs text-slate-600">{leave.reason}</p>

                      {leave.teacherRemarks || leave.reviewedByName ? (
                        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <p className="font-semibold text-slate-900">
                            Reviewer: {leave.reviewedByName || "Faculty"}
                            {leave.reviewedAt
                              ? ` · ${new Date(leave.reviewedAt).toLocaleString(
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
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Doc
                          </button>
                          <button
                            type="button"
                            disabled={docBusyId === leave._id}
                            onClick={() => handleOpenDocument(leave, true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </>
                      ) : null}

                      {leave.status === "Pending" ? (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(leave)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {cancelTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Cancel Leave Request?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Cancel leave request <strong>{cancelTarget.leaveId}</strong> (
              {formatDateIst(cancelTarget.startDateKey)} to{" "}
              {formatDateIst(cancelTarget.endDateKey)})?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(cancellingId)}
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep Request
              </button>
              <button
                type="button"
                disabled={Boolean(cancellingId)}
                onClick={confirmCancel}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {cancellingId ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default ParentLeaveManagement;