import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  LifeBuoy,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from "lucide-react";

import API from "../../config/api";

const CATEGORIES = [
  "Attendance",
  "Assignments",
  "Examination Results",
  "Timetable",
  "Notifications",
  "Account & Login",
  "Portal Navigation",
  "General Academic",
  "Other",
];

const STATUSES = ["Pending", "In Progress", "Resolved", "Closed"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

const STATUS_BADGE_MAP = {
  Pending: { background: "#fef3c7", color: "#92400e" },
  "In Progress": { background: "#dbeafe", color: "#1d4ed8" },
  Resolved: { background: "#dcfce7", color: "#166534" },
  Closed: { background: "#e2e8f0", color: "#475569" },
};

const PRIORITY_BADGE_MAP = {
  Low: { background: "#f1f5f9", color: "#475569" },
  Medium: { background: "#dbeafe", color: "#1d4ed8" },
  High: { background: "#ffedd5", color: "#c2410c" },
  Urgent: { background: "#fee2e2", color: "#b91c1c" },
};

function AdminSupportQueries() {
  const navigate = useNavigate();

  const [queries, setQueries] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    inProgress: 0,
    resolved: 0,
    closed: 0,
  });
  const [authorizedInstitution, setAuthorizedInstitution] = useState("ALL");
  const [institutions, setInstitutions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [institutionFilter, setInstitutionFilter] = useState("");

  // Modal & detail management
  const [selectedQuery, setSelectedQuery] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [loadingTeachers, setLoadingTeachers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  const [updateForm, setUpdateForm] = useState({
    status: "Pending",
    assignedTeacherId: "",
    adminResponse: "",
  });

  const getToken = () =>
    localStorage.getItem("adminToken") ||
    sessionStorage.getItem("adminToken");

  const getAuthConfig = useCallback(
    () => ({
      headers: {
        Authorization: `Bearer ${getToken()}`,
      },
    }),
    []
  );

  const handleAuthError = useCallback(
    (err) => {
      if (err.response?.status === 401) {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("adminData");
        sessionStorage.removeItem("adminToken");
        sessionStorage.removeItem("adminData");
        navigate("/admin/login");
        return true;
      }
      return false;
    },
    [navigate]
  );

  const fetchInstitutions = useCallback(async () => {
    try {
      const res = await axios.get(
        `${API.admin}/institutions`,
        getAuthConfig()
      );
      setInstitutions(res.data?.institutions || []);
    } catch {
      // Non-blocking
    }
  }, [getAuthConfig]);

  const fetchQueries = useCallback(async () => {
    if (!getToken()) {
      navigate("/admin/login");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (roleFilter) params.role = roleFilter;
      if (institutionFilter) params.institutionCode = institutionFilter;

      const res = await axios.get(`${API.admin}/support-queries`, {
        ...getAuthConfig(),
        params,
      });

      setQueries(res.data?.queries || []);
      setSummary(
        res.data?.summary || {
          total: 0,
          pending: 0,
          inProgress: 0,
          resolved: 0,
          closed: 0,
        }
      );
      setAuthorizedInstitution(res.data?.authorizedInstitution || "ALL");
    } catch (err) {
      if (handleAuthError(err)) return;
      setError(
        err.response?.data?.message || "Unable to load support queries."
      );
    } finally {
      setLoading(false);
    }
  }, [
    categoryFilter,
    getAuthConfig,
    handleAuthError,
    institutionFilter,
    navigate,
    priorityFilter,
    roleFilter,
    search,
    statusFilter,
  ]);

  useEffect(() => {
    fetchInstitutions();
  }, [fetchInstitutions]);

  useEffect(() => {
    fetchQueries();
  }, [fetchQueries]);

  const openQueryModal = async (query) => {
    setSelectedQuery(query);
    setModalError("");
    setUpdateForm({
      status: query.status || "Pending",
      assignedTeacherId: query.assignedTeacher?._id || "",
      adminResponse: query.adminResponse || "",
    });

    try {
      setLoadingTeachers(true);
      const res = await axios.get(
        `${API.admin}/support-queries/teachers`,
        {
          ...getAuthConfig(),
          params: { institutionCode: query.institutionCode },
        }
      );
      setTeachers(res.data?.teachers || []);
    } catch {
      setTeachers([]);
    } finally {
      setLoadingTeachers(false);
    }
  };

  const handleSaveQueryUpdate = async (e) => {
    e.preventDefault();
    if (!selectedQuery) return;

    setSaving(true);
    setModalError("");
    setSuccessMsg("");

    try {
      const res = await axios.patch(
        `${API.admin}/support-queries/${selectedQuery._id}`,
        {
          status: updateForm.status,
          assignedTeacherId: updateForm.assignedTeacherId || null,
          adminResponse: updateForm.adminResponse,
        },
        getAuthConfig()
      );

      const notif = res.data?.notificationsSent || {};
      const notifiedNotes = [];
      if (notif.userNotified) notifiedNotes.push("User notified");
      if (notif.teacherNotified) notifiedNotes.push("Assigned teacher notified");

      const baseMsg =
        res.data?.message ||
        `Query ${selectedQuery.queryId} updated successfully.`;

      setSuccessMsg(
        notifiedNotes.length > 0
          ? `${baseMsg} (${notifiedNotes.join(" & ")})`
          : baseMsg
      );
      setSelectedQuery(null);
      await fetchQueries();
    } catch (err) {
      if (handleAuthError(err)) return;
      setModalError(
        err.response?.data?.message || "Unable to update support query."
      );
    } finally {
      setSaving(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setCategoryFilter("");
    setPriorityFilter("");
    setRoleFilter("");
    setInstitutionFilter("");
  };

  const summaryCards = [
    {
      title: "Total Queries",
      value: summary.total,
      caption: "All support tickets",
      icon: LifeBuoy,
      color: "blue",
    },
    {
      title: "Pending Queries",
      value: summary.pending,
      caption: "Awaiting action",
      icon: Clock,
      color: "orange",
    },
    {
      title: "In Progress",
      value: summary.inProgress,
      caption: "Currently being handled",
      icon: RefreshCw,
      color: "purple",
    },
    {
      title: "Resolved Queries",
      value: summary.resolved,
      caption: "Successfully resolved",
      icon: CheckCircle2,
      color: "green",
    },
  ];

  return (
    <div style={{ display: "grid", gap: "22px" }}>
      {/* Summary Cards */}
      <section className="admin-stats-grid">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div className="admin-stat-card" key={card.title}>
              <div className={`admin-stat-icon ${card.color}`}>
                <Icon size={23} />
              </div>
              <p>{card.title}</p>
              <h2>{card.value}</h2>
              <span>{card.caption}</span>
            </div>
          );
        })}
      </section>

      {/* Main Support Queries Panel */}
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Support Queries Management</h3>
            <p>
              {authorizedInstitution !== "ALL"
                ? `Showing queries for authorized institution: ${authorizedInstitution}`
                : "Review, respond to, and assign support queries across your institution"}
            </p>
          </div>

          <button
            type="button"
            onClick={fetchQueries}
            disabled={loading}
            style={primaryBtnStyle}
          >
            <RefreshCw size={16} className={loading ? "admin-spin" : ""} />
            Refresh
          </button>
        </div>

        {successMsg && (
          <div style={successBannerStyle}>
            <CheckCircle2 size={18} />
            {successMsg}
          </div>
        )}

        {error && (
          <div style={errorBannerStyle}>
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {/* Search & Filters */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: "12px",
            margin: "20px 0",
          }}
        >
          <div style={{ gridColumn: "span 2", minWidth: "220px", display: "flex", gap: "8px" }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Query ID, subject, user name or email..."
              style={inputStyle}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={inputStyle}
          >
            <option value="">All Statuses</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={inputStyle}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={inputStyle}
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            style={inputStyle}
          >
            <option value="">All Roles</option>
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
            <option value="parent">Parent</option>
          </select>

          {authorizedInstitution === "ALL" && institutions.length > 0 && (
            <select
              value={institutionFilter}
              onChange={(e) => setInstitutionFilter(e.target.value)}
              style={inputStyle}
            >
              <option value="">All Institutions</option>
              {institutions.map((inst) => (
                <option key={inst._id} value={inst.institutionCode}>
                  {inst.institutionName} ({inst.institutionCode})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={resetFilters}
            style={{ ...secondaryBtnStyle, justifyContent: "center" }}
          >
            <Search size={15} />
            Reset Filters
          </button>
        </div>

        {/* Table */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "50px 20px" }}>
            <RefreshCw size={28} className="admin-spin" />
            <p>Loading support queries...</p>
          </div>
        ) : queries.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 20px" }}>
            <LifeBuoy size={38} color="#94a3b8" />
            <h3>No support queries found</h3>
            <p style={{ color: "#64748b" }}>
              Submitted queries from students, teachers, and parents will appear here.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={tableStyle}>
              <thead>
                <tr style={{ background: "#f1f5f9" }}>
                  {[
                    "Query ID",
                    "Submitted By",
                    "Institution",
                    "Category",
                    "Subject",
                    "Priority",
                    "Assigned Teacher",
                    "Status",
                    "Created",
                    "Action",
                  ].map((heading) => (
                    <th key={heading} style={thStyle}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queries.map((q) => {
                  const statusStyle =
                    STATUS_BADGE_MAP[q.status] || STATUS_BADGE_MAP.Pending;
                  const priorityStyle =
                    PRIORITY_BADGE_MAP[q.priority] || PRIORITY_BADGE_MAP.Medium;
                  const teacherLabel = q.assignedTeacher
                    ? `${q.assignedTeacher.firstName} ${q.assignedTeacher.lastName}`
                    : "Unassigned";

                  return (
                    <tr key={q._id}>
                      <td style={tdStyle}>
                        <strong>{q.queryId}</strong>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: 600, color: "#1e293b" }}>
                          {q.createdBy?.name || "User"}
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b", textTransform: "capitalize" }}>
                          {q.createdBy?.role}
                          {q.createdBy?.userCode ? ` · ${q.createdBy.userCode}` : ""}
                        </div>
                      </td>
                      <td style={tdStyle}>{q.institutionCode}</td>
                      <td style={tdStyle}>{q.category}</td>
                      <td style={{ ...tdStyle, maxWidth: "240px", whiteSpace: "normal" }}>
                        {q.subject}
                      </td>
                      <td style={tdStyle}>
                        <span style={{ ...badgeStyle, ...priorityStyle }}>
                          {q.priority}
                        </span>
                      </td>
                      <td style={tdStyle}>{teacherLabel}</td>
                      <td style={tdStyle}>
                        <span style={{ ...badgeStyle, ...statusStyle }}>
                          {q.status}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        {q.createdAt
                          ? new Date(q.createdAt).toLocaleDateString("en-IN")
                          : "N/A"}
                      </td>
                      <td style={tdStyle}>
                        <button
                          type="button"
                          onClick={() => openQueryModal(q)}
                          style={{
                            ...primaryBtnStyle,
                            padding: "7px 12px",
                            fontSize: "12px",
                          }}
                        >
                          <Eye size={14} />
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Query Detail & Action Modal */}
      {selectedQuery && (
        <div
          style={modalOverlayStyle}
          onClick={() => !saving && setSelectedQuery(null)}
        >
          <div style={modalCardStyle} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "12px",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: "14px",
              }}
            >
              <div>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "#2160F5" }}>
                  {selectedQuery.queryId} · {selectedQuery.institutionCode}
                </span>
                <h3 style={{ margin: "4px 0 0", fontSize: "18px", color: "#0f172a" }}>
                  {selectedQuery.subject}
                </h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setSelectedQuery(null)}
                style={{
                  border: "none",
                  background: "#f1f5f9",
                  borderRadius: "8px",
                  padding: "6px",
                  cursor: "pointer",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                marginTop: "14px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                gap: "10px",
                background: "#f8fafc",
                padding: "12px",
                borderRadius: "10px",
                fontSize: "12px",
              }}
            >
              <div>
                <strong style={{ color: "#475569" }}>Submitted By:</strong>
                <div>
                  {selectedQuery.createdBy?.name} ({selectedQuery.createdBy?.role})
                </div>
              </div>
              <div>
                <strong style={{ color: "#475569" }}>Email / ID:</strong>
                <div>
                  {selectedQuery.createdBy?.email || "N/A"}
                  {selectedQuery.createdBy?.userCode
                    ? ` (${selectedQuery.createdBy.userCode})`
                    : ""}
                </div>
              </div>
              <div>
                <strong style={{ color: "#475569" }}>Category:</strong>
                <div>{selectedQuery.category}</div>
              </div>
              <div>
                <strong style={{ color: "#475569" }}>Priority:</strong>
                <div>{selectedQuery.priority}</div>
              </div>
            </div>

            <div style={{ marginTop: "14px" }}>
              <label style={labelStyle}>Issue Description</label>
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  padding: "12px",
                  fontSize: "13px",
                  color: "#334155",
                  whiteSpace: "pre-line",
                }}
              >
                {selectedQuery.description}
              </div>
            </div>

            {modalError && (
              <div style={{ ...errorBannerStyle, marginTop: "14px" }}>
                <AlertCircle size={16} />
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveQueryUpdate} style={{ marginTop: "16px", display: "grid", gap: "14px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "12px",
                }}
              >
                <div>
                  <label style={labelStyle}>Query Status</label>
                  <select
                    value={updateForm.status}
                    onChange={(e) =>
                      setUpdateForm((prev) => ({
                        ...prev,
                        status: e.target.value,
                      }))
                    }
                    style={inputStyle}
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>
                    <UserCheck
                      size={13}
                      style={{ verticalAlign: "middle", marginRight: "5px" }}
                    />
                    Assign to Teacher ({selectedQuery.institutionCode})
                  </label>
                  <select
                    value={updateForm.assignedTeacherId}
                    onChange={(e) =>
                      setUpdateForm((prev) => ({
                        ...prev,
                        assignedTeacherId: e.target.value,
                      }))
                    }
                    disabled={loadingTeachers}
                    style={inputStyle}
                  >
                    <option value="">
                      {loadingTeachers ? "Loading teachers..." : "Unassigned (Admin Handled)"}
                    </option>
                    {teachers.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.firstName} {t.lastName} ({t.teacherId} · {t.department})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={labelStyle}>Admin Response</label>
                <textarea
                  rows={4}
                  value={updateForm.adminResponse}
                  onChange={(e) =>
                    setUpdateForm((prev) => ({
                      ...prev,
                      adminResponse: e.target.value,
                    }))
                  }
                  maxLength={2000}
                  placeholder="Write your official response or resolution notes for the user..."
                  style={{ ...inputStyle, resize: "vertical" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setSelectedQuery(null)}
                  style={secondaryBtnStyle}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={primaryBtnStyle}
                >
                  <CheckCircle2 size={16} />
                  {saving ? "Saving..." : "Save Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #e2e8f0",
  borderRadius: "8px",
  outline: "none",
  background: "#ffffff",
  fontSize: "13px",
};

const labelStyle = {
  display: "block",
  fontSize: "12px",
  fontWeight: 600,
  color: "#475569",
  marginBottom: "6px",
};

const primaryBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "7px",
  padding: "10px 16px",
  border: "none",
  borderRadius: "8px",
  background: "#2160F5",
  color: "#ffffff",
  fontWeight: 600,
  fontSize: "13px",
  cursor: "pointer",
};

const secondaryBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "10px 16px",
  border: "1px solid #cbd5e1",
  borderRadius: "8px",
  background: "#ffffff",
  color: "#334155",
  fontWeight: 600,
  fontSize: "13px",
  cursor: "pointer",
};

const successBannerStyle = {
  padding: "12px",
  marginTop: "14px",
  background: "#dcfce7",
  color: "#166534",
  borderRadius: "8px",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  fontSize: "13px",
  fontWeight: 600,
};

const errorBannerStyle = {
  padding: "12px",
  marginTop: "14px",
  background: "#fef2f2",
  color: "#b91c1c",
  borderRadius: "8px",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  fontSize: "13px",
};

const tableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  minWidth: "1050px",
  textAlign: "left",
};

const thStyle = {
  padding: "13px 12px",
  fontSize: "12px",
  color: "#475569",
  borderBottom: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
};

const tdStyle = {
  padding: "13px 12px",
  fontSize: "13px",
  color: "#334155",
  borderBottom: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
};

const badgeStyle = {
  padding: "4px 10px",
  borderRadius: "20px",
  fontSize: "11px",
  fontWeight: 700,
  display: "inline-block",
};

const modalOverlayStyle = {
  position: "fixed",
  inset: 0,
  zIndex: 60,
  background: "rgba(15, 23, 42, 0.45)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "16px",
};

const modalCardStyle = {
  width: "100%",
  maxWidth: "660px",
  maxHeight: "90vh",
  overflowY: "auto",
  background: "#ffffff",
  borderRadius: "14px",
  padding: "22px",
  boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
};

export default AdminSupportQueries;