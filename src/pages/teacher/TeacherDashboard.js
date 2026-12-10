
import { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Clock,
  FileCheck,
  FileText,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Settings,
  UserRound,
  Users,
} from "lucide-react";

import DashboardLayout from "../../components/layout/DashboardLayout";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import teacherService, {
  clearTeacherSession,
  extractArray,
  getStoredTeacherData,
  getTeacherToken,
  setStoredTeacherData,
} from "../../services/teacherService";
import {
  DEMO_TEACHER_ANNOUNCEMENTS,
  DEMO_TEACHER_ASSIGNED_CLASSES,
  DEMO_TEACHER_ASSIGNMENTS,
  DEMO_TEACHER_MESSAGES,
  DEMO_TEACHER_PROFILE,
  DEMO_TEACHER_RISK_ASSESSMENTS,
  DEMO_TEACHER_STUDENTS,
  DEMO_TEACHER_TIMETABLE,
} from "../../data/demo/teacherDemoData";

const ROUTE_TITLES = [
  { path: "/teacher/dashboard/ai-learning", title: "AI Learning Tools" },
  { path: "/teacher/dashboard/classes", title: "My Classes" },
  { path: "/teacher/dashboard/students", title: "Students" },
  { path: "/teacher/dashboard/attendance", title: "Attendance" },
  { path: "/teacher/dashboard/leave-requests", title: "Leave Requests" },
  { path: "/teacher/dashboard/assignments", title: "Assignments" },
  { path: "/teacher/dashboard/study-materials", title: "Study Materials" },
  { path: "/teacher/dashboard/academic-calendar", title: "Academic Calendar" },
  { path: "/teacher/dashboard/timetable", title: "Timetable" },
  { path: "/teacher/dashboard/announcements", title: "Announcements" },
  { path: "/teacher/dashboard/reports", title: "Reports" },
  { path: "/teacher/dashboard/ai-analytics", title: "AI Analytics" },
  { path: "/teacher/dashboard/messages", title: "Messages" },
  { path: "/teacher/dashboard/meetings", title: "Meetings" },
  { path: "/teacher/dashboard/profile", title: "My Profile" },
  { path: "/teacher/dashboard/settings", title: "Settings" },
  { path: "/teacher/dashboard", title: "Dashboard" },
];

function TeacherDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [demoMode, setDemoMode] = useState(
    () => sessionStorage.getItem("teacherDemoMode") === "true"
  );

  const [teacher, setTeacher] = useState(() => getStoredTeacherData());
  const [loading, setLoading] = useState(() => !getStoredTeacherData());
  const [error, setError] = useState("");

  const [assignedClasses, setAssignedClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [assignmentSummary, setAssignmentSummary] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const handleLogout = useCallback(() => {
    clearTeacherSession();
    sessionStorage.removeItem("teacherDemoMode");
    navigate("/teacher/login", { replace: true });
  }, [navigate]);

  const toggleDemoMode = useCallback(() => {
    setDemoMode((prev) => {
      const next = !prev;
      sessionStorage.setItem("teacherDemoMode", String(next));
      return next;
    });
  }, []);

  const loadSummary = useCallback(async () => {
    const token = getTeacherToken();
    if (!token) return;

    const [
      classesRes,
      studentsRes,
      assignmentsRes,
      announcementsRes,
      unreadRes,
    ] = await Promise.allSettled([
      teacherService.getMyAssignedClasses(),
      teacherService.getStudents(),
      teacherService.getTeacherAssignments(),
      teacherService.getAnnouncements(),
      teacherService.getUnreadNotificationCount(),
    ]);

    if (classesRes.status === "fulfilled" && classesRes.value?.success) {
      setAssignedClasses(extractArray(classesRes.value, "assignments"));
    }
    if (studentsRes.status === "fulfilled" && studentsRes.value?.success) {
      setStudents(extractArray(studentsRes.value, "students"));
    }
    if (
      assignmentsRes.status === "fulfilled" &&
      assignmentsRes.value?.success
    ) {
      setAssignments(extractArray(assignmentsRes.value, "assignments"));
      setAssignmentSummary(assignmentsRes.value.summary || null);
    }
    if (
      announcementsRes.status === "fulfilled" &&
      announcementsRes.value?.success
    ) {
      setAnnouncements(
        extractArray(announcementsRes.value, "announcements")
      );
    }
    if (unreadRes.status === "fulfilled" && unreadRes.value?.success) {
      setUnreadCount(
        Number(unreadRes.value.unreadCount ?? unreadRes.value.count ?? 0)
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const token = getTeacherToken();
      const stored = getStoredTeacherData();

      if (!token || !stored) {
        if (!cancelled) {
          setLoading(false);
          navigate("/teacher/login", { replace: true });
        }
        return;
      }

      if (!cancelled) {
        setTeacher({ ...stored, role: "teacher" });
        setLoading(false);
      }

      try {
        const profileRes = await teacherService.getProfile();
        if (!cancelled && profileRes?.success && profileRes?.teacher) {
          const fresh = { ...profileRes.teacher, role: "teacher" };
          setTeacher(fresh);
          setStoredTeacherData(fresh);
        }
      } catch (err) {
        if (
          !cancelled &&
          (err.response?.status === 401 || err.response?.status === 403)
        ) {
          handleLogout();
          return;
        }
      }

      if (!cancelled) {
        await loadSummary();
      }
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [handleLogout, loadSummary, navigate]);

  const activeTeacher = demoMode ? DEMO_TEACHER_PROFILE : teacher;
  const activeClasses = demoMode
    ? DEMO_TEACHER_ASSIGNED_CLASSES
    : assignedClasses;
  const activeStudents = demoMode ? DEMO_TEACHER_STUDENTS : students;
  const activeAssignments = demoMode ? DEMO_TEACHER_ASSIGNMENTS : assignments;
  const activeAnnouncements = demoMode
    ? DEMO_TEACHER_ANNOUNCEMENTS
    : announcements;

  const activeAssignmentSummary = useMemo(() => {
    if (!demoMode && assignmentSummary) {
      return assignmentSummary;
    }
    return activeAssignments.reduce(
      (acc, a) => {
        const st = a.stats || {};
        acc.totalAssignments += 1;
        if (String(a.status || "").toLowerCase() === "active") {
          acc.activeAssignments += 1;
        }
        acc.totalSubmissions += Number(
          st.submittedCount ?? a.submissionCount ?? 0
        );
        acc.pendingEvaluations += Number(
          st.pendingEvaluationCount ?? a.pendingEvaluationCount ?? 0
        );
        acc.reviewedSubmissions += Number(
          st.reviewedCount ?? a.reviewedCount ?? 0
        );
        return acc;
      },
      {
        totalAssignments: 0,
        activeAssignments: 0,
        totalSubmissions: 0,
        pendingEvaluations: 0,
        reviewedSubmissions: 0,
      }
    );
  }, [activeAssignments, assignmentSummary, demoMode]);

  const activeUnread = useMemo(() => {
    if (demoMode) {
      return DEMO_TEACHER_MESSAGES.filter((m) => !m.isRead).length;
    }
    return unreadCount;
  }, [demoMode, unreadCount]);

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
        to: "/teacher/dashboard",
        end: true,
        icon: LayoutDashboard,
      },
      {
        label: "My Classes",
        to: "/teacher/dashboard/classes",
        icon: BookOpen,
        badge:
          activeClasses.length > 0 ? String(activeClasses.length) : undefined,
      },
      {
        label: "Students",
        to: "/teacher/dashboard/students",
        icon: Users,
        badge:
          activeStudents.length > 0 ? String(activeStudents.length) : undefined,
      },
      {
        label: "Attendance",
        to: "/teacher/dashboard/attendance",
        icon: ClipboardCheck,
      },
      {
        label: "Leave Requests",
        to: "/teacher/dashboard/leave-requests",
        icon: FileCheck,
      },
      {
        label: "Assignments",
        to: "/teacher/dashboard/assignments",
        icon: FileText,
        badge:
          activeAssignments.length > 0
            ? String(activeAssignments.length)
            : undefined,
      },
      {
        label: "Study Materials",
        to: "/teacher/dashboard/study-materials",
        icon: FolderOpen,
      },
      {
        label: "AI Learning Tools",
        to: "/teacher/dashboard/ai-learning",
        icon: BrainCircuit,
      },
      {
        label: "Academic Calendar",
        to: "/teacher/dashboard/academic-calendar",
        icon: CalendarRange,
      },
      {
        label: "Timetable",
        to: "/teacher/dashboard/timetable",
        icon: CalendarDays,
      },
      {
        label: "Announcements",
        to: "/teacher/dashboard/announcements",
        icon: Megaphone,
      },
      {
        label: "Reports",
        to: "/teacher/dashboard/reports",
        icon: GraduationCap,
      },
      {
        label: "AI Analytics",
        to: "/teacher/dashboard/ai-analytics",
        icon: BarChart3,
      },
      {
        label: "Messages",
        to: "/teacher/dashboard/messages",
        icon: MessageSquare,
      },
      {
        label: "Meetings",
        to: "/teacher/dashboard/meetings",
        icon: Clock,
      },
    ],
    [activeAssignments.length, activeClasses.length, activeStudents.length]
  );

  const bottomItems = useMemo(
    () => [
      {
        label: "My Profile",
        to: "/teacher/dashboard/profile",
        icon: UserRound,
      },
      {
        label: "Settings",
        to: "/teacher/dashboard/settings",
        icon: Settings,
      },
    ],
    []
  );

  if (loading && !demoMode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] p-6">
        <div className="w-full max-w-md">
          <LoadingState
            title="Loading Teacher Portal"
            description="Fetching your classes, students, and teaching workspace..."
          />
        </div>
      </div>
    );
  }

  if ((error || !teacher) && !demoMode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] p-6">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="Unable to Load Teacher Dashboard"
            message={error || "Teacher session unavailable."}
            onRetry={() => window.location.reload()}
          />
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={toggleDemoMode}
              className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#2160F5] hover:bg-blue-100 cursor-pointer"
            >
              Preview with Demo Data
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Back to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  const fullName =
    [activeTeacher?.firstName, activeTeacher?.lastName]
      .filter(Boolean)
      .join(" ") ||
    activeTeacher?.name ||
    "Teacher";

  const outletContext = {
    teacher: activeTeacher,
    setTeacher,
    demoMode,
    assignedClasses: activeClasses,
    students: activeStudents,
    assignments: activeAssignments,
    assignmentSummary: activeAssignmentSummary,
    announcements: activeAnnouncements,
    timetable: demoMode ? DEMO_TEACHER_TIMETABLE : [],
    riskAssessments: demoMode ? DEMO_TEACHER_RISK_ASSESSMENTS : [],
    refreshSummary: loadSummary,
    onLogout: handleLogout,
  };

  return (
    <DashboardLayout
      portalLabel="TEACHER PORTAL"
      menuItems={menuItems}
      bottomItems={bottomItems}
      pageTitle={pageTitle}
      breadcrumb={`CampusConnect AI / Teacher / ${pageTitle}`}
      userName={fullName}
      userMeta={activeTeacher?.teacherId || "Faculty"}
      unreadCount={activeUnread}
      onNotificationClick={() => navigate("/teacher/dashboard/announcements")}
      onLogout={handleLogout}
      demoMode={demoMode}
      onToggleDemoMode={toggleDemoMode}
    >
      <Outlet context={outletContext} />
    </DashboardLayout>
  );
}

export default TeacherDashboard;
