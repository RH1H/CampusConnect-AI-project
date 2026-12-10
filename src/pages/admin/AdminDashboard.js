import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import API from "../../config/api";

import AdminSubjects from "./AdminSubjects";
import AdminSupportQueries from "./AdminSupportQueries";
import AdminAcademicCalendar from "./AdminAcademicCalendar";
import AdminLeaveManagement from "./AdminLeaveManagement";
import AdminAnalyticsInsights from "./AdminAnalyticsInsights";
import AdminAILearningAnalytics from "./AdminAILearningAnalytics";

import {
  LayoutDashboard,
  Users,
  GraduationCap,
  UserRound,
  Building2,
  ClipboardList,
  FileCheck,
  BookOpen,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  ChevronRight,
  Clock,
  CheckCircle2,
  TrendingUp,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  LifeBuoy,
  CalendarDays,
  BarChart3,
  BrainCircuit,
} from "lucide-react";


import "./AdminDashboard.css";

const API_URL = API.admin; // Use the admin API base URL from the config

function AdminDashboard() {
  const navigate = useNavigate();

  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Dashboard statistics
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    totalParents: 0,
    totalInstitutions: 0,
    pendingTeachers: 0,
    pendingParents: 0,
    pendingApprovals: 0,
  });

  // Registration records
  const [teachers, setTeachers] = useState([]);
  const [parents, setParents] = useState([]);
  const [students, setStudents] = useState([]);

  // Student search
  const [studentSearch, setStudentSearch] = useState("");
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentError, setStudentError] = useState("");

  // Dashboard loading
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // All registered teachers and parents
  const [allTeachers, setAllTeachers] = useState([]);
  const [allParents, setAllParents] = useState([]);

  const [managementLoading, setManagementLoading] = useState(false);
  const [managementError, setManagementError] = useState("");

  // Action loading
  const [actionId, setActionId] = useState("");

  // Parent verification
  const [verifiedParents, setVerifiedParents] = useState({});

  // Academic management
  const [activeTeachers, setActiveTeachers] = useState([]);
  const [assignments, setAssignments] = useState([]);

  const [academicLoading, setAcademicLoading] = useState(false);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [academicError, setAcademicError] = useState("");
  const [academicSuccess, setAcademicSuccess] = useState("");

  const [selectedTeacherId, setSelectedTeacherId] = useState("");

  const [assignmentForm, setAssignmentForm] = useState({
    course: "",
    academicYear: "",
    semester: "",
    section: "",
    subject: "",
  });

  // BACKEND-CONNECTED ATTENDANCE STATE
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  // BACKEND-CONNECTED NOTIFICATIONS STATE
  const [notificationsList, setNotificationsList] = useState([]);
  const [newNotif, setNewNotif] = useState({ title: "", message: "", type: "System" });
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);

  // BACKEND-CONNECTED SETTINGS STATE
  const [adminSettings, setAdminSettings] = useState({
    institutionName: "",
    adminEmail: "",
    supportPhone: "",
    allowTeacherSelfReg: true,
    requireParentVerification: true,
    maintenanceMode: false,
    aiModelEngine: "GPT-4o Academic Core",
  });
  const [settingsSuccess, setSettingsSuccess] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(false);

  const menuItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Analytics & Insights", icon: BarChart3 },
    { name: "AI Learning Analytics", icon: BrainCircuit },
    { name: "Students", icon: Users },
    { name: "Teachers", icon: GraduationCap },
    { name: "Parents", icon: UserRound },
    { name: "Institutions", icon: Building2 },
    { name: "Attendance", icon: ClipboardList },
    {name: "Leave Management", icon: FileCheck },
    { name: "Academics", icon: BookOpen },
    { name: "Subjects", icon: BookOpen },

    // New menu item for Academic Calendar
    { name: "Calendar & Exams", icon: CalendarDays },

    { name: "Support Queries", icon: LifeBuoy },
    { name: "Notifications", icon: Bell },
    { name: "Settings", icon: Settings },
  ];

  // Institution management
  const [institutions, setInstitutions] = useState([]);
  const [institutionSearch, setInstitutionSearch] = useState("");
  const [institutionLoading, setInstitutionLoading] = useState(false);
  const [institutionSaving, setInstitutionSaving] = useState(false);
  const [institutionError, setInstitutionError] = useState("");
  const [institutionSuccess, setInstitutionSuccess] = useState("");
  const [editingInstitutionId, setEditingInstitutionId] = useState("");

  const [institutionForm, setInstitutionForm] = useState({
    institutionCode: "",
    institutionName: "",
    institutionType: "Engineering College",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    status: "Active",
  });

  // GET ADMIN TOKEN
  const getToken = () => {
    return (
      localStorage.getItem("adminToken") ||
      sessionStorage.getItem("adminToken")
    );
  };

  // API AUTHORIZATION
  const getAuthConfig = useCallback(() => {
    const token = getToken();
    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  }, []);

  // HANDLE AUTH ERRORS
  const handleAuthError = useCallback((err) => {
    if (
      err.response?.status === 401 ||
      err.response?.status === 403
    ) {
      localStorage.removeItem("adminToken");
      localStorage.removeItem("adminData");
      sessionStorage.removeItem("adminToken");
      sessionStorage.removeItem("adminData");

      navigate("/admin/login");
      return true;
    }

    return false;
  }, [navigate]);

  // FETCH DASHBOARD DATA
  const fetchDashboardData = useCallback(
    async (showLoader = true) => {
      const token = getToken();

      if (!token) {
        navigate("/admin/login");
        return;
      }

      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        const [
          statsResponse,
          teachersResponse,
          parentsResponse,
        ] = await Promise.all([
          axios.get(
            `${API_URL}/dashboard-stats`,
            getAuthConfig()
          ),
          axios.get(
            `${API_URL}/teachers/pending`,
            getAuthConfig()
          ),
          axios.get(
            `${API_URL}/parents/pending`,
            getAuthConfig()
          ),
        ]);

        setStats(statsResponse.data.stats);
        setTeachers(teachersResponse.data.teachers || []);
        setParents(parentsResponse.data.parents || []);
      } catch (err) {
        console.error("Dashboard loading error:", err);

        if (handleAuthError(err)) return;

        setError(
          err.response?.data?.message ||
            "Unable to load dashboard data. Please check your backend."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [navigate, getAuthConfig, handleAuthError]
  );

  // FETCH ALL REGISTERED TEACHERS AND PARENTS
  const fetchAllManagementData = useCallback(async () => {
    if (!getToken()) {
      navigate("/admin/login");
      return;
    }

    setManagementLoading(true);
    setManagementError("");

    try {
      const [teachersResponse, parentsResponse] = await Promise.all([
        axios.get(`${API_URL}/teachers`, getAuthConfig()),
        axios.get(`${API_URL}/parents`, getAuthConfig()),
      ]);

      setAllTeachers(teachersResponse.data.teachers || []);
      setAllParents(parentsResponse.data.parents || []);
    } catch (err) {
      console.error("Management data loading error:", err);

      if (handleAuthError(err)) return;

      setManagementError(
        err.response?.data?.message ||
          "Unable to load registered teachers and parents."
      );
    } finally {
      setManagementLoading(false);
    }
  }, [navigate, getAuthConfig, handleAuthError]);

  // FETCH ALL STUDENTS
  const fetchStudents = useCallback(
    async (search = "") => {
      if (!getToken()) {
        navigate("/admin/login");
        return;
      }

      setStudentsLoading(true);
      setStudentError("");

      try {
        const response = await axios.get(
          `${API_URL}/students`,
          {
            ...getAuthConfig(),
            params: search.trim()
              ? { search: search.trim() }
              : {},
          }
        );

        setStudents(response.data.students || []);
      } catch (err) {
        console.error("Student loading error:", err);

        if (handleAuthError(err)) return;

        setStudentError(
          err.response?.data?.message ||
            "Unable to load student details."
        );
      } finally {
        setStudentsLoading(false);
      }
    },
    [navigate, getAuthConfig, handleAuthError]
  );

  // FETCH ALL INSTITUTIONS
  const fetchInstitutions = useCallback(
    async (search = "") => {
      if (!getToken()) {
        navigate("/admin/login");
        return;
      }

      setInstitutionLoading(true);
      setInstitutionError("");

      try {
        const response = await axios.get(
          `${API_URL}/institutions`,
          {
            ...getAuthConfig(),
            params: search.trim()
              ? { search: search.trim() }
              : {},
          }
        );

        setInstitutions(response.data.institutions || []);
      } catch (err) {
        console.error("Institution loading error:", err);

        if (handleAuthError(err)) return;

        setInstitutionError(
          err.response?.data?.message ||
            "Unable to load institution records."
        );
      } finally {
        setInstitutionLoading(false);
      }
    },
    [navigate, getAuthConfig, handleAuthError]
  );

  // FETCH BACKEND ATTENDANCE SUMMARY
  const fetchAttendanceData = useCallback(async () => {
    if (!getToken()) return;
    setAttendanceLoading(true);
    try {
      const res = await axios.get(`${API_URL}/attendance-summary`, getAuthConfig());
      setAttendanceRecords(res.data.attendance || []);
    } catch (err) {
      console.error("Failed to fetch attendance summary:", err);
    } finally {
      setAttendanceLoading(false);
    }
  }, [getAuthConfig]);

  // FETCH BACKEND NOTIFICATIONS & SETTINGS
  const fetchSystemData = useCallback(async () => {
    if (!getToken()) return;
    setNotificationLoading(true);
    setSettingsLoading(true);
    try {
      const [notifRes, settingsRes] = await Promise.all([
        axios.get(`${API_URL}/notifications`, getAuthConfig()).catch(() => ({ data: { notifications: [] } })),
        axios.get(`${API_URL}/settings`, getAuthConfig()).catch(() => ({ data: { settings: null } })),
      ]);
      setNotificationsList(notifRes.data.notifications || []);
      if (settingsRes.data.settings) {
        setAdminSettings(settingsRes.data.settings);
      }
    } catch (err) {
      console.error("Failed to load platform settings/notifications:", err);
    } finally {
      setNotificationLoading(false);
      setSettingsLoading(false);
    }
  }, [getAuthConfig]);

  // HANDLE INSTITUTION FORM INPUTS
  const handleInstitutionChange = (e) => {
    const { name, value } = e.target;

    setInstitutionForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // RESET INSTITUTION FORM
  const resetInstitutionForm = () => {
    setInstitutionForm({
      institutionCode: "",
      institutionName: "",
      institutionType: "Engineering College",
      email: "",
      phone: "",
      address: "",
      city: "",
      state: "",
      status: "Active",
    });

    setEditingInstitutionId("");
    setInstitutionError("");
  };

  // CREATE OR UPDATE INSTITUTION
  const handleSaveInstitution = async (e) => {
    e.preventDefault();

    if (
      !institutionForm.institutionCode.trim() ||
      !institutionForm.institutionName.trim()
    ) {
      setInstitutionError(
        "Institution code and institution name are required."
      );
      return;
    }

    setInstitutionSaving(true);
    setInstitutionError("");
    setInstitutionSuccess("");

    const payload = {
      ...institutionForm,
      institutionCode: institutionForm.institutionCode
        .trim()
        .toUpperCase(),
      institutionName: institutionForm.institutionName.trim(),
    };

    try {
      let response;

      if (editingInstitutionId) {
        response = await axios.put(
          `${API_URL}/institutions/${editingInstitutionId}`,
          payload,
          getAuthConfig()
        );
      } else {
        response = await axios.post(
          `${API_URL}/institutions`,
          payload,
          getAuthConfig()
        );
      }

      setInstitutionSuccess(
        response.data.message ||
          "Institution saved successfully."
      );

      resetInstitutionForm();

      await fetchInstitutions(institutionSearch);
      await fetchDashboardData(false);
    } catch (err) {
      console.error("Save institution error:", err);

      if (handleAuthError(err)) return;

      setInstitutionError(
        err.response?.data?.message ||
          "Unable to save institution."
      );
    } finally {
      setInstitutionSaving(false);
    }
  };

  // LOAD INSTITUTION DETAILS FOR EDITING
  const handleEditInstitution = (institution) => {
    setEditingInstitutionId(institution._id);

    setInstitutionForm({
      institutionCode: institution.institutionCode || "",
      institutionName: institution.institutionName || "",
      institutionType:
        institution.institutionType || "Engineering College",
      email: institution.email || "",
      phone: institution.phone || "",
      address: institution.address || "",
      city: institution.city || "",
      state: institution.state || "",
      status: institution.status || "Active",
    });

    setInstitutionError("");
    setInstitutionSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // ACTIVATE / DEACTIVATE INSTITUTION
  const handleInstitutionStatus = async (institution) => {
    const newStatus =
      institution.status === "Active" ? "Inactive" : "Active";

    if (
      !window.confirm(
        `Are you sure you want to mark ${institution.institutionName} as ${newStatus}?`
      )
    ) {
      return;
    }

    setInstitutionError("");
    setInstitutionSuccess("");
    setActionId(institution._id);

    try {
      const response = await axios.patch(
        `${API_URL}/institutions/${institution._id}/status`,
        { status: newStatus },
        getAuthConfig()
      );

      setInstitutionSuccess(
        response.data.message ||
          "Institution status updated successfully."
      );

      await fetchInstitutions(institutionSearch);
      await fetchDashboardData(false);
    } catch (err) {
      console.error("Institution status error:", err);

      if (handleAuthError(err)) return;

      setInstitutionError(
        err.response?.data?.message ||
          "Unable to update institution status."
      );
    } finally {
      setActionId("");
    }
  };

  // DELETE INSTITUTION
  const handleDeleteInstitution = async (institution) => {
    if (
      !window.confirm(
        `Are you sure you want to delete ${institution.institutionName}? This action cannot be undone.`
      )
    ) {
      return;
    }

    setActionId(institution._id);
    setInstitutionError("");
    setInstitutionSuccess("");

    try {
      const response = await axios.delete(
        `${API_URL}/institutions/${institution._id}`,
        getAuthConfig()
      );

      setInstitutionSuccess(
        response.data.message ||
          "Institution deleted successfully."
      );

      if (editingInstitutionId === institution._id) {
        resetInstitutionForm();
      }

      await fetchInstitutions(institutionSearch);
      await fetchDashboardData(false);
    } catch (err) {
      console.error("Delete institution error:", err);

      if (handleAuthError(err)) return;

      setInstitutionError(
        err.response?.data?.message ||
          "Unable to delete institution."
      );
    } finally {
      setActionId("");
    }
  };

  // FETCH ACADEMIC DATA
  const fetchAcademicData = useCallback(async () => {
    if (!getToken()) {
      navigate("/admin/login");
      return;
    }

    setAcademicLoading(true);
    setAcademicError("");

    try {
      const [teachersResponse, assignmentsResponse] =
        await Promise.all([
          axios.get(
            `${API_URL}/teacher-assignments/teachers`,
            getAuthConfig()
          ),
          axios.get(
            `${API_URL}/teacher-assignments`,
            getAuthConfig()
          ),
        ]);

      setActiveTeachers(
        teachersResponse.data.teachers || []
      );

      setAssignments(
        assignmentsResponse.data.assignments || []
      );
    } catch (err) {
      console.error("Academics loading error:", err);

      if (handleAuthError(err)) return;

      setAcademicError(
        err.response?.data?.message ||
          "Unable to load academic information."
      );
    } finally {
      setAcademicLoading(false);
    }
  }, [navigate, getAuthConfig, handleAuthError]);

  // HANDLE ASSIGNMENT FORM INPUTS
  const handleAssignmentChange = (e) => {
    const { name, value } = e.target;

    setAssignmentForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // CREATE TEACHER ASSIGNMENT
  const handleCreateAssignment = async (e) => {
    e.preventDefault();

    const selectedTeacher = activeTeachers.find(
      (teacher) => teacher.teacherId === selectedTeacherId
    );

    if (!selectedTeacher) {
      setAcademicError("Please select a teacher.");
      return;
    }

    if (
      !assignmentForm.course.trim() ||
      !assignmentForm.academicYear.trim() ||
      !assignmentForm.semester.trim() ||
      !assignmentForm.section.trim() ||
      !assignmentForm.subject.trim()
    ) {
      setAcademicError(
        "Please complete all assignment fields."
      );
      return;
    }

    setAssignmentSaving(true);
    setAcademicError("");
    setAcademicSuccess("");

    try {
      const response = await axios.post(
        `${API_URL}/teacher-assignments`,
        {
          teacherId: selectedTeacher.teacherId,
          institutionCode: selectedTeacher.institutionCode,
          course: assignmentForm.course.trim(),
          department: selectedTeacher.department,
          academicYear: assignmentForm.academicYear.trim(),
          semester: assignmentForm.semester.trim(),
          section: assignmentForm.section.trim(),
          subject: assignmentForm.subject.trim(),
        },
        getAuthConfig()
      );

      setAcademicSuccess(
        response.data.message ||
          "Teacher assigned successfully."
      );

      setAssignmentForm({
        course: "",
        academicYear: "",
        semester: "",
        section: "",
        subject: "",
      });

      setSelectedTeacherId("");

      await fetchAcademicData();
    } catch (err) {
      console.error("Create assignment error:", err);

      if (handleAuthError(err)) return;

      setAcademicError(
        err.response?.data?.message ||
          "Unable to create teacher assignment."
      );
    } finally {
      setAssignmentSaving(false);
    }
  };

  // LOAD DASHBOARD
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // TRIGGER CONDITIONAL FETCHES UPON TAB NAVIGATION
  useEffect(() => {
    if (activeMenu === "Students") fetchStudents();
    if (activeMenu === "Teachers" || activeMenu === "Parents") fetchAllManagementData();
    if (activeMenu === "Academics") fetchAcademicData();
    if (activeMenu === "Institutions") fetchInstitutions();
    if (activeMenu === "Attendance") fetchAttendanceData();
    if (activeMenu === "Notifications" || activeMenu === "Settings") fetchSystemData();
  }, [activeMenu, fetchStudents, fetchAllManagementData, fetchAcademicData, fetchInstitutions, fetchAttendanceData, fetchSystemData]);

  // APPROVE / REJECT TEACHER
  const updateTeacherStatus = async (teacherId, status) => {
    const action = status === "Active" ? "approve" : "reject";

    if (
      !window.confirm(
        `Are you sure you want to ${action} this teacher?`
      )
    ) {
      return;
    }

    setActionId(teacherId);
    setError("");

    try {
      const response = await axios.patch(
        `${API_URL}/teachers/${teacherId}/status`,
        { status },
        getAuthConfig()
      );

      alert(response.data.message);
      await fetchDashboardData(false);
    } catch (err) {
      console.error("Teacher approval error:", err);

      if (handleAuthError(err)) return;

      setError(
        err.response?.data?.message ||
          "Unable to update teacher status."
      );
    } finally {
      setActionId("");
    }
  };

  // VERIFY PARENT RELATIONSHIP
  const toggleParentVerification = (parentId) => {
    setVerifiedParents((previous) => ({
      ...previous,
      [parentId]: !previous[parentId],
    }));
  };

  // APPROVE / REJECT PARENT
  const updateParentStatus = async (parentId, status) => {
    const isApproval = status === "Active";

    if (isApproval && !verifiedParents[parentId]) {
      alert(
        "Please confirm that the institution has verified this parent's relationship with the student."
      );
      return;
    }

    const action = isApproval ? "approve" : "reject";

    if (
      !window.confirm(
        `Are you sure you want to ${action} this parent?`
      )
    ) {
      return;
    }

    setActionId(parentId);
    setError("");

    try {
      const response = await axios.patch(
        `${API_URL}/parents/${parentId}/status`,
        {
          status,
          relationshipVerified: isApproval,
        },
        getAuthConfig()
      );

      alert(response.data.message);

      setVerifiedParents((previous) => {
        const updated = { ...previous };
        delete updated[parentId];
        return updated;
      });

      await fetchDashboardData(false);
    } catch (err) {
      console.error("Parent approval error:", err);

      if (handleAuthError(err)) return;

      setError(
        err.response?.data?.message ||
          "Unable to update parent status."
      );
    } finally {
      setActionId("");
    }
  };

  // ADMIN LOGOUT
  const handleLogout = () => {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("adminData");

    sessionStorage.removeItem("adminToken");
    sessionStorage.removeItem("adminData");

    navigate("/admin/login");
  };

  // STATISTICS CARDS
  const statCards = [
    {
      title: "Total Students",
      value: stats.totalStudents,
      change: "Registered students",
      icon: Users,
      color: "blue",
    },
    {
      title: "Total Teachers",
      value: stats.totalTeachers,
      change: "Registered teachers",
      icon: GraduationCap,
      color: "green",
    },
    {
      title: "Total Parents",
      value: stats.totalParents,
      change: "Registered parents",
      icon: UserRound,
      color: "purple",
    },
    {
      title: "Total Institutions",
      value: stats.totalInstitutions,
      change: "Registered institutions",
      icon: Building2,
      color: "blue",
    },
    {
      title: "Pending Approvals",
      value: stats.pendingApprovals,
      change: "Awaiting verification",
      icon: Clock,
      color: "orange",
    },
  ];

  // TEACHER APPROVAL CARD
  const renderTeacherCard = (teacher) => {
    const busy = actionId === teacher._id;

    return (
      <div
        className="admin-approval-card"
        key={teacher._id}
        style={approvalCardStyle}
      >
        <div style={flexBetweenStyle}>
          <div>
            <h4 style={{ margin: "0 0 8px" }}>
              {teacher.firstName} {teacher.lastName}
            </h4>

            <p style={detailStyle}>
              <strong>Teacher ID:</strong>{" "}
              {teacher.teacherId || "N/A"}
            </p>

            <p style={detailStyle}>
              <strong>Email:</strong> {teacher.email}
            </p>

            <p style={detailStyle}>
              <strong>Department:</strong>{" "}
              {teacher.department || "N/A"}
            </p>

            <p style={detailStyle}>
              <strong>Qualification:</strong>{" "}
              {teacher.qualification || "N/A"}
            </p>

            <p style={detailStyle}>
              <strong>Subjects:</strong>{" "}
              {Array.isArray(teacher.subjects)
                ? teacher.subjects.join(", ")
                : teacher.subjects || "N/A"}
            </p>
          </div>

          <span className="admin-pending-badge">
            <Clock size={14} />
            Pending
          </span>
        </div>

        <div style={actionButtonsStyle}>
          <button
            disabled={busy}
            onClick={() =>
              updateTeacherStatus(teacher._id, "Active")
            }
            style={approvalButtonStyle}
          >
            <CheckCircle2 size={16} />
            {busy ? "Processing..." : "Approve"}
          </button>

          <button
            disabled={busy}
            onClick={() =>
              updateTeacherStatus(teacher._id, "Inactive")
            }
            style={rejectButtonStyle}
          >
            <X size={16} />
            Reject
          </button>
        </div>
      </div>
    );
  };

  // PARENT APPROVAL CARD
  const renderParentCard = (parent) => {
    const busy = actionId === parent._id;
    const student = parent.student;

    return (
      <div
        className="admin-approval-card"
        key={parent._id}
        style={approvalCardStyle}
      >
        <div style={flexBetweenStyle}>
          <div>
            <h4 style={{ margin: "0 0 8px" }}>
              {parent.firstName} {parent.lastName}
            </h4>

            <p style={detailStyle}>
              <strong>Email:</strong> {parent.email}
            </p>

            <p style={detailStyle}>
              <strong>Mobile:</strong>{" "}
              {parent.mobile || "N/A"}
            </p>

            <p style={detailStyle}>
              <strong>Relationship:</strong>{" "}
              {parent.relationship || "N/A"}
            </p>

            <p style={detailStyle}>
              <strong>Student ID:</strong>{" "}
              {student?.studentId || "Student not found"}
            </p>

            <p style={detailStyle}>
              <strong>Student Name:</strong>{" "}
              {student
                ? `${student.firstName || ""} ${student.lastName || ""}`
                : "N/A"}
            </p>
          </div>

          <span className="admin-pending-badge">
            <Clock size={14} />
            Pending
          </span>
        </div>

        <label style={verificationLabelStyle}>
          <input
            type="checkbox"
            checked={!!verifiedParents[parent._id]}
            onChange={() =>
              toggleParentVerification(parent._id)
            }
            disabled={busy}
          />

          I confirm that the institution has verified this parent's relationship with the student.
        </label>

        <div style={actionButtonsStyle}>
          <button
            disabled={
              busy || !verifiedParents[parent._id]
            }
            onClick={() =>
              updateParentStatus(parent._id, "Active")
            }
            style={{
              ...approvalButtonStyle,
              opacity: !verifiedParents[parent._id] ? 0.5 : 1,
              cursor: !verifiedParents[parent._id]
                ? "not-allowed"
                : "pointer",
            }}
          >
            <CheckCircle2 size={16} />
            {busy ? "Processing..." : "Approve"}
          </button>

          <button
            disabled={busy}
            onClick={() =>
              updateParentStatus(parent._id, "Inactive")
            }
            style={rejectButtonStyle}
          >
            <X size={16} />
            Reject
          </button>
        </div>
      </div>
    );
  };

  // APPROVAL SECTION
  const renderApprovals = (
    showTeachers = true,
    showParents = true
  ) => (
    <div>
      {showTeachers && (
        <div style={{ marginBottom: "25px" }}>
          <h3 style={{ marginBottom: "15px" }}>
            <GraduationCap
              size={20}
              style={{
                verticalAlign: "middle",
                marginRight: "8px",
              }}
            />
            Pending Teacher Requests ({teachers.length})
          </h3>

          {teachers.length > 0 ? (
            teachers.map(renderTeacherCard)
          ) : (
            <p style={{ color: "#64748b" }}>
              No pending teacher requests.
            </p>
          )}
        </div>
      )}

      {showParents && (
        <div>
          <h3 style={{ marginBottom: "15px" }}>
            <UserRound
              size={20}
              style={{
                verticalAlign: "middle",
                marginRight: "8px",
              }}
            />
            Pending Parent Requests ({parents.length})
          </h3>

          {parents.length > 0 ? (
            parents.map(renderParentCard)
          ) : (
            <p style={{ color: "#64748b" }}>
              No pending parent requests.
            </p>
          )}
        </div>
      )}
    </div>
  );

  // STUDENT MANAGEMENT PAGE
  const renderStudentsPage = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Student Management</h3>
          <p>View and manage registered student records</p>
        </div>

        <button
          onClick={() => fetchStudents(studentSearch)}
          disabled={studentsLoading}
          style={approvalButtonStyle}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div style={searchContainerStyle}>
        <input
          type="text"
          placeholder="Search by student ID, name, email, department or college..."
          value={studentSearch}
          onChange={(e) => setStudentSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              fetchStudents(studentSearch);
            }
          }}
          style={searchInputStyle}
        />

        <button
          onClick={() => fetchStudents(studentSearch)}
          style={approvalButtonStyle}
        >
          <Search size={16} />
          Search
        </button>

        <button
          onClick={() => {
            setStudentSearch("");
            fetchStudents("");
          }}
          style={rejectButtonStyle}
        >
          Clear
        </button>
      </div>

      <div style={{ marginBottom: "18px", color: "#64748b" }}>
        Total students displayed:{" "}
        <strong>{students.length}</strong>
      </div>

      {studentError && (
        <div style={studentErrorStyle}>
          <AlertCircle size={18} />
          {studentError}
        </div>
      )}

      {studentsLoading ? (
        <div style={emptyStateStyle}>
          <RefreshCw size={28} className="admin-spin" />
          <p>Loading student records...</p>
        </div>
      ) : students.length === 0 ? (
        <div style={emptyStateStyle}>
          <Users size={36} color="#94a3b8" />
          <h3>No students found</h3>
          <p style={{ color: "#64748b" }}>
            No registered students match your search.
          </p>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={studentTableStyle}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                {[
                  "Student ID",
                  "Student Name",
                  "Email",
                  "Mobile",
                  "College",
                  "Department",
                  "Course",
                  "Academic Year",
                  "Semester",
                  "Section",
                  "Status",
                  "Registered",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={studentHeaderStyle}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {students.map((student) => (
                <tr key={student._id}>
                  <td style={studentCellStyle}>
                    <strong>{student.studentId}</strong>
                  </td>

                  <td style={studentCellStyle}>
                    {student.firstName} {student.lastName}
                  </td>

                  <td style={studentCellStyle}>
                    {student.email}
                  </td>

                  <td style={studentCellStyle}>
                    {student.mobileNumber || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {student.collegeName || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {student.department || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {student.course || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {student.academicYear || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {student.semester || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {student.section || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    <span
                      style={{
                        ...studentStatusStyle,
                        background:
                          student.status === "Active"
                            ? "#dcfce7"
                            : "#fee2e2",
                        color:
                          student.status === "Active"
                            ? "#166534"
                            : "#991b1b",
                      }}
                    >
                      {student.status || "Unknown"}
                    </span>
                  </td>

                  <td style={studentCellStyle}>
                    {student.createdAt
                      ? new Date(
                          student.createdAt
                        ).toLocaleDateString()
                      : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  // ALL REGISTERED TEACHERS MANAGEMENT PAGE
  const renderTeachersPage = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Teacher Management</h3>
          <p>
            View all registered teachers and their account status
          </p>
        </div>

        <button
          onClick={fetchAllManagementData}
          disabled={managementLoading}
          style={approvalButtonStyle}
        >
          <RefreshCw
            size={16}
            className={managementLoading ? "admin-spin" : ""}
          />
          Refresh
        </button>
      </div>

      <div style={{ margin: "15px 0", color: "#64748b" }}>
        Total registered teachers:{" "}
        <strong>{allTeachers.length}</strong>
      </div>

      {managementError && (
        <div style={studentErrorStyle}>
          <AlertCircle size={18} />
          {managementError}
        </div>
      )}

      {managementLoading ? (
        <div style={emptyStateStyle}>
          <RefreshCw size={28} className="admin-spin" />
          <p>Loading teacher records...</p>
        </div>
      ) : allTeachers.length === 0 ? (
        <div style={emptyStateStyle}>
          <GraduationCap size={36} color="#94a3b8" />
          <h3>No registered teachers found</h3>
          <p style={{ color: "#64748b" }}>
            Registered teacher accounts will appear here.
          </p>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={studentTableStyle}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                {[
                  "Teacher ID",
                  "Teacher Name",
                  "Email",
                  "Mobile",
                  "Department",
                  "Qualification",
                  "Subjects",
                  "Institution",
                  "Status",
                  "Registered",
                ].map((heading) => (
                  <th key={heading} style={studentHeaderStyle}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {allTeachers.map((teacher) => (
                <tr key={teacher._id}>
                  <td style={studentCellStyle}>
                    <strong>{teacher.teacherId || "N/A"}</strong>
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.firstName} {teacher.lastName}
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.email || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.mobile || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.department || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.qualification || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {Array.isArray(teacher.subjects)
                      ? teacher.subjects.join(", ") || "N/A"
                      : teacher.subjects || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.institutionCode || "N/A"}
                  </td>

                  <td style={studentCellStyle}>
                    <span
                      style={{
                        ...studentStatusStyle,
                        background:
                          teacher.status === "Active"
                            ? "#dcfce7"
                            : teacher.status === "Pending"
                            ? "#fef3c7"
                            : "#fee2e2",
                        color:
                          teacher.status === "Active"
                            ? "#166534"
                            : teacher.status === "Pending"
                            ? "#92400e"
                            : "#991b1b",
                      }}
                    >
                      {teacher.status || "Unknown"}
                    </span>
                  </td>

                  <td style={studentCellStyle}>
                    {teacher.createdAt
                      ? new Date(
                          teacher.createdAt
                        ).toLocaleDateString()
                      : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  // ALL REGISTERED PARENTS MANAGEMENT PAGE
  const renderParentsPage = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Parent Management</h3>
          <p>
            View all registered parents and their linked student details
          </p>
        </div>

        <button
          onClick={fetchAllManagementData}
          disabled={managementLoading}
          style={approvalButtonStyle}
        >
          <RefreshCw
            size={16}
            className={managementLoading ? "admin-spin" : ""}
          />
          Refresh
        </button>
      </div>

      <div style={{ margin: "15px 0", color: "#64748b" }}>
        Total registered parents:{" "}
        <strong>{allParents.length}</strong>
      </div>

      {managementError && (
        <div style={studentErrorStyle}>
          <AlertCircle size={18} />
          {managementError}
        </div>
      )}

      {managementLoading ? (
        <div style={emptyStateStyle}>
          <RefreshCw size={28} className="admin-spin" />
          <p>Loading parent records...</p>
        </div>
      ) : allParents.length === 0 ? (
        <div style={emptyStateStyle}>
          <UserRound size={36} color="#94a3b8" />
          <h3>No registered parents found</h3>
          <p style={{ color: "#64748b" }}>
            Registered parent accounts will appear here.
          </p>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={studentTableStyle}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                {[
                  "Parent Name",
                  "Email",
                  "Mobile",
                  "Relationship",
                  "Student ID",
                  "Student Name",
                  "Institution",
                  "Status",
                  "Registered",
                ].map((heading) => (
                  <th key={heading} style={studentHeaderStyle}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {allParents.map((parent) => {
                const student = parent.student;

                return (
                  <tr key={parent._id}>
                    <td style={studentCellStyle}>
                      <strong>
                        {parent.firstName} {parent.lastName}
                      </strong>
                    </td>

                    <td style={studentCellStyle}>
                      {parent.email || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {parent.mobile || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {parent.relationship || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {student?.studentId || "Not linked"}
                    </td>

                    <td style={studentCellStyle}>
                      {student
                        ? `${student.firstName || ""} ${student.lastName || ""}`.trim()
                        : "Student not found"}
                    </td>

                    <td style={studentCellStyle}>
                      {parent.institutionCode || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      <span
                        style={{
                          ...studentStatusStyle,
                          background:
                            parent.status === "Active"
                              ? "#dcfce7"
                              : parent.status === "Pending"
                              ? "#fef3c7"
                              : "#fee2e2",
                          color:
                            parent.status === "Active"
                              ? "#166534"
                              : parent.status === "Pending"
                              ? "#92400e"
                              : "#991b1b",
                        }}
                      >
                        {parent.status || "Unknown"}
                      </span>
                    </td>

                    <td style={studentCellStyle}>
                      {parent.createdAt
                        ? new Date(
                            parent.createdAt
                          ).toLocaleDateString()
                        : "N/A"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  // INSTITUTION MANAGEMENT PAGE
  const renderInstitutionsPage = () => (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h3>Institution Management</h3>
          <p>
            Register, view and manage institutions on CampusConnect AI
          </p>
        </div>

        <button
          onClick={() => fetchInstitutions(institutionSearch)}
          disabled={institutionLoading}
          style={approvalButtonStyle}
        >
          <RefreshCw
            size={16}
            className={institutionLoading ? "admin-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* SUCCESS MESSAGE */}
      {institutionSuccess && (
        <div
          style={{
            ...studentErrorStyle,
            background: "#dcfce7",
            color: "#166534",
          }}
        >
          <CheckCircle2 size={18} />
          {institutionSuccess}
        </div>
      )}

      {/* ERROR MESSAGE */}
      {institutionError && (
        <div style={studentErrorStyle}>
          <AlertCircle size={18} />
          {institutionError}
        </div>
      )}

      {/* ADD / EDIT INSTITUTION FORM */}
      <div
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "22px",
          marginTop: "22px",
          marginBottom: "28px",
        }}
      >
        <h3 style={{ marginTop: 0 }}>
          {editingInstitutionId
            ? "Edit Institution"
            : "Register New Institution"}
        </h3>

        <form onSubmit={handleSaveInstitution}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "17px",
            }}
          >
            {[
              {
                name: "institutionCode",
                label: "Institution Code",
                placeholder: "Example: SRGEC001",
                required: true,
              },
              {
                name: "institutionName",
                label: "Institution Name",
                placeholder: "Enter institution name",
                required: true,
              },
              {
                name: "email",
                label: "Email Address",
                placeholder: "institution@example.com",
              },
              {
                name: "phone",
                label: "Phone Number",
                placeholder: "Enter phone number",
              },
              {
                name: "city",
                label: "City",
                placeholder: "Enter city",
              },
              {
                name: "state",
                label: "State",
                placeholder: "Enter state",
              },
            ].map((field) => (
              <div key={field.name}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: "600",
                    color: "#475569",
                    marginBottom: "7px",
                  }}
                >
                  {field.label}
                  {field.required ? " *" : ""}
                </label>

                <input
                  name={field.name}
                  value={institutionForm[field.name]}
                  onChange={handleInstitutionChange}
                  placeholder={field.placeholder}
                  required={field.required || false}
                  style={institutionInputStyle}
                />
              </div>
            ))}

            <div>
              <label style={institutionLabelStyle}>
                Institution Type *
              </label>

              <select
                name="institutionType"
                value={institutionForm.institutionType}
                onChange={handleInstitutionChange}
                required
                style={institutionInputStyle}
              >
                <option value="Engineering College">
                  Engineering College
                </option>
                <option value="Degree College">
                  Degree College
                </option>
                <option value="University">
                  University
                </option>
                <option value="School">School</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label style={institutionLabelStyle}>
                Status
              </label>

              <select
                name="status"
                value={institutionForm.status}
                onChange={handleInstitutionChange}
                style={institutionInputStyle}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <label style={institutionLabelStyle}>
                Address
              </label>

              <textarea
                name="address"
                value={institutionForm.address}
                onChange={handleInstitutionChange}
                placeholder="Enter complete institution address"
                rows={3}
                style={{
                  ...institutionInputStyle,
                  resize: "vertical",
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              gap: "10px",
              marginTop: "20px",
              flexWrap: "wrap",
            }}
          >
            <button
              type="submit"
              disabled={institutionSaving}
              style={{
                ...approvalButtonStyle,
                opacity: institutionSaving ? 0.6 : 1,
              }}
            >
              <CheckCircle2 size={17} />
              {institutionSaving
                ? "Saving..."
                : editingInstitutionId
                ? "Update Institution"
                : "Add Institution"}
            </button>

            {editingInstitutionId && (
              <button
                type="button"
                onClick={resetInstitutionForm}
                style={{
                  ...rejectButtonStyle,
                  background: "#64748b",
                }}
              >
                <X size={16} />
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </div>

      {/* SEARCH INSTITUTIONS */}
      <div style={searchContainerStyle}>
        <input
          type="text"
          placeholder="Search institution code, name, type, city or state..."
          value={institutionSearch}
          onChange={(e) =>
            setInstitutionSearch(e.target.value)
          }
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              fetchInstitutions(institutionSearch);
            }
          }}
          style={searchInputStyle}
        />

        <button
          onClick={() => fetchInstitutions(institutionSearch)}
          style={approvalButtonStyle}
        >
          <Search size={16} />
          Search
        </button>

        <button
          onClick={() => {
            setInstitutionSearch("");
            fetchInstitutions("");
          }}
          style={rejectButtonStyle}
        >
          Clear
        </button>
      </div>

      {/* INSTITUTION COUNT */}
      <div style={{ marginBottom: "18px", color: "#64748b" }}>
        Total institutions displayed:{" "}
        <strong>{institutions.length}</strong>
      </div>

      {/* LOADING */}
      {institutionLoading ? (
        <div style={emptyStateStyle}>
          <RefreshCw size={28} className="admin-spin" />
          <p>Loading institution records...</p>
        </div>
      ) : institutions.length === 0 ? (
        <div style={emptyStateStyle}>
          <Building2 size={38} color="#94a3b8" />
          <h3>No institutions found</h3>
          <p style={{ color: "#64748b" }}>
            Add an institution using the form above.
          </p>
        </div>
      ) : (
        /* INSTITUTIONS TABLE */
        <div style={{ overflowX: "auto" }}>
          <table style={studentTableStyle}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                {[
                  "Institution Code",
                  "Institution Name",
                  "Type",
                  "Email",
                  "Phone",
                  "City",
                  "State",
                  "Status",
                  "Registered",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={studentHeaderStyle}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {institutions.map((institution) => {
                const busy = actionId === institution._id;

                return (
                  <tr key={institution._id}>
                    <td style={studentCellStyle}>
                      <strong>
                        {institution.institutionCode}
                      </strong>
                    </td>

                    <td style={studentCellStyle}>
                      {institution.institutionName}
                    </td>

                    <td style={studentCellStyle}>
                      {institution.institutionType || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {institution.email || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {institution.phone || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {institution.city || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      {institution.state || "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      <span
                        style={{
                          ...studentStatusStyle,
                          background:
                            institution.status === "Active"
                              ? "#dcfce7"
                              : "#fee2e2",
                          color:
                            institution.status === "Active"
                              ? "#166534"
                              : "#991b1b",
                        }}
                      >
                        {institution.status}
                      </span>
                    </td>

                    <td style={studentCellStyle}>
                      {institution.createdAt
                        ? new Date(
                            institution.createdAt
                          ).toLocaleDateString()
                        : "N/A"}
                    </td>

                    <td style={studentCellStyle}>
                      <div
                        style={{
                          display: "flex",
                          gap: "7px",
                          alignItems: "center",
                        }}
                      >
                        <button
                          title="Edit institution"
                          disabled={busy}
                          onClick={() =>
                            handleEditInstitution(institution)
                          }
                          style={institutionActionButtonStyle}
                        >
                          <Settings size={15} />
                        </button>

                        <button
                          title={
                            institution.status === "Active"
                              ? "Deactivate institution"
                              : "Activate institution"
                          }
                          disabled={busy}
                          onClick={() =>
                            handleInstitutionStatus(institution)
                          }
                          style={{
                            ...institutionActionButtonStyle,
                            background:
                              institution.status === "Active"
                                ? "#fff7ed"
                                : "#dcfce7",
                            color:
                              institution.status === "Active"
                                ? "#c2410c"
                                : "#166534",
                          }}
                        >
                          {institution.status === "Active"
                            ? <X size={15} />
                            : <CheckCircle2 size={15} />}
                        </button>

                        <button
                          title="Delete institution"
                          disabled={busy}
                          onClick={() =>
                            handleDeleteInstitution(institution)
                          }
                          style={{
                            ...institutionActionButtonStyle,
                            background: "#fee2e2",
                            color: "#dc2626",
                          }}
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  // BACKEND-SYNCED ATTENDANCE MODULE PAGE
  const renderAttendancePage = () => {
    const filteredAttendance = attendanceRecords.filter((item) =>
      [item.course, item.semester, item.section, item.status]
        .join(" ")
        .toLowerCase()
        .includes(attendanceSearch.toLowerCase())
    );

    return (
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Institution Attendance Overview</h3>
            <p>Live aggregated attendance logs from backend database</p>
          </div>
          <button
            onClick={fetchAttendanceData}
            disabled={attendanceLoading}
            style={approvalButtonStyle}
          >
            <RefreshCw size={16} className={attendanceLoading ? "admin-spin" : ""} />
            Refresh Logs
          </button>
        </div>

        <div style={searchContainerStyle}>
          <input
            type="text"
            placeholder="Search by course, semester, section or status..."
            value={attendanceSearch}
            onChange={(e) => setAttendanceSearch(e.target.value)}
            style={searchInputStyle}
          />
        </div>

        <div style={{ marginBottom: "18px", color: "#64748b" }}>
          Total tracked records: <strong>{filteredAttendance.length}</strong>
        </div>

        {attendanceLoading ? (
          <div style={emptyStateStyle}>
            <RefreshCw size={28} className="admin-spin" />
            <p>Loading attendance data...</p>
          </div>
        ) : filteredAttendance.length === 0 ? (
          <div style={emptyStateStyle}>
            <ClipboardList size={36} color="#94a3b8" />
            <h3>No attendance records found</h3>
            <p style={{ color: "#64748b" }}>Teacher logs will populate here once recorded.</p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={studentTableStyle}>
              <thead>
                <tr style={{ background: "#f1f5f9" }}>
                  {["Course", "Semester", "Section", "Total Students", "Present Today", "Attendance Rate", "Date", "Status"].map((h) => (
                    <th key={h} style={studentHeaderStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredAttendance.map((row) => (
                  <tr key={row._id || row.section}>
                    <td style={studentCellStyle}><strong>{row.course || "N/A"}</strong></td>
                    <td style={studentCellStyle}>{row.semester || "N/A"}</td>
                    <td style={studentCellStyle}>{row.section || "N/A"}</td>
                    <td style={studentCellStyle}>{row.totalStudents || 0}</td>
                    <td style={studentCellStyle}>{row.presentToday || 0}</td>
                    <td style={studentCellStyle}>
                      <span style={{ fontWeight: 700, color: "#16a34a" }}>
                        {row.percentage || "0%"}
                      </span>
                    </td>
                    <td style={studentCellStyle}>{row.date ? new Date(row.date).toLocaleDateString() : "Today"}</td>
                    <td style={studentCellStyle}>
                      <span style={{
                        ...studentStatusStyle,
                        background: "#dcfce7",
                        color: "#166534"
                      }}>
                        {row.status || "Logged"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  };

  // BACKEND-SYNCED NOTIFICATIONS MODULE PAGE
  const renderNotificationsPage = () => {
    const handleBroadcast = async (e) => {
      e.preventDefault();
      if (!newNotif.title.trim() || !newNotif.message.trim()) return;

      try {
        const res = await axios.post(`${API_URL}/notifications`, newNotif, getAuthConfig());
        setNotificationsList([res.data.notification, ...notificationsList]);
        setNewNotif({ title: "", message: "", type: "System" });
        setShowNotifModal(false);
        alert("Broadcast notification successfully saved to database.");
      } catch (err) {
        alert(err.response?.data?.message || "Failed to dispatch broadcast notice.");
      }
    };

    return (
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Platform Notifications & Broadcasts</h3>
            <p>Dispatched system notices stored in backend database</p>
          </div>
          <button
            onClick={() => setShowNotifModal(true)}
            style={approvalButtonStyle}
          >
            <Bell size={16} />
            Broadcast Notice
          </button>
        </div>

        {showNotifModal && (
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", padding: "20px", borderRadius: "10px", margin: "20px 0" }}>
            <h4 style={{ margin: "0 0 12px" }}>Create Broadcast Notice</h4>
            <form onSubmit={handleBroadcast}>
              <div style={{ display: "grid", gap: "12px" }}>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600 }}>Notice Title *</label>
                  <input
                    type="text"
                    placeholder="Enter notice title"
                    value={newNotif.title}
                    onChange={(e) => setNewNotif({ ...newNotif, title: e.target.value })}
                    required
                    style={searchInputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600 }}>Message Content *</label>
                  <textarea
                    placeholder="Enter notification message details..."
                    value={newNotif.message}
                    onChange={(e) => setNewNotif({ ...newNotif, message: e.target.value })}
                    required
                    rows={3}
                    style={{ ...searchInputStyle, resize: "vertical" }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: 600 }}>Notice Type</label>
                  <select
                    value={newNotif.type}
                    onChange={(e) => setNewNotif({ ...newNotif, type: e.target.value })}
                    style={searchInputStyle}
                  >
                    <option value="System">System</option>
                    <option value="Approval">Approval</option>
                    <option value="Alert">Alert</option>
                  </select>
                </div>
              </div>
              <div style={{ display: "flex", gap: "10px", marginTop: "15px" }}>
                <button type="submit" style={approvalButtonStyle}>Send Broadcast</button>
                <button type="button" onClick={() => setShowNotifModal(false)} style={rejectButtonStyle}>Cancel</button>
              </div>
            </form>
          </div>
        )}

        {notificationLoading ? (
          <div style={emptyStateStyle}>
            <RefreshCw size={28} className="admin-spin" />
            <p>Loading notifications...</p>
          </div>
        ) : notificationsList.length === 0 ? (
          <div style={emptyStateStyle}>
            <Bell size={36} color="#94a3b8" />
            <h3>No notifications found</h3>
            <p style={{ color: "#64748b" }}>Broadcast system notices will appear here.</p>
          </div>
        ) : (
          <div style={{ marginTop: "20px", display: "grid", gap: "12px" }}>
            {notificationsList.map((notif) => (
              <div key={notif._id} style={{ padding: "16px", border: "1px solid #e2e8f0", borderRadius: "10px", background: notif.read ? "#fff" : "#f0fdf4" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <strong style={{ fontSize: "14px", color: "#1e293b" }}>{notif.title}</strong>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>{notif.date ? new Date(notif.date).toLocaleString() : "Recent"}</span>
                </div>
                <p style={{ margin: "0 0 8px", fontSize: "13px", color: "#475569" }}>{notif.message}</p>
                <span style={{ fontSize: "10px", padding: "3px 8px", background: "#e2e8f0", borderRadius: "4px", fontWeight: 600 }}>
                  {notif.type || "System"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  // BACKEND-SYNCED SETTINGS MODULE PAGE
  const renderSettingsPage = () => {
    const handleSaveSettings = async (e) => {
      e.preventDefault();
      setSettingsSuccess("");
      try {
        await axios.put(`${API_URL}/settings`, adminSettings, getAuthConfig());
        setSettingsSuccess("Admin system settings updated and saved to database.");
        setTimeout(() => setSettingsSuccess(""), 4000);
      } catch (err) {
        alert(err.response?.data?.message || "Failed to update system settings.");
      }
    };

    return (
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Administration Settings</h3>
            <p>Database-synchronized institutional system parameters</p>
          </div>
        </div>

        {settingsSuccess && (
          <div style={{ padding: "12px", background: "#dcfce7", color: "#166534", borderRadius: "8px", margin: "15px 0" }}>
            <CheckCircle2 size={16} style={{ verticalAlign: "middle", marginRight: "6px" }} />
            {settingsSuccess}
          </div>
        )}

        {settingsLoading ? (
          <div style={emptyStateStyle}>
            <RefreshCw size={28} className="admin-spin" />
            <p>Loading settings configuration...</p>
          </div>
        ) : (
          <form onSubmit={handleSaveSettings} style={{ marginTop: "20px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Institution / Portal Name</label>
                <input
                  type="text"
                  value={adminSettings.institutionName}
                  onChange={(e) => setAdminSettings({ ...adminSettings, institutionName: e.target.value })}
                  style={searchInputStyle}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Admin Contact Email</label>
                <input
                  type="email"
                  value={adminSettings.adminEmail}
                  onChange={(e) => setAdminSettings({ ...adminSettings, adminEmail: e.target.value })}
                  style={searchInputStyle}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>Support Hotline</label>
                <input
                  type="text"
                  value={adminSettings.supportPhone}
                  onChange={(e) => setAdminSettings({ ...adminSettings, supportPhone: e.target.value })}
                  style={searchInputStyle}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>AI Model Engine</label>
                <select
                  value={adminSettings.aiModelEngine}
                  onChange={(e) => setAdminSettings({ ...adminSettings, aiModelEngine: e.target.value })}
                  style={searchInputStyle}
                >
                  <option value="GPT-4o Academic Core">GPT-4o Academic Core</option>
                  <option value="Claude 3.5 Sonnet Engine">Claude 3.5 Sonnet Engine</option>
                  <option value="Custom Campus LLM v2">Custom Campus LLM v2</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: "25px", display: "grid", gap: "14px", borderTop: "1px solid #e2e8f0", paddingTop: "20px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={!!adminSettings.allowTeacherSelfReg}
                  onChange={(e) => setAdminSettings({ ...adminSettings, allowTeacherSelfReg: e.target.checked })}
                />
                Allow new teacher self-registration with pending approval status
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={!!adminSettings.requireParentVerification}
                  onChange={(e) => setAdminSettings({ ...adminSettings, requireParentVerification: e.target.checked })}
                />
                Enforce mandatory physical/document verification checkbox for parent account approvals
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={!!adminSettings.maintenanceMode}
                  onChange={(e) => setAdminSettings({ ...adminSettings, maintenanceMode: e.target.checked })}
                />
                Enable Platform Maintenance Mode (Locks user log-ins except for Admins)
              </label>
            </div>

            <button type="submit" style={{ ...approvalButtonStyle, marginTop: "25px" }}>
              <CheckCircle2 size={16} />
              Save Admin Settings
            </button>
          </form>
        )}
      </section>
    );
  };

  // ACADEMICS MANAGEMENT PAGE
  const renderAcademicsPage = () => {
    const selectedTeacher = activeTeachers.find(
      (teacher) => teacher.teacherId === selectedTeacherId
    );

    const inputStyle = {
      width: "100%",
      padding: "12px",
      border: "1px solid #e2e8f0",
      borderRadius: "8px",
      outline: "none",
      background: "#ffffff",
      marginTop: "7px",
    };

    return (
      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Academic Management</h3>
            <p>
              Assign courses, classes and subjects to teachers
            </p>
          </div>

          <button
            onClick={fetchAcademicData}
            disabled={academicLoading}
            style={approvalButtonStyle}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {academicError && (
          <div style={studentErrorStyle}>
            <AlertCircle size={18} />
            {academicError}
          </div>
        )}

        {academicSuccess && (
          <div
            style={{
              padding: "12px",
              marginBottom: "15px",
              background: "#dcfce7",
              color: "#166534",
              borderRadius: "8px",
            }}
          >
            <CheckCircle2
              size={17}
              style={{ verticalAlign: "middle" }}
            />
            {" "}{academicSuccess}
          </div>
        )}

        {academicLoading ? (
          <div style={emptyStateStyle}>
            <RefreshCw
              size={28}
              className="admin-spin"
            />
            <p>Loading academic information...</p>
          </div>
        ) : (
          <>
            <div
              style={{
                padding: "22px",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                marginBottom: "30px",
              }}
            >
              <h3 style={{ marginTop: 0 }}>
                Assign Teacher to Class
              </h3>

              <form onSubmit={handleCreateAssignment}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "18px",
                  }}
                >
                  <div>
                    <label>Teacher *</label>
                    <select
                      value={selectedTeacherId}
                      onChange={(e) => {
                        setSelectedTeacherId(e.target.value);

                        setAssignmentForm((previous) => ({
                          ...previous,
                          subject: "",
                        }));

                        setAcademicError("");
                        setAcademicSuccess("");
                      }}
                      required
                      style={inputStyle}
                    >
                      <option value="">
                        Select Teacher
                      </option>

                      {activeTeachers.map((teacher) => (
                        <option
                          key={teacher._id}
                          value={teacher.teacherId}
                        >
                          {teacher.firstName} {teacher.lastName} (
                          {teacher.teacherId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label>Department</label>
                    <input
                      value={
                        selectedTeacher?.department || ""
                      }
                      placeholder="Selected teacher's department"
                      readOnly
                      style={{
                        ...inputStyle,
                        background: "#f1f5f9",
                      }}
                    />
                  </div>

                  <div>
                    <label>Course *</label>
                    <input
                      name="course"
                      value={assignmentForm.course}
                      onChange={handleAssignmentChange}
                      placeholder="Example: B.Tech"
                      required
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label>Academic Year *</label>
                    <input
                      name="academicYear"
                      value={assignmentForm.academicYear}
                      onChange={handleAssignmentChange}
                      placeholder="Example: 2026-2027"
                      required
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label>Semester *</label>
                    <input
                      name="semester"
                      value={assignmentForm.semester}
                      onChange={handleAssignmentChange}
                      placeholder="Example: 1"
                      required
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label>Section *</label>
                    <input
                      name="section"
                      value={assignmentForm.section}
                      onChange={handleAssignmentChange}
                      placeholder="Example: A"
                      required
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label>Subject *</label>
                    <select
                      name="subject"
                      value={assignmentForm.subject}
                      onChange={handleAssignmentChange}
                      required
                      disabled={!selectedTeacher}
                      style={inputStyle}
                    >
                      <option value="">
                        Select Subject
                      </option>

                      {(selectedTeacher?.subjects || []).map(
                        (subject, index) => (
                          <option
                            key={index}
                            value={subject}
                          >
                            {subject}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={
                    assignmentSaving || !selectedTeacher
                  }
                  style={{
                    ...approvalButtonStyle,
                    marginTop: "22px",
                    opacity:
                      assignmentSaving || !selectedTeacher
                        ? 0.6
                        : 1,
                    cursor:
                      assignmentSaving || !selectedTeacher
                        ? "not-allowed"
                        : "pointer",
                  }}
                >
                  <CheckCircle2 size={17} />
                  {assignmentSaving
                    ? "Assigning..."
                    : "Assign Teacher"}
                </button>
              </form>

              {activeTeachers.length === 0 && (
                <p
                  style={{
                    color: "#b45309",
                    marginTop: "15px",
                  }}
                >
                  No active teachers found. Approve a teacher
                  before assigning a class.
                </p>
              )}
            </div>

            <div className="admin-panel-heading">
              <div>
                <h3>Assigned Teachers</h3>
                <p>
                  All existing teacher-class assignments
                </p>
              </div>

              <span className="admin-pending-badge">
                {assignments.length} Assignments
              </span>
            </div>

            {assignments.length === 0 ? (
              <div style={emptyStateStyle}>
                <BookOpen
                  size={36}
                  color="#94a3b8"
                />
                <h3>No assignments yet</h3>
                <p style={{ color: "#64748b" }}>
                  Assign a teacher to a class using the form above.
                </p>
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={studentTableStyle}>
                  <thead>
                    <tr style={{ background: "#f1f5f9" }}>
                      {[
                        "Teacher",
                        "Teacher ID",
                        "Course",
                        "Department",
                        "Academic Year",
                        "Semester",
                        "Section",
                        "Subject",
                        "Status",
                      ].map((heading) => (
                        <th
                          key={heading}
                          style={studentHeaderStyle}
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {assignments.map((assignment) => {
                      const teacher =
                        assignment.teacher || {};

                      return (
                        <tr key={assignment._id}>
                          <td style={studentCellStyle}>
                            {teacher.firstName
                              ? `${teacher.firstName} ${teacher.lastName || ""}`
                              : "Teacher"}
                          </td>

                          <td style={studentCellStyle}>
                            {teacher.teacherId || "N/A"}
                          </td>

                          <td style={studentCellStyle}>
                            {assignment.course}
                          </td>

                          <td style={studentCellStyle}>
                            {assignment.department}
                          </td>

                          <td style={studentCellStyle}>
                            {assignment.academicYear}
                          </td>

                          <td style={studentCellStyle}>
                            {assignment.semester}
                          </td>

                          <td style={studentCellStyle}>
                            {assignment.section}
                          </td>

                          <td style={studentCellStyle}>
                            {assignment.subject}
                          </td>

                          <td style={studentCellStyle}>
                            <span
                              style={{
                                ...studentStatusStyle,
                                background:
                                  assignment.status === "Active"
                                    ? "#dcfce7"
                                    : "#fee2e2",
                                color:
                                  assignment.status === "Active"
                                    ? "#166534"
                                    : "#991b1b",
                              }}
                            >
                              {assignment.status || "Unknown"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  // MAIN RENDER
  return (
    <div className="admin-layout">
      {sidebarOpen && (
        <div
          className="admin-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`admin-sidebar ${
          sidebarOpen ? "open" : ""
        }`}
      >
        <div className="admin-brand">
          <div className="admin-brand-icon">
            <BookOpen size={23} />
          </div>

          <div>
            <h2>
              CampusConnect <span>AI</span>
            </h2>
            <p>ADMIN PORTAL</p>
          </div>

          <button
            className="admin-close-sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={21} />
          </button>
        </div>

        <div className="admin-menu-heading">
          MAIN MENU
        </div>

        <nav className="admin-navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`admin-nav-item ${
                  activeMenu === item.name ? "active" : ""
                }`}
                onClick={() => {
                  setActiveMenu(item.name);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={19} />
                <span>{item.name}</span>

                {activeMenu === item.name && (
                  <ChevronRight
                    size={17}
                    className="admin-nav-arrow"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-security-card">
            <ShieldCheck size={23} />

            <div>
              <strong>Secure Admin Access</strong>
              <p>Your institution is protected.</p>
            </div>
          </div>

          <button
            className="admin-logout-button"
            onClick={handleLogout}
          >
            <LogOut size={19} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">
        {/* TOPBAR */}
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              className="admin-menu-toggle"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={23} />
            </button>

            <div>
              <h2>{activeMenu}</h2>
              <p>
                Welcome to CampusConnect AI Administration
              </p>
            </div>
          </div>

          <div className="admin-topbar-right">
            <button
              className="admin-search-button"
              onClick={() => {
                if (activeMenu === "Students") {
                  fetchStudents(studentSearch);
                } else if (
                  activeMenu === "Teachers" ||
                  activeMenu === "Parents"
                ) {
                  fetchAllManagementData();
                } else if (activeMenu === "Academics") {
                  fetchAcademicData();
                } else if (activeMenu === "Institutions") {
                  fetchInstitutions(institutionSearch);
                } else if (activeMenu === "Attendance") {
                  fetchAttendanceData();
                } else if (activeMenu === "Notifications" || activeMenu === "Settings") {
                  fetchSystemData();
                } else {
                  fetchDashboardData(false);
                }
              }}
              title="Refresh"
              disabled={
                refreshing ||
                studentsLoading ||
                managementLoading ||
                academicLoading ||
                institutionLoading ||
                attendanceLoading
              }
            >
              <RefreshCw
                size={19}
                className={
                  refreshing ||
                  studentsLoading ||
                  managementLoading ||
                  academicLoading ||
                  institutionLoading ||
                  attendanceLoading
                    ? "admin-spin"
                    : ""
                }
              />
            </button>

            <button className="admin-notification-button" onClick={() => setActiveMenu("Notifications")}>
              <Bell size={20} />
              <span />
            </button>

            <div className="admin-profile">
              <div className="admin-avatar">A</div>

              <div>
                <strong>Administrator</strong>
                <p>Admin</p>
              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <div className="admin-content">
          {error && (
            <div style={dashboardErrorStyle}>
              <AlertCircle size={19} />
              {error}
            </div>
          )}

          {loading ? (
            <div style={emptyStateStyle}>
              <RefreshCw
                size={30}
                className="admin-spin"
              />
              <p>Loading admin dashboard...</p>
            </div>
          ) : (
            <>
              {/* DASHBOARD */}
              {activeMenu === "Dashboard" && (
                <>
                  <section className="admin-welcome">
                    <div>
                      <span>
                        ADMINISTRATION OVERVIEW
                      </span>
                      <h1>Welcome Back, Admin!</h1>
                      <p>
                        Here's what's happening across your
                        institution today.
                      </p>
                    </div>

                    <div className="admin-welcome-icon">
                      <LayoutDashboard size={42} />
                    </div>
                  </section>

                  <section className="admin-stats-grid">
                    {statCards.map((stat) => {
                      const Icon = stat.icon;

                      return (
                        <div
                          className="admin-stat-card"
                          key={stat.title}
                        >
                          <div
                            className={`admin-stat-icon ${stat.color}`}
                          >
                            <Icon size={23} />
                          </div>

                          <p>{stat.title}</p>
                          <h2>{stat.value}</h2>
                          <span>{stat.change}</span>
                        </div>
                      );
                    })}
                  </section>

                  <section className="admin-dashboard-grid">
                    <div className="admin-panel admin-approval-panel">
                      <div className="admin-panel-heading">
                        <div>
                          <h3>Pending Approvals</h3>
                          <p>
                            Review new account requests
                          </p>
                        </div>

                        <span className="admin-pending-badge">
                          <Clock size={14} />
                          {stats.pendingApprovals} Pending
                        </span>
                      </div>

                      <div style={{ padding: "15px 0" }}>
                        {stats.pendingApprovals > 0 ? (
                          renderApprovals(true, true)
                        ) : (
                          <div className="admin-empty-state">
                            <div className="admin-empty-icon">
                              <CheckCircle2 size={30} />
                            </div>

                            <h4>No pending approvals</h4>
                            <p>
                              All teacher and parent requests
                              have been reviewed.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="admin-panel admin-activity-panel">
                      <div className="admin-panel-heading">
                        <div>
                          <h3>Platform Overview</h3>
                          <p>
                            CampusConnect AI activity
                          </p>
                        </div>

                        <TrendingUp size={21} />
                      </div>

                      <div className="admin-activity-item">
                        <span className="activity-dot blue-dot" />
                        <div>
                          <strong>Student Management</strong>
                          <p>
                            Manage registered student accounts
                          </p>
                        </div>
                      </div>

                      <div className="admin-activity-item">
                        <span className="activity-dot green-dot" />
                        <div>
                          <strong>Teacher Management</strong>
                          <p>
                            Review and approve teacher accounts
                          </p>
                        </div>
                      </div>

                      <div className="admin-activity-item">
                        <span className="activity-dot purple-dot" />
                        <div>
                          <strong>Parent Verification</strong>
                          <p>
                            Verify parent-student relationships
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="admin-quick-actions">
                    <h3>Quick Access</h3>

                    <div className="admin-quick-grid">
                      <button onClick={() => setActiveMenu("Analytics & Insights")}>
                        <BarChart3 size={21} />
                        <span>Analytics & Insights</span>
                        <ChevronRight size={17} />
                      </button>
                      <button
                        onClick={() =>
                          setActiveMenu("Students")
                        }
                      >
                        <Users size={21} />
                        <span>Manage Students</span>
                        <ChevronRight size={17} />
                      </button>

                      <button
                        onClick={() =>
                          setActiveMenu("Teachers")
                        }
                      >
                        <GraduationCap size={21} />
                        <span>Manage Teachers</span>
                        <ChevronRight size={17} />
                      </button>

                      <button
                        onClick={() =>
                          setActiveMenu("Parents")
                        }
                      >
                        <UserRound size={21} />
                        <span>Verify Parents</span>
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </section>
                </>
              )}

              {/* ANALYTICS & INSIGHTS PAGE */}
              {activeMenu === "Analytics & Insights" && (
                <AdminAnalyticsInsights />
              )}

              {/* AI LEARNING ANALYTICS & SETTINGS PAGE */}
              {activeMenu === "AI Learning Analytics" && (
                <AdminAILearningAnalytics />
              )}

              {/* STUDENTS PAGE */}
              {activeMenu === "Students" &&
                renderStudentsPage()}

              {/* TEACHERS PAGE */}
              {activeMenu === "Teachers" && renderTeachersPage()}

              {/* PARENTS PAGE */}
              {activeMenu === "Parents" && renderParentsPage()}

              {/* INSTITUTIONS PAGE */}
              {activeMenu === "Institutions" && renderInstitutionsPage()}

              {/* ATTENDANCE PAGE */}
              {activeMenu === "Attendance" && renderAttendancePage()}

              {/* LEAVE MANAGEMENT PAGE */}
              {activeMenu === "Leave Management" && (
                <AdminLeaveManagement />
              )}

              
              {/* ACADEMICS PAGE */}
              {activeMenu === "Academics" &&
                renderAcademicsPage()}

              {/* SUBJECTS PAGE */}
              {activeMenu === "Subjects" && (
                <AdminSubjects />
              )}

              {/* ACADEMIC CALENDAR PAGE */}
              {activeMenu === "Calendar & Exams" && (
                <AdminAcademicCalendar />
              )}

              {/* SUPPORT QUERIES PAGE */}
              {activeMenu === "Support Queries" && (
                <AdminSupportQueries />
              )}

              {/* NOTIFICATIONS PAGE */}
              {activeMenu === "Notifications" && renderNotificationsPage()}

              {/* SETTINGS PAGE */}
              {activeMenu === "Settings" && renderSettingsPage()}
            </>
          )}

          <footer className="admin-footer">
            © 2026 CampusConnect AI. All rights reserved.
          </footer>
        </div>
      </main>
    </div>
  );
}

// SHARED STYLES
const institutionInputStyle = {
  width: "100%",
  padding: "12px",
  border: "1px solid #e2e8f0",
  borderRadius: "8px",
  outline: "none",
  background: "#ffffff",
  fontSize: "13px",
};

const institutionLabelStyle = {
  display: "block",
  fontSize: "13px",
  fontWeight: "600",
  color: "#475569",
  marginBottom: "7px",
};

const institutionActionButtonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "32px",
  height: "32px",
  border: "none",
  borderRadius: "6px",
  background: "#e8f0ff",
  color: "#2869d5",
  cursor: "pointer",
};

const approvalCardStyle = {
  border: "1px solid #e5e7eb",
  borderRadius: "12px",
  padding: "18px",
  marginBottom: "14px",
  background: "#ffffff",
};

const flexBetweenStyle = {
  display: "flex",
  justifyContent: "space-between",
  gap: "12px",
  flexWrap: "wrap",
};

const detailStyle = {
  margin: "5px 0",
  color: "#64748b",
};

const actionButtonsStyle = {
  display: "flex",
  gap: "10px",
  marginTop: "16px",
  flexWrap: "wrap",
};

const verificationLabelStyle = {
  display: "flex",
  alignItems: "flex-start",
  gap: "9px",
  marginTop: "16px",
  color: "#475569",
  fontSize: "13px",
  cursor: "pointer",
};

const approvalButtonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "7px",
  padding: "10px 17px",
  border: "none",
  borderRadius: "7px",
  background: "#16a34a",
  color: "#ffffff",
  cursor: "pointer",
  fontWeight: "600",
};

const rejectButtonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "7px",
  padding: "10px 17px",
  border: "none",
  borderRadius: "7px",
  background: "#dc2626",
  color: "#ffffff",
  cursor: "pointer",
  fontWeight: "600",
};

const searchContainerStyle = {
  display: "flex",
  gap: "10px",
  margin: "20px 0",
  flexWrap: "wrap",
};

const searchInputStyle = {
  flex: "1",
  minWidth: "220px",
  padding: "12px 14px",
  border: "1px solid #e2e8f0",
  borderRadius: "8px",
  outline: "none",
};

const studentTableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  minWidth: "1200px",
  textAlign: "left",
};

const studentHeaderStyle = {
  padding: "14px 12px",
  fontSize: "13px",
  color: "#475569",
  borderBottom: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
};

const studentCellStyle = {
  padding: "14px 12px",
  fontSize: "13px",
  color: "#475569",
  borderBottom: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
};

const studentStatusStyle = {
  padding: "5px 10px",
  borderRadius: "20px",
  fontSize: "12px",
  fontWeight: "600",
};

const studentErrorStyle = {
  padding: "12px",
  marginBottom: "15px",
  background: "#fef2f2",
  color: "#b91c1c",
  borderRadius: "8px",
  display: "flex",
  alignItems: "center",
  gap: "10px",
};

const dashboardErrorStyle = {
  padding: "13px 16px",
  marginBottom: "20px",
  background: "#fef2f2",
  color: "#b91c1c",
  borderRadius: "10px",
  display: "flex",
  alignItems: "center",
  gap: "10px",
};


const emptyStateStyle = {
  textAlign: "center",
  padding: "50px 20px",
};

export default AdminDashboard;
