
import { useState, useEffect, useCallback, useMemo } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  BookOpen,
  BrainCircuit,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  FileCheck,
  FileText,
  FolderOpen,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Sparkles,
} from "lucide-react";

import DashboardLayout from "../../components/layout/DashboardLayout";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import studentService, {
  clearStudentSession,
  extractArray,
  getStudentToken,
  resolveUploadUrl,
  setStoredStudentData,
} from "../../services/studentService";
import {
  DEMO_STUDENT_ASSIGNMENTS,
  DEMO_STUDENT_ATTENDANCE_RECORDS,
  DEMO_STUDENT_NOTIFICATIONS,
  DEMO_STUDENT_PROFILE,
  DEMO_STUDENT_RESULTS,
  DEMO_STUDENT_SUBJECT_IDS,
  DEMO_STUDENT_TIMETABLE,
} from "../../data/demo/studentDemoData";

const ROUTE_TITLES = [
  { path: "/student/dashboard/ai-learning", title: "AI Learning Assistant" },
  { path: "/student/dashboard/attendance", title: "Attendance" },
  { path: "/student/dashboard/leave-management", title: "Leave Management" },
  { path: "/student/dashboard/subjects", title: "My Subjects" },
  { path: "/student/dashboard/study-materials", title: "Study Materials" },
  { path: "/student/dashboard/assignments/", title: "Assignment Details" },
  { path: "/student/dashboard/assignments", title: "Assignments" },
  { path: "/student/dashboard/academic-calendar", title: "Academic Calendar" },
  { path: "/student/dashboard/timetable", title: "Timetable" },
  { path: "/student/dashboard/examinations", title: "Examinations" },
  { path: "/student/dashboard/ai-progress", title: "AI Progress" },
  { path: "/student/dashboard/notifications", title: "Notifications" },
  { path: "/student/dashboard/messages", title: "Messages" },
  { path: "/student/dashboard/settings", title: "Settings" },
  { path: "/student/dashboard", title: "Dashboard" },
];

function StudentDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [demoMode, setDemoMode] = useState(
    () => sessionStorage.getItem("studentDemoMode") === "true"
  );

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [results, setResults] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [dataLoading, setDataLoading] = useState(false);

  const handleLogout = useCallback(() => {
    clearStudentSession();
    sessionStorage.removeItem("studentDemoMode");
    navigate("/student/login", { replace: true });
  }, [navigate]);

  const toggleDemoMode = useCallback(() => {
    setDemoMode((prev) => {
      const next = !prev;
      sessionStorage.setItem("studentDemoMode", String(next));
      return next;
    });
  }, []);

  const loadAcademicSummary = useCallback(async () => {
    setDataLoading(true);
    try {
      const [
        subjectsRes,
        assignmentsRes,
        resultsRes,
        attendanceRes,
        unreadRes,
      ] = await Promise.allSettled([
        studentService.getSubjects(),
        studentService.getAssignments(),
        studentService.getResults(),
        studentService.getAttendance(),
        studentService.getUnreadNotificationCount(),
      ]);

      if (subjectsRes.status === "fulfilled" && subjectsRes.value?.success) {
        setSelectedSubjectIds(subjectsRes.value.selectedSubjectIds || []);
      }

      if (assignmentsRes.status === "fulfilled" && assignmentsRes.value?.success) {
        setAssignments(extractArray(assignmentsRes.value, "assignments"));
      }

      if (resultsRes.status === "fulfilled" && resultsRes.value?.success) {
        setResults(extractArray(resultsRes.value, "results"));
      }

      if (attendanceRes.status === "fulfilled" && attendanceRes.value?.success) {
        setAttendanceRecords(extractArray(attendanceRes.value, "records"));
        setAttendanceSummary(attendanceRes.value.summary || null);
      }

      if (unreadRes.status === "fulfilled" && unreadRes.value?.success) {
        const count =
          unreadRes.value.unreadCount ?? unreadRes.value.count ?? 0;
        setUnreadNotifications(Number(count) || 0);
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await studentService.getProfile();
      if (res?.success && res?.student) {
        const profileWithRole = { ...res.student, role: "student" };
        setStudent(profileWithRole);
        setStoredStudentData(profileWithRole);
        await loadAcademicSummary();
      } else {
        setError(res?.message || "Unable to load student profile.");
      }
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        handleLogout();
        return;
      }
      setError(
        err.response?.data?.message ||
          "Unable to connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [handleLogout, loadAcademicSummary, navigate]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const activeStudent = demoMode ? DEMO_STUDENT_PROFILE : student;
  const activeAssignments = demoMode ? DEMO_STUDENT_ASSIGNMENTS : assignments;
  const activeResults = demoMode ? DEMO_STUDENT_RESULTS : results;
  const activeAttendance = demoMode
    ? DEMO_STUDENT_ATTENDANCE_RECORDS
    : attendanceRecords;
  const activeSubjectCount = demoMode
    ? DEMO_STUDENT_SUBJECT_IDS.length
    : selectedSubjectIds.length;
  const activeUnreadCount = demoMode
    ? DEMO_STUDENT_NOTIFICATIONS.filter((n) => !n.isRead).length
    : unreadNotifications;

  const pendingAssignmentsCount = useMemo(
    () =>
      activeAssignments.filter((item) => {
        const subStatus = String(
          item.submissionStatus || "Not Submitted"
        ).toLowerCase();
        return subStatus === "not submitted" || subStatus === "pending";
      }).length,
    [activeAssignments]
  );

  const pageTitle = useMemo(() => {
    const match = ROUTE_TITLES.find((route) =>
      location.pathname.startsWith(route.path)
    );
    return match?.title || "Dashboard";
  }, [location.pathname]);

  const menuItems = useMemo(
    () => [
      {
        label: "Dashboard",
        to: "/student/dashboard",
        end: true,
        icon: LayoutDashboard,
      },
      {
        label: "AI Learning Assistant",
        to: "/student/dashboard/ai-learning",
        icon: BrainCircuit,
      },
      {
        label: "Attendance",
        to: "/student/dashboard/attendance",
        icon: CalendarCheck,
      },
      {
        label: "Leave Management",
        to: "/student/dashboard/leave-management",
        icon: FileCheck,
      },
      {
        label: "My Subjects",
        to: "/student/dashboard/subjects",
        icon: BookOpen,
        badge: activeSubjectCount > 0 ? String(activeSubjectCount) : undefined,
      },
      {
        label: "Study Materials",
        to: "/student/dashboard/study-materials",
        icon: FolderOpen,
      },
      {
        label: "Assignments",
        to: "/student/dashboard/assignments",
        icon: ClipboardList,
        badge:
          pendingAssignmentsCount > 0
            ? String(pendingAssignmentsCount)
            : undefined,
      },
      {
        label: "Academic Calendar",
        to: "/student/dashboard/academic-calendar",
        icon: CalendarRange,
      },
      {
        label: "Timetable",
        to: "/student/dashboard/timetable",
        icon: CalendarDays,
      },
      {
        label: "Examinations",
        to: "/student/dashboard/examinations",
        icon: FileText,
      },
      {
        label: "AI Progress",
        to: "/student/dashboard/ai-progress",
        icon: Sparkles,
      },
      {
        label: "Notifications",
        to: "/student/dashboard/notifications",
        icon: Bell,
        badge: activeUnreadCount > 0 ? String(activeUnreadCount) : undefined,
      },
      {
        label: "Messages",
        to: "/student/dashboard/messages",
        icon: MessageSquare,
      },
    ],
    [activeSubjectCount, activeUnreadCount, pendingAssignmentsCount]
  );

  const bottomItems = useMemo(
    () => [
      {
        label: "Settings",
        to: "/student/dashboard/settings",
        icon: Settings,
      },
    ],
    []
  );

  if (loading && !demoMode) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] p-6 flex items-center justify-center">
        <div className="w-full max-w-md">
          <LoadingState
            title="Loading Student Portal"
            description="Fetching your profile, subjects, and academic records..."
          />
        </div>
      </div>
    );
  }

  if ((error || !student) && !demoMode) {
    return (
      <div className="min-h-screen bg-[#F5F7FB] p-6 flex items-center justify-center">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="Unable to Load Student Dashboard"
            message={error || "Student profile unavailable."}
            onRetry={fetchProfile}
          />
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={toggleDemoMode}
              className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
            >
              Preview with Demo Data
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Back to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  const fullName =
    [activeStudent?.firstName, activeStudent?.lastName]
      .filter(Boolean)
      .join(" ") || "Student";

  const avatarUrl = activeStudent?.profilePicture
    ? resolveUploadUrl(activeStudent.profilePicture)
    : "";

  const outletContext = {
    student: activeStudent,
    demoMode,
    dataLoading,
    selectedSubjectCount: activeSubjectCount,
    assignments: activeAssignments,
    results: activeResults,
    attendanceRecords: activeAttendance,
    attendanceSummary: demoMode ? null : attendanceSummary,
    timetable: demoMode ? DEMO_STUDENT_TIMETABLE : [],
    unreadNotifications: activeUnreadCount,
    setUnreadNotifications,
    refreshSummary: loadAcademicSummary,
    onLogout: handleLogout,
  };

  return (
    <DashboardLayout
      portalLabel="STUDENT PORTAL"
      menuItems={menuItems}
      bottomItems={bottomItems}
      pageTitle={pageTitle}
      breadcrumb={`CampusConnect AI / Student / ${pageTitle}`}
      userName={fullName}
      userMeta={activeStudent?.studentId || ""}
      avatarUrl={avatarUrl}
      unreadCount={activeUnreadCount}
      onNotificationClick={() => navigate("/student/dashboard/notifications")}
      onLogout={handleLogout}
      demoMode={demoMode}
      onToggleDemoMode={toggleDemoMode}
    >
      <Outlet context={outletContext} />
    </DashboardLayout>
  );
}

export default StudentDashboard;