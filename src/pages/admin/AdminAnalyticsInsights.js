import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  Filter,
  PlayCircle,
  RefreshCw,
  Settings2,
  ShieldAlert,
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
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import API from "../../config/api";
import analyticsService from "../../services/analyticsService";

const RISK_COLORS = {
  low: "#16a34a",
  moderate: "#f59e0b",
  high: "#dc2626",
  insufficient_data: "#94a3b8",
};

const RISK_LABELS = {
  low: "Low Risk",
  moderate: "Moderate Risk",
  medium: "Moderate Risk",
  high: "High Risk",
  insufficient_data: "Insufficient Data",
};

function AdminAnalyticsInsights() {
  const [data, setData] = useState(null);
  const [institutions, setInstitutions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningEval, setRunningEval] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [breakdownView, setBreakdownView] = useState("department");

  const [filters, setFilters] = useState({
    institutionCode: "all",
    course: "all",
    department: "all",
    academicYear: "all",
    semester: "all",
    section: "all",
    subject: "all",
    startDate: "",
    endDate: "",
    riskCategory: "all",
  });

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    attendanceLow: 85,
    attendanceModerate: 75,
    marksLow: 75,
    marksModerate: 50,
    assignmentLow: 80,
    assignmentModerate: 60,
    missedThreshold: 2,
    declineDelta: 15,
    considerApprovedLeaveInAttendance: true,
  });

  const getAuthConfig = () => {
    const token =
      sessionStorage.getItem("adminToken") ||
      localStorage.getItem("adminToken");
    return { headers: { Authorization: `Bearer ${token}` } };
  };

  const loadMetadata = useCallback(async () => {
    try {
      const [instRes, subjRes] = await Promise.all([
        axios.get(`${API.admin}/institutions`, getAuthConfig()),
        axios.get(`${API.admin}/subjects`, getAuthConfig()),
      ]);
      setInstitutions(instRes.data?.institutions || []);
      setSubjects(subjRes.data?.subjects || []);
    } catch {
      // Non-blocking metadata load
    }
  }, []);

  const loadOverview = useCallback(async (activeFilters) => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      Object.entries(activeFilters).forEach(([k, v]) => {
        if (v && v !== "all") params[k] = v;
      });

      const res = await analyticsService.getAdminOverview(params);
      setData(res);

      if (res?.settings) {
        setSettingsForm({
          attendanceLow: res.settings.attendanceThresholds?.lowRiskMin ?? 85,
          attendanceModerate:
            res.settings.attendanceThresholds?.moderateRiskMin ?? 75,
          marksLow: res.settings.marksThresholds?.lowRiskMin ?? 75,
          marksModerate: res.settings.marksThresholds?.moderateRiskMin ?? 50,
          assignmentLow: res.settings.assignmentThresholds?.lowRiskMin ?? 80,
          assignmentModerate:
            res.settings.assignmentThresholds?.moderateRiskMin ?? 60,
          missedThreshold:
            res.settings.earlyWarningRules?.repeatedMissedAssignmentsThreshold ??
            2,
          declineDelta:
            res.settings.earlyWarningRules?.performanceDeclineDelta ?? 15,
          considerApprovedLeaveInAttendance:
            res.settings.earlyWarningRules
              ?.considerApprovedLeaveInAttendance !== false,
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load institutional analytics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadOverview(filters);
  }, [filters, loadOverview]);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetFilters = () => {
    setFilters({
      institutionCode: "all",
      course: "all",
      department: "all",
      academicYear: "all",
      semester: "all",
      section: "all",
      subject: "all",
      startDate: "",
      endDate: "",
      riskCategory: "all",
    });
  };

  const handleRunRiskEvaluation = async () => {
    setRunningEval(true);
    setNotice("");
    setError("");
    try {
      const payload =
        filters.institutionCode !== "all"
          ? { institutionCode: filters.institutionCode }
          : {};
      const res = await analyticsService.runRiskEvaluation("admin", payload);
      setNotice(
        `${res.message} Early warning notifications sent: ${
          res.notifications?.sent || 0
        } (duplicates skipped: ${res.notifications?.skippedDuplicates || 0}).`
      );
      await loadOverview(filters);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to run risk evaluation."
      );
    } finally {
      setRunningEval(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v && v !== "all") params[k] = v;
      });
      const blob = await analyticsService.exportAdminCsv(params);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `campusconnect-analytics-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to export analytics CSV."
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        institutionCode:
          filters.institutionCode !== "all" ? filters.institutionCode : "GLOBAL",
        attendanceThresholds: {
          lowRiskMin: Number(settingsForm.attendanceLow),
          moderateRiskMin: Number(settingsForm.attendanceModerate),
        },
        marksThresholds: {
          lowRiskMin: Number(settingsForm.marksLow),
          moderateRiskMin: Number(settingsForm.marksModerate),
        },
        assignmentThresholds: {
          lowRiskMin: Number(settingsForm.assignmentLow),
          moderateRiskMin: Number(settingsForm.assignmentModerate),
        },
        earlyWarningRules: {
          repeatedMissedAssignmentsThreshold: Number(
            settingsForm.missedThreshold
          ),
          performanceDeclineDelta: Number(settingsForm.declineDelta),
          considerApprovedLeaveInAttendance: Boolean(
            settingsForm.considerApprovedLeaveInAttendance
          ),
        },
      };
      const res = await analyticsService.updateAnalyticsSettings(payload);
      setNotice(res.message || "Risk thresholds updated.");
      setShowSettingsModal(false);
      await loadOverview(filters);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to save risk threshold settings."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const studentsList = data?.students || [];
  const uniqueCourses = Array.from(
    new Set(studentsList.map((s) => s.course).filter(Boolean))
  ).sort();
  const uniqueDepartments = Array.from(
    new Set(studentsList.map((s) => s.department).filter(Boolean))
  ).sort();
  const uniqueYears = Array.from(
    new Set(studentsList.map((s) => s.academicYear).filter(Boolean))
  ).sort();
  const uniqueSemesters = Array.from(
    new Set(studentsList.map((s) => s.semester).filter(Boolean))
  ).sort();
  const uniqueSections = Array.from(
    new Set(studentsList.map((s) => s.section).filter(Boolean))
  ).sort();
  const uniqueSubjects = Array.from(
    new Set(subjects.map((s) => s.name).filter(Boolean))
  ).sort();

  const riskPieData = data?.riskDistribution
    ? [
        { name: "Low Risk", key: "low", value: data.riskDistribution.low || 0 },
        {
          name: "Moderate Risk",
          key: "moderate",
          value: data.riskDistribution.moderate || 0,
        },
        { name: "High Risk", key: "high", value: data.riskDistribution.high || 0 },
        {
          name: "Insufficient Data",
          key: "insufficient_data",
          value: data.riskDistribution.insufficient_data || 0,
        },
      ].filter((d) => d.value > 0)
    : [];

  const breakdownChartData =
    breakdownView === "department"
      ? data?.departmentWisePerformance || []
      : breakdownView === "course"
      ? data?.courseWisePerformance || []
      : breakdownView === "semester"
      ? data?.semesterWisePerformance || []
      : (data?.subjectWisePerformance || []).map((s) => ({
          name: s.subject,
          averageAttendance: s.averageAttendance,
          averagePerformance: s.averagePerformance,
          assignmentCompletionRate: s.assignmentCompletionRate,
        }));

  return (
    <section className="admin-panel" style={{ padding: "24px" }}>
      <div
        className="admin-panel-heading"
        style={{ flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}
      >
        <div>
          <h3>Analytics & Insights</h3>
          <p>
            Institutional performance, early warning indicators, and configurable
            support thresholds
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            style={secondaryBtnStyle}
          >
            <Settings2 size={16} />
            Risk Thresholds
          </button>
          <button
            type="button"
            onClick={handleRunRiskEvaluation}
            disabled={runningEval}
            style={primaryBtnStyle}
          >
            <PlayCircle size={16} />
            {runningEval ? "Evaluating..." : "Run Risk Check"}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            style={successBtnStyle}
          >
            <Download size={16} />
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
          <button
            type="button"
            onClick={() => loadOverview(filters)}
            disabled={loading}
            style={secondaryBtnStyle}
          >
            <RefreshCw size={16} className={loading ? "admin-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={errorBannerStyle}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div style={successBannerStyle}>
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      {data && !data.kpis?.hasExamResultsData && (
        <div style={infoBannerStyle}>
          <AlertCircle size={17} />
          <span>
            Note: Standalone examination marks entry is not populated in MongoDB yet.
            Academic performance averages currently reflect available graded
            assessments and assignments without synthetic scores.
          </span>
        </div>
      )}

      {/* Filters */}
      <div style={filterBoxStyle}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "12px",
          }}
        >
          <strong
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "13px",
              color: "#334155",
            }}
          >
            <Filter size={15} />
            Institutional Filters
          </strong>
          <button
            type="button"
            onClick={handleResetFilters}
            style={{
              background: "transparent",
              border: "none",
              color: "#2160F5",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reset Filters
          </button>
        </div>

        <div style={filterGridStyle}>
          <select
            value={filters.institutionCode}
            onChange={(e) =>
              handleFilterChange("institutionCode", e.target.value)
            }
            style={selectStyle}
            disabled={
              data?.authorizedInstitution && data.authorizedInstitution !== "ALL"
            }
          >
            <option value="all">All Institutions</option>
            {institutions.map((inst) => (
              <option key={inst._id} value={inst.institutionCode}>
                {inst.institutionCode} - {inst.institutionName}
              </option>
            ))}
          </select>

          <select
            value={filters.course}
            onChange={(e) => handleFilterChange("course", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Courses</option>
            {uniqueCourses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filters.department}
            onChange={(e) => handleFilterChange("department", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Departments</option>
            {uniqueDepartments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={filters.academicYear}
            onChange={(e) => handleFilterChange("academicYear", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Academic Years</option>
            {uniqueYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={filters.semester}
            onChange={(e) => handleFilterChange("semester", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Semesters</option>
            {uniqueSemesters.map((s) => (
              <option key={s} value={s}>
                Semester {s}
              </option>
            ))}
          </select>

          <select
            value={filters.section}
            onChange={(e) => handleFilterChange("section", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Sections</option>
            {uniqueSections.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>

          <select
            value={filters.subject}
            onChange={(e) => handleFilterChange("subject", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Subjects</option>
            {uniqueSubjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <select
            value={filters.riskCategory}
            onChange={(e) => handleFilterChange("riskCategory", e.target.value)}
            style={selectStyle}
          >
            <option value="all">All Risk Categories</option>
            <option value="high">High Risk</option>
            <option value="moderate">Moderate Risk</option>
            <option value="low">Low Risk</option>
            <option value="insufficient_data">Insufficient Data</option>
          </select>

          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => handleFilterChange("startDate", e.target.value)}
            style={selectStyle}
            title="Start Date"
          />
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => handleFilterChange("endDate", e.target.value)}
            style={selectStyle}
            title="End Date"
          />
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: "50px 20px" }}>
          <RefreshCw size={28} className="admin-spin" />
          <p style={{ color: "#64748b", marginTop: "10px" }}>
            Computing institutional analytics from MongoDB...
          </p>
        </div>
      ) : !data ? null : (
        <>
          {/* KPI Cards */}
          <div style={kpiGridStyle}>
            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#eff6ff", color: "#2160F5" }}>
                <Users size={20} />
              </div>
              <p style={kpiLabelStyle}>Total Students</p>
              <h2 style={kpiValueStyle}>{data.kpis?.totalStudents ?? 0}</h2>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#ecfdf5", color: "#059669" }}>
                <TrendingUp size={20} />
              </div>
              <p style={kpiLabelStyle}>Average Attendance</p>
              <h2 style={kpiValueStyle}>
                {data.kpis?.averageAttendance ?? 0}%
              </h2>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#f5f3ff", color: "#7c3aed" }}>
                <BarChart3 size={20} />
              </div>
              <p style={kpiLabelStyle}>Avg Academic Performance</p>
              <h2 style={kpiValueStyle}>
                {data.kpis?.averageAcademicPerformance ?? 0}%
              </h2>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#fffbeb", color: "#d97706" }}>
                <CheckCircle2 size={20} />
              </div>
              <p style={kpiLabelStyle}>Assignment Completion</p>
              <h2 style={kpiValueStyle}>
                {data.kpis?.assignmentCompletionRate ?? 0}%
              </h2>
            </div>

            <div style={kpiCardStyle}>
              <div style={{ ...kpiIconStyle, background: "#fef2f2", color: "#dc2626" }}>
                <ShieldAlert size={20} />
              </div>
              <p style={kpiLabelStyle}>Students Needing Support</p>
              <h2 style={kpiValueStyle}>
                {data.kpis?.studentsRequiringSupport ?? 0}
              </h2>
            </div>
          </div>

          {/* Charts Row 1 */}
          <div style={chartsRowStyle}>
            <div style={chartCardStyle}>
              <h4 style={chartTitleStyle}>Monthly Attendance Trends</h4>
              {data.monthlyAttendanceTrends?.length > 0 ? (
                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer>
                    <LineChart data={data.monthlyAttendanceTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis domain={[0, 100]} fontSize={12} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="averageAttendance"
                        name="Attendance (%)"
                        stroke="#2160F5"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p style={emptyChartTextStyle}>
                  No attendance logs available for the selected filters.
                </p>
              )}
            </div>

            <div style={chartCardStyle}>
              <h4 style={chartTitleStyle}>Support Risk Distribution</h4>
              {riskPieData.length > 0 ? (
                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={riskPieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label
                      >
                        {riskPieData.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={RISK_COLORS[entry.key] || "#64748b"}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p style={emptyChartTextStyle}>
                  No student distribution data available yet.
                </p>
              )}
            </div>
          </div>

          {/* Charts Row 2: Department / Course / Semester / Subject */}
          <div style={{ ...chartCardStyle, marginBottom: "24px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
                marginBottom: "14px",
              }}
            >
              <h4 style={{ ...chartTitleStyle, margin: 0 }}>
                Cohort & Subject Performance Breakdown
              </h4>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {[
                  { id: "department", label: "Department-wise" },
                  { id: "course", label: "Course-wise" },
                  { id: "semester", label: "Semester-wise" },
                  { id: "subject", label: "Subject-wise" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBreakdownView(tab.id)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "8px",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      border: "1px solid #cbd5e1",
                      background:
                        breakdownView === tab.id ? "#2160F5" : "#ffffff",
                      color: breakdownView === tab.id ? "#ffffff" : "#475569",
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {breakdownChartData.length > 0 ? (
              <div style={{ width: "100%", height: 320 }}>
                <ResponsiveContainer>
                  <BarChart data={breakdownChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={12} />
                    <YAxis domain={[0, 100]} fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="averageAttendance"
                      name="Attendance (%)"
                      fill="#2160F5"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="averagePerformance"
                      name="Academic Marks (%)"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="assignmentCompletionRate"
                      name="Assignments (%)"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p style={emptyChartTextStyle}>
                No breakdown data available for the current filters.
              </p>
            )}
          </div>

          {/* Student Performance Table */}
          <div style={chartCardStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "14px",
              }}
            >
              <h4 style={{ ...chartTitleStyle, margin: 0 }}>
                Student Performance Records ({studentsList.length})
              </h4>
            </div>

            {studentsList.length === 0 ? (
              <p style={emptyChartTextStyle}>
                No students match the selected filters.
              </p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "980px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", textAlign: "left" }}>
                      {[
                        "Student ID",
                        "Name",
                        "Cohort",
                        "Attendance",
                        "Academic Avg",
                        "Assignments",
                        "Pending",
                        "Approved Leave",
                        "Support Category",
                        "Key Indicators",
                      ].map((h) => (
                        <th key={h} style={thStyle}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {studentsList.map((st) => (
                      <tr key={st._id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                        <td style={tdStyle}>
                          <strong>{st.studentId}</strong>
                        </td>
                        <td style={tdStyle}>{st.name}</td>
                        <td style={tdStyle}>
                          {st.course} · {st.department} (Sem {st.semester} / {st.section})
                        </td>
                        <td style={tdStyle}>
                          {st.attendancePercentage !== null
                            ? `${st.attendancePercentage}%`
                            : "No Data"}
                        </td>
                        <td style={tdStyle}>
                          {st.averageMarksPercentage !== null
                            ? `${st.averageMarksPercentage}%`
                            : "No Data"}
                        </td>
                        <td style={tdStyle}>
                          {st.assignmentCompletionRate !== null
                            ? `${st.assignmentCompletionRate}%`
                            : "No Data"}
                        </td>
                        <td style={tdStyle}>{st.pendingAssignments}</td>
                        <td style={tdStyle}>{st.approvedLeaveDays} day(s)</td>
                        <td style={tdStyle}>
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "11px",
                              fontWeight: 700,
                              background:
                                st.riskLevel === "high"
                                  ? "#fee2e2"
                                  : ["moderate", "medium"].includes(st.riskLevel)
                                  ? "#fef3c7"
                                  : st.riskLevel === "low"
                                  ? "#dcfce7"
                                  : "#f1f5f9",
                              color:
                                st.riskLevel === "high"
                                  ? "#b91c1c"
                                  : ["moderate", "medium"].includes(st.riskLevel)
                                  ? "#92400e"
                                  : st.riskLevel === "low"
                                  ? "#166534"
                                  : "#475569",
                            }}
                          >
                            {RISK_LABELS[st.riskLevel] || st.riskLevel}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, maxWidth: "260px", whiteSpace: "normal" }}>
                          {st.reasons?.length > 0
                            ? st.reasons.map((r) => r.description).join(" · ")
                            : "On track / awaiting records"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Configurable Risk Threshold Settings Modal */}
      {showSettingsModal && (
        <div
          style={modalOverlayStyle}
          onClick={() => setShowSettingsModal(false)}
        >
          <div style={modalBodyStyle} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: "12px",
                marginBottom: "16px",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "17px" }}>
                Configure Early Warning Thresholds
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSettings}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                <div>
                  <label style={labelStyle}>Attendance Low Risk Min (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.attendanceLow}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, attendanceLow: e.target.value })
                    }
                    style={selectStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Attendance Moderate Min (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.attendanceModerate}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        attendanceModerate: e.target.value,
                      })
                    }
                    style={selectStyle}
                    required
                  />
                </div>

                <div>
                  <label style={labelStyle}>Academic Marks Low Risk Min (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.marksLow}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, marksLow: e.target.value })
                    }
                    style={selectStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Academic Marks Moderate Min (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.marksModerate}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, marksModerate: e.target.value })
                    }
                    style={selectStyle}
                    required
                  />
                </div>

                <div>
                  <label style={labelStyle}>Assignments Low Risk Min (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.assignmentLow}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, assignmentLow: e.target.value })
                    }
                    style={selectStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Assignments Moderate Min (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={settingsForm.assignmentModerate}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        assignmentModerate: e.target.value,
                      })
                    }
                    style={selectStyle}
                    required
                  />
                </div>

                <div>
                  <label style={labelStyle}>Repeated Overdue Assignments Trigger</label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={settingsForm.missedThreshold}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, missedThreshold: e.target.value })
                    }
                    style={selectStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Performance Decline Alert Delta (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={settingsForm.declineDelta}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, declineDelta: e.target.value })
                    }
                    style={selectStyle}
                    required
                  />
                </div>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginTop: "14px",
                  fontSize: "13px",
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={settingsForm.considerApprovedLeaveInAttendance}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      considerApprovedLeaveInAttendance: e.target.checked,
                    })
                  }
                />
                Excuse approved leave dates in effective attendance policy calculation
              </label>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  marginTop: "20px",
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  style={secondaryBtnStyle}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  style={primaryBtnStyle}
                >
                  {savingSettings ? "Saving..." : "Save Thresholds"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

const primaryBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "9px 14px",
  borderRadius: "8px",
  border: "none",
  background: "#2160F5",
  color: "#ffffff",
  fontWeight: 600,
  fontSize: "13px",
  cursor: "pointer",
};

const successBtnStyle = {
  ...primaryBtnStyle,
  background: "#16a34a",
};

const secondaryBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  padding: "9px 14px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  color: "#334155",
  fontWeight: 600,
  fontSize: "13px",
  cursor: "pointer",
};

const errorBannerStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "12px",
  borderRadius: "8px",
  background: "#fef2f2",
  color: "#b91c1c",
  marginBottom: "14px",
  fontSize: "13px",
};

const successBannerStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "12px",
  borderRadius: "8px",
  background: "#dcfce7",
  color: "#166534",
  marginBottom: "14px",
  fontSize: "13px",
};

const infoBannerStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "12px",
  borderRadius: "8px",
  background: "#eff6ff",
  color: "#1d4ed8",
  marginBottom: "16px",
  fontSize: "13px",
};

const filterBoxStyle = {
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "16px",
  marginBottom: "22px",
};

const filterGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
  gap: "10px",
};

const selectStyle = {
  width: "100%",
  padding: "9px 10px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  fontSize: "13px",
  color: "#0f172a",
};

const kpiGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
  gap: "14px",
  marginBottom: "22px",
};

const kpiCardStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "16px",
};

const kpiIconStyle = {
  width: "38px",
  height: "38px",
  borderRadius: "10px",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  marginBottom: "10px",
};

const kpiLabelStyle = {
  margin: "0 0 4px",
  fontSize: "12px",
  color: "#64748b",
  fontWeight: 600,
};

const kpiValueStyle = {
  margin: 0,
  fontSize: "24px",
  fontWeight: 700,
  color: "#0f172a",
};

const chartsRowStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
  gap: "18px",
  marginBottom: "22px",
};

const chartCardStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "18px",
};

const chartTitleStyle = {
  margin: "0 0 14px",
  fontSize: "15px",
  fontWeight: 700,
  color: "#0f172a",
};

const emptyChartTextStyle = {
  textAlign: "center",
  color: "#64748b",
  fontSize: "13px",
  padding: "40px 10px",
};

const thStyle = {
  padding: "12px 10px",
  fontSize: "12px",
  color: "#475569",
  borderBottom: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
};

const tdStyle = {
  padding: "12px 10px",
  fontSize: "13px",
  color: "#334155",
  whiteSpace: "nowrap",
};

const modalOverlayStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.55)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "16px",
  zIndex: 60,
};

const modalBodyStyle = {
  background: "#ffffff",
  borderRadius: "14px",
  padding: "22px",
  width: "100%",
  maxWidth: "600px",
  maxHeight: "90vh",
  overflowY: "auto",
};

const labelStyle = {
  display: "block",
  fontSize: "12px",
  fontWeight: 600,
  color: "#475569",
  marginBottom: "6px",
};

export default AdminAnalyticsInsights;