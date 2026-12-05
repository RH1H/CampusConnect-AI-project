
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";

import API from "../../config/api";
import leaveService, { getRoleToken } from "../../services/leaveService";

const STATUS_OPTIONS = ["all", "Pending", "Approved", "Rejected", "Cancelled"];

const STATUS_BADGE = {
  Pending: { bg: "#fef3c7", color: "#92400e" },
  Approved: { bg: "#dcfce7", color: "#166534" },
  Rejected: { bg: "#fee2e2", color: "#991b1b" },
  Cancelled: { bg: "#f1f5f9", color: "#475569" },
};

function AdminLeaveManagement() {
  const [leaves, setLeaves] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [authorizedInstitution, setAuthorizedInstitution] = useState("ALL");
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
  });

  const [filters, setFilters] = useState({
    institutionCode: "",
    course: "",
    department: "",
    academicYear: "",
    semester: "",
    section: "",
    status: "all",
    search: "",
    startDate: "",
    endDate: "",
  });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [auditModalLeave, setAuditModalLeave] = useState(null);
  const [docBusyId, setDocBusyId] = useState("");

  const loadInstitutions = useCallback(async () => {
    try {
      const token = getRoleToken("admin");
      const res = await axios.get(`${API.admin}/institutions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setInstitutions(res.data?.institutions || []);
    } catch {
      // Non-fatal if scoped admin cannot list all institutions
    }
  }, []);

  const loadLeaves = useCallback(async (activeFilters) => {
    setLoading(true);
    setError("");
    try {
      const cleanParams = {};
      Object.entries(activeFilters).forEach(([key, val]) => {
        if (val && val !== "all") {
          cleanParams[key] = String(val).trim();
        }
      });

      const res = await leaveService.getAdminLeaves(cleanParams);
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
        setAuthorizedInstitution(res.authorizedInstitution || "ALL");
      } else {
        setError(res?.message || "Failed to fetch leave records.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to fetch leave applications."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInstitutions();
    loadLeaves(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const handleApplyFilters = (e) => {
    e.preventDefault();
    loadLeaves(filters);
  };

  const handleResetFilters = () => {
    const cleared = {
      institutionCode: "",
      course: "",
      department: "",
      academicYear: "",
      semester: "",
      section: "",
      status: "all",
      search: "",
      startDate: "",
      endDate: "",
    };
    setFilters(cleared);
    loadLeaves(cleared);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      const cleanParams = {};
      Object.entries(filters).forEach(([key, val]) => {
        if (val && val !== "all") {
          cleanParams[key] = String(val).trim();
        }
      });

      const blob = await leaveService.exportAdminLeavesCsv(cleanParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const dateStr = new Date()
        .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
        .replace(/-/g, "");
      a.download = `leave-report-${dateStr}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to export CSV leave report."
      );
    } finally {
      setExporting(false);
    }
  };

  const handleOpenDocument = async (leave) => {
    setDocBusyId(leave._id);
    try {
      const blob = await leaveService.fetchSupportingDocumentBlob(
        leave._id,
        "admin"
      );
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to open supporting document."
      );
    } finally {
      setDocBusyId("");
    }
  };

  const isInstitutionLocked =
    authorizedInstitution && authorizedInstitution !== "ALL";

  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Leave Management & Audit Trail</h3>
          <p>
            Monitor student leave applications, review approval history, and
            export CSV reports
            {isInstitutionLocked
              ? ` · Scoped to ${authorizedInstitution}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => loadLeaves(filters)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              size={15}
              className={loading ? "admin-spin" : ""}
            />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <Download size={15} />
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="my-5 grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Applications</span>
            <FileText size={16} className="text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {summary.total}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
            <span>Pending</span>
            <Clock size={16} />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900">
            {summary.pending}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>Approved</span>
            <CheckCircle2 size={16} />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-900">
            {summary.approved}
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
            <span>Rejected</span>
            <XCircle size={16} />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-900">
            {summary.rejected}
          </p>
        </div>
      </div>

      {error ? (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Filters */}
      <form
        onSubmit={handleApplyFilters}
        className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Search Student / Leave ID
            </label>
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                name="search"
                value={filters.search}
                onChange={handleFilterChange}
                placeholder="Name, ID, LEV-..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Institution
            </label>
            {isInstitutionLocked ? (
              <input
                type="text"
                value={authorizedInstitution}
                readOnly
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600"
              />
            ) : (
              <select
                name="institutionCode"
                value={filters.institutionCode}
                onChange={handleFilterChange}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
              >
                <option value="">All Institutions</option>
                {institutions.map((inst) => (
                  <option
                    key={inst._id}
                    value={inst.institutionCode}
                  >
                    {inst.institutionCode} - {inst.institutionName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Course
            </label>
            <input
              type="text"
              name="course"
              value={filters.course}
              onChange={handleFilterChange}
              placeholder="e.g. B.Tech"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Department
            </label>
            <input
              type="text"
              name="department"
              value={filters.department}
              onChange={handleFilterChange}
              placeholder="e.g. CSE"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Academic Year
            </label>
            <input
              type="text"
              name="academicYear"
              value={filters.academicYear}
              onChange={handleFilterChange}
              placeholder="e.g. 2026-2027"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Semester
            </label>
            <input
              type="text"
              name="semester"
              value={filters.semester}
              onChange={handleFilterChange}
              placeholder="e.g. 1"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Section
            </label>
            <input
              type="text"
              name="section"
              value={filters.section}
              onChange={handleFilterChange}
              placeholder="e.g. A"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Status
            </label>
            <select
              name="status"
              value={filters.status}
              onChange={handleFilterChange}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === "all" ? "All Statuses" : status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              From Date
            </label>
            <input
              type="date"
              name="startDate"
              value={filters.startDate}
              onChange={handleFilterChange}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              To Date
            </label>
            <input
              type="date"
              name="endDate"
              value={filters.endDate}
              onChange={handleFilterChange}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleResetFilters}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Reset Filters
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Apply Filters
          </button>
        </div>
      </form>

      {/* Table */}
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          <RefreshCw size={24} className="admin-spin mx-auto mb-2" />
          Loading leave records...
        </div>
      ) : leaves.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          <FileText size={32} className="mx-auto mb-2 text-slate-400" />
          No leave applications match the selected filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-slate-600">
                <th className="px-3 py-3 font-semibold">Leave ID</th>
                <th className="px-3 py-3 font-semibold">Student</th>
                <th className="px-3 py-3 font-semibold">Institution</th>
                <th className="px-3 py-3 font-semibold">Cohort</th>
                <th className="px-3 py-3 font-semibold">Type & Dates</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-3 py-3 font-semibold">Reviewer / Remarks</th>
                <th className="px-3 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {leaves.map((leave) => {
                const badge = STATUS_BADGE[leave.status] || {
                  bg: "#f1f5f9",
                  color: "#475569",
                };
                return (
                  <tr key={leave._id} className="hover:bg-slate-50">
                    <td className="px-3 py-3 font-bold text-blue-700">
                      {leave.leaveId}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">
                        {leave.studentName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {leave.studentId} · by {leave.appliedByRole}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-medium">
                      {leave.institutionCode}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {leave.course} · {leave.department}
                      <div className="text-[11px] text-slate-500">
                        {leave.academicYear} · Sem {leave.semester} · Sec{" "}
                        {leave.section}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">
                        {leave.leaveType} ({leave.totalDays}d)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {leave.startDateKey} → {leave.endDateKey}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        style={{
                          background: badge.bg,
                          color: badge.color,
                          padding: "4px 10px",
                          borderRadius: "999px",
                          fontWeight: 600,
                          fontSize: "11px",
                        }}
                      >
                        {leave.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      <div>{leave.reviewedByName || "—"}</div>
                      {leave.teacherRemarks ? (
                        <div className="max-w-[220px] truncate text-[11px] text-slate-500">
                          {leave.teacherRemarks}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAuditModalLeave(leave)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <History size={13} />
                          Audit Trail
                        </button>
                        {leave.supportingDocument?.fileKey ? (
                          <button
                            type="button"
                            disabled={docBusyId === leave._id}
                            onClick={() => handleOpenDocument(leave)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye size={13} />
                            Doc
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Audit Trail Modal */}
      {auditModalLeave ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Audit Trail · {auditModalLeave.leaveId}
                </h4>
                <p className="text-xs text-slate-500">
                  {auditModalLeave.studentName} ({auditModalLeave.studentId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalLeave(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <p>
                <strong>Reason:</strong> {auditModalLeave.reason}
              </p>
              <p className="mt-1">
                <strong>Dates:</strong> {auditModalLeave.startDateKey} to{" "}
                {auditModalLeave.endDateKey} ({auditModalLeave.totalDays} day(s))
              </p>
            </div>

            <div className="mt-4 space-y-3">
              {(auditModalLeave.auditTrail || []).map((entry, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {entry.action} ({entry.actorRole})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {entry.timestamp
                        ? new Date(entry.timestamp).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })
                        : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">
                    Actor: {entry.actorName || entry.actorModel}
                  </p>
                  {entry.remarks ? (
                    <p className="mt-0.5 text-slate-600">
                      Notes: {entry.remarks}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default AdminLeaveManagement;