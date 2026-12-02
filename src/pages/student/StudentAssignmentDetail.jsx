import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, useOutletContext } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  CheckCircle2,
  XCircle,
  Upload,
  Download,
  Eye,
  AlertTriangle,
  Clock,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import studentService, {
  clearStudentSession,
  getStudentToken,
  resolveUploadUrl,
} from "../../services/studentService";
import {
  DEMO_STUDENT_ASSIGNMENTS,
  DEMO_STUDENT_SUBMISSIONS,
} from "../../data/demo/studentDemoData";

function StudentAssignmentDetail() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { demoMode, refreshSummary } = useOutletContext();

  const [assignment, setAssignment] = useState(null);
  const [submission, setSubmission] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitForm, setShowSubmitForm] = useState(false);

  const [submitData, setSubmitData] = useState({
    submissionText: "",
    file: null,
  });
  const [fileError, setFileError] = useState("");

  const fetchAssignmentDetails = useCallback(async () => {
    if (demoMode || String(assignmentId).startsWith("demo-")) {
      const found = DEMO_STUDENT_ASSIGNMENTS.find(
        (item) => (item._id || item.id) === assignmentId
      );
      if (!found) {
        setError("Demo assignment not found.");
        setAssignment(null);
      } else {
        setAssignment(found);
        setSubmission(DEMO_STUDENT_SUBMISSIONS[assignmentId] || null);
        setError("");
      }
      setLoading(false);
      return;
    }

    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    if (!assignmentId) {
      setError("Invalid assignment ID.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [assignmentRes, submissionRes] = await Promise.all([
        studentService.getAssignmentDetail(assignmentId),
        studentService.getAssignmentSubmission(assignmentId),
      ]);

      if (assignmentRes?.success === false || !assignmentRes?.assignment) {
        throw new Error(assignmentRes?.message || "Assignment not found.");
      }

      setAssignment(assignmentRes.assignment);
      setSubmission(submissionRes?.submission || null);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load assignment."
      );
    } finally {
      setLoading(false);
    }
  }, [assignmentId, demoMode, navigate]);

  useEffect(() => {
    fetchAssignmentDetails();
  }, [fetchAssignmentDetails]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setFileError("");

    if (!file) {
      setSubmitData((prev) => ({ ...prev, file: null }));
      return;
    }

    const allowed = ["pdf", "doc", "docx", "txt", "jpg", "jpeg", "png"];
    const ext = file.name.split(".").pop()?.toLowerCase();

    if (!allowed.includes(ext)) {
      setFileError(
        "Only PDF, DOC, DOCX, TXT, JPG and PNG files are allowed."
      );
      e.target.value = "";
      setSubmitData((prev) => ({ ...prev, file: null }));
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFileError("File size must be less than 10 MB.");
      e.target.value = "";
      setSubmitData((prev) => ({ ...prev, file: null }));
      return;
    }

    setSubmitData((prev) => ({ ...prev, file }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");
    setFileError("");

    if (!submitData.submissionText.trim() && !submitData.file) {
      setError("Please enter a response or upload a file.");
      return;
    }

    if (demoMode || String(assignmentId).startsWith("demo-")) {
      setSubmission({
        _id: `demo-sub-${Date.now()}`,
        assignment: assignmentId,
        status: "Submitted",
        submittedAt: new Date().toISOString(),
        submissionText: submitData.submissionText.trim(),
        submittedFile: null,
        lateSubmission: false,
      });
      setSubmitData({ submissionText: "", file: null });
      setShowSubmitForm(false);
      setSuccess("Demo submission preview recorded.");
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append("submissionText", submitData.submissionText.trim());
      if (submitData.file) {
        formData.append("file", submitData.file);
      }

      const data = await studentService.submitAssignment(assignmentId, formData);
      if (!data?.success) {
        throw new Error(data?.message || "Assignment submission failed.");
      }

      if (data.submission) {
        setSubmission(data.submission);
      } else {
        const refreshed = await studentService.getAssignmentSubmission(
          assignmentId
        );
        setSubmission(refreshed?.submission || null);
      }

      setSubmitData({ submissionText: "", file: null });
      setShowSubmitForm(false);
      setSuccess("Assignment submitted successfully!");
      await refreshSummary?.();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to submit assignment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "Not specified";
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return "Invalid date";
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <LoadingState
        title="Loading Assignment"
        description="Fetching assignment brief and submission details..."
      />
    );
  }

  if (error && !assignment) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Unable to Load Assignment"
          message={error}
          onRetry={fetchAssignmentDetails}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => navigate("/student/dashboard/assignments")}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Assignments
          </button>
        </div>
      </div>
    );
  }

  if (!assignment) return null;

  const deadline = assignment.submissionDeadline || assignment.deadline;
  const deadlineDate = deadline ? new Date(deadline) : null;
  const overdue =
    deadlineDate &&
    !Number.isNaN(deadlineDate.getTime()) &&
    Date.now() > deadlineDate.getTime();
  const daysRemaining =
    deadlineDate && !Number.isNaN(deadlineDate.getTime())
      ? Math.ceil((deadlineDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : null;

  const normalizedStatus = String(submission?.status || "").toLowerCase();
  const isReviewed =
    normalizedStatus === "reviewed" || normalizedStatus === "graded";
  const canSubmit = !submission;
  const feedbackText =
    submission?.remarks || submission?.teacherRemarks || "";

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate("/student/dashboard/assignments")}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Assignments
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#2160F5] px-3 py-1 text-xs font-semibold text-white">
            {assignment.subject || "General"}
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            {assignment.course || "Class"} · Sec {assignment.section || "N/A"}
          </span>
        </div>
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-6 lg:col-span-2">
          <SectionCard
            title={assignment.title}
            subtitle={`Assigned on ${formatDate(assignment.createdAt)}`}
            action={
              <div className="flex items-center gap-2">
                <StatusBadge label={submission?.status || "Not Submitted"} />
                {overdue && !submission ? (
                  <StatusBadge label="Overdue" variant="danger" />
                ) : null}
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Maximum Marks</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {assignment.maxMarks ?? "Not specified"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Teacher</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {assignment.teacher
                    ? `${assignment.teacher.firstName || ""} ${
                        assignment.teacher.lastName || ""
                      }`.trim()
                    : "Not specified"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Deadline</p>
                <p
                  className={`mt-0.5 text-sm font-semibold ${
                    overdue ? "text-rose-600" : "text-slate-900"
                  }`}
                >
                  {formatDate(deadline)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Academic Group</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {assignment.course} · Sem {assignment.semester} · Sec{" "}
                  {assignment.section}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Description
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                  {assignment.description || "No description provided."}
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Instructions
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                  {assignment.instructions ||
                    "No specific instructions provided."}
                </p>
              </div>

              {assignment.attachment ? (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Attachment
                  </h3>
                  <a
                    href={resolveUploadUrl(assignment.attachment)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-[#2160F5] hover:bg-blue-50"
                  >
                    <FileText className="h-4 w-4" />
                    Download Attachment
                    <Download className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : null}
            </div>
          </SectionCard>

          {/* Submission Card */}
          <SectionCard title="Your Submission">
            {submission ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge label={submission.status} />
                    {submission.lateSubmission ? (
                      <StatusBadge label="Late" variant="warning" />
                    ) : null}
                  </div>
                  <span className="text-xs text-slate-500">
                    Submitted: {formatDate(submission.submittedAt)}
                  </span>
                </div>

                {submission.submissionText ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Your Response
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">
                      {submission.submissionText}
                    </p>
                  </div>
                ) : null}

                {submission.submittedFile ? (
                  <div>
                    <a
                      href={resolveUploadUrl(submission.submittedFile)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#2160F5] hover:bg-blue-50"
                    >
                      <FileText className="h-4 w-4" />
                      View Submitted File
                      <Eye className="h-3.5 w-3.5" />
                    </a>
                  </div>
                ) : null}

                {isReviewed ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Teacher Feedback & Marks
                    </h4>
                    <p className="text-sm text-slate-700">
                      {feedbackText || "No remarks provided."}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
                      <span className="text-slate-900">
                        Marks:{" "}
                        {submission.marks != null
                          ? `${submission.marks} / ${assignment.maxMarks}`
                          : "Not graded"}
                      </span>
                      {submission.grade ? (
                        <StatusBadge
                          label={`Grade ${submission.grade}`}
                          variant="success"
                        />
                      ) : null}
                      {submission.gradedByName ? (
                        <span className="font-normal text-slate-500">
                          Graded by {submission.gradedByName}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm text-slate-600">
                  {overdue
                    ? "This assignment is past its deadline. "
                    : ""}
                  You have not submitted this assignment yet.
                </p>
                {canSubmit ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setFileError("");
                      setShowSubmitForm(true);
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#2160F5] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Submit Assignment
                  </button>
                ) : null}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Sidebar Column */}
        <div className="space-y-6">
          <SectionCard title="Deadline Status">
            <p
              className={`text-base font-bold ${
                overdue ? "text-rose-600" : "text-slate-900"
              }`}
            >
              {formatDate(deadline)}
            </p>
            <div className="mt-2 flex items-center gap-2 text-xs">
              {overdue ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                  <AlertTriangle className="h-4 w-4" />
                  Past submission deadline
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Clock className="h-4 w-4 text-[#2160F5]" />
                  {daysRemaining === null
                    ? "No deadline specified"
                    : daysRemaining <= 0
                    ? "Due today"
                    : `${daysRemaining} day(s) remaining`}
                </span>
              )}
            </div>
          </SectionCard>

          {isReviewed ? (
            <SectionCard title="Grade Summary">
              <div className="text-center py-2">
                <p className="text-3xl font-bold text-[#2160F5]">
                  {submission.marks != null
                    ? `${submission.marks} / ${assignment.maxMarks}`
                    : "—"}
                </p>
                {submission.grade ? (
                  <p className="mt-2 text-2xl font-extrabold text-emerald-600">
                    Grade {submission.grade}
                  </p>
                ) : null}
              </div>
            </SectionCard>
          ) : null}
        </div>
      </div>

      {/* Submission Modal */}
      {showSubmitForm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => !submitting && setShowSubmitForm(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Submit Assignment
              </h3>
              <button
                type="button"
                onClick={() => setShowSubmitForm(false)}
                disabled={submitting}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close submission modal"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div>
                <label
                  htmlFor="submissionText"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Text Response
                </label>
                <textarea
                  id="submissionText"
                  rows={5}
                  value={submitData.submissionText}
                  onChange={(e) => {
                    setSubmitData((prev) => ({
                      ...prev,
                      submissionText: e.target.value,
                    }));
                    setError("");
                  }}
                  placeholder="Enter your assignment response or notes..."
                  required={!submitData.file}
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-900 outline-none focus:border-[#2160F5]"
                />
              </div>

              <div>
                <label
                  htmlFor="submissionFile"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Upload File (Optional · Max 10 MB)
                </label>
                <input
                  id="submissionFile"
                  type="file"
                  onChange={handleFileChange}
                  accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
                  disabled={submitting}
                  className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer"
                />
                {fileError ? (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">
                    {fileError}
                  </p>
                ) : null}
                {submitData.file ? (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700">
                    Selected: {submitData.file.name} (
                    {(submitData.file.size / 1024).toFixed(1)} KB)
                  </p>
                ) : null}
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitForm(false)}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Submitting..." : "Submit Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default StudentAssignmentDetail;
