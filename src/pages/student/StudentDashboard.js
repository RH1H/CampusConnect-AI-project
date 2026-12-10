
import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";

import {
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";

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

import {
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";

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

// ==========================================
// ROUTE TITLES
// ==========================================

const ROUTE_TITLES = [
  {
    path: "/student/dashboard/ai-learning",
    title: "AI Learning Assistant",
  },
  {
    path: "/student/dashboard/attendance",
    title: "Attendance",
  },
  {
    path: "/student/dashboard/leave-management",
    title: "Leave Management",
  },
  {
    path: "/student/dashboard/subjects",
    title: "My Subjects",
  },
  {
    path: "/student/dashboard/study-materials",
    title: "Study Materials",
  },
  {
    path: "/student/dashboard/assignments/",
    title: "Assignment Details",
  },
  {
    path: "/student/dashboard/assignments",
    title: "Assignments",
  },
  {
    path: "/student/dashboard/academic-calendar",
    title: "Academic Calendar",
  },
  {
    path: "/student/dashboard/timetable",
    title: "Timetable",
  },
  {
    path: "/student/dashboard/examinations",
    title: "Examinations",
  },
  {
    path: "/student/dashboard/ai-progress",
    title: "AI Progress",
  },
  {
    path: "/student/dashboard/notifications",
    title: "Notifications",
  },
  {
    path: "/student/dashboard/messages",
    title: "Messages",
  },
  {
    path: "/student/dashboard/settings",
    title: "Settings",
  },
  {
    path: "/student/dashboard",
    title: "Dashboard",
  },
];

// ==========================================
// STUDENT DASHBOARD
// ==========================================

function StudentDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  // ========================================
  // STABLE NAVIGATION REFERENCE
  // ========================================

  const navigateRef = useRef(navigate);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  // ========================================
  // DEMO MODE
  // ========================================

  const [demoMode, setDemoMode] = useState(
    () =>
      sessionStorage.getItem("studentDemoMode") ===
      "true"
  );

  // ========================================
  // PROFILE STATE
  // ========================================

  const [student, setStudent] = useState(null);

  const [profileLoading, setProfileLoading] =
    useState(true);

  const [error, setError] = useState("");

  // ========================================
  // ACADEMIC DATA STATE
  // ========================================

  const [selectedSubjectIds, setSelectedSubjectIds] =
    useState([]);

  const [assignments, setAssignments] = useState([]);

  const [results, setResults] = useState([]);

  const [attendanceRecords, setAttendanceRecords] =
    useState([]);

  const [attendanceSummary, setAttendanceSummary] =
    useState(null);

  const [unreadNotifications, setUnreadNotifications] =
    useState(0);

  const [dataLoading, setDataLoading] =
    useState(false);

  // Prevent duplicate requests

  const profileRequestRef = useRef(null);
  const summaryRequestRef = useRef(null);

  // Prevent stale requests from updating state
  // after logout or component unmount.

  const mountedRef = useRef(false);
  const sessionActiveRef = useRef(true);

  // ========================================
  // LOGOUT
  // ========================================

  const handleLogout = useCallback(() => {
    sessionActiveRef.current = false;

    clearStudentSession();

    sessionStorage.removeItem("studentDemoMode");

    navigateRef.current("/student/login", {
      replace: true,
    });
  }, []);

  // ========================================
  // TOGGLE DEMO MODE
  // ========================================

  const toggleDemoMode = useCallback(() => {
    setDemoMode((previousMode) => {
      const nextMode = !previousMode;

      sessionStorage.setItem(
        "studentDemoMode",
        String(nextMode)
      );

      return nextMode;
    });
  }, []);

  // ========================================
  // LOAD ACADEMIC SUMMARY
  // ========================================

  const loadAcademicSummary = useCallback(() => {
    // Reuse an existing request instead of
    // starting duplicate API calls.

    if (summaryRequestRef.current) {
      return summaryRequestRef.current;
    }

    if (
      !mountedRef.current ||
      !sessionActiveRef.current ||
      !getStudentToken()
    ) {
      return Promise.resolve();
    }

    setDataLoading(true);

    const request = Promise.resolve()
      .then(async () => {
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

        if (
          !mountedRef.current ||
          !sessionActiveRef.current
        ) {
          return;
        }

        // ==================================
        // SUBJECTS
        // ==================================

        if (
          subjectsRes.status === "fulfilled" &&
          subjectsRes.value?.success
        ) {
          setSelectedSubjectIds(
            subjectsRes.value.selectedSubjectIds || []
          );
        }

        // ==================================
        // ASSIGNMENTS
        // ==================================

        if (
          assignmentsRes.status === "fulfilled" &&
          assignmentsRes.value?.success
        ) {
          setAssignments(
            extractArray(
              assignmentsRes.value,
              "assignments"
            )
          );
        }

        // ==================================
        // EXAMINATION RESULTS
        // ==================================

        if (
          resultsRes.status === "fulfilled" &&
          resultsRes.value?.success
        ) {
          setResults(
            extractArray(resultsRes.value, "results")
          );
        }

        // ==================================
        // ATTENDANCE
        // ==================================

        if (
          attendanceRes.status === "fulfilled" &&
          attendanceRes.value?.success
        ) {
          setAttendanceRecords(
            extractArray(
              attendanceRes.value,
              "records"
            )
          );

          setAttendanceSummary(
            attendanceRes.value.summary || null
          );
        }

        // ==================================
        // NOTIFICATIONS
        // ==================================

        if (
          unreadRes.status === "fulfilled" &&
          unreadRes.value?.success
        ) {
          const count =
            unreadRes.value.unreadCount ??
            unreadRes.value.count ??
            0;

          setUnreadNotifications(Number(count) || 0);
        }

        // Log individual failed requests without
        // replacing the entire dashboard.

        const responses = [
          subjectsRes,
          assignmentsRes,
          resultsRes,
          attendanceRes,
          unreadRes,
        ];

        const requestNames = [
          "Subjects",
          "Assignments",
          "Results",
          "Attendance",
          "Notifications",
        ];

        responses.forEach((response, index) => {
          if (response.status === "rejected") {
            console.warn(
              `Unable to load ${requestNames[index]}:`,
              response.reason?.message ||
                "Request failed"
            );
          }
        });
      })
      .catch((err) => {
        console.error(
          "Academic summary loading error:",
          err?.message || "Unknown error"
        );
      })
      .finally(() => {
        summaryRequestRef.current = null;

        if (
          mountedRef.current &&
          sessionActiveRef.current
        ) {
          setDataLoading(false);
        }
      });

    summaryRequestRef.current = request;

    return request;
  }, []);

  // ========================================
  // FETCH STUDENT PROFILE
  // ========================================

  const fetchProfile = useCallback(() => {
    // Prevent duplicate profile requests.

    if (profileRequestRef.current) {
      return profileRequestRef.current;
    }

    const token = getStudentToken();

    if (!token) {
      handleLogout();
      return Promise.resolve();
    }

    setProfileLoading(true);
    setError("");

    const request = Promise.resolve()
      .then(async () => {
        const response =
          await studentService.getProfile();

        if (
          !mountedRef.current ||
          !sessionActiveRef.current
        ) {
          return;
        }

        if (response?.success && response?.student) {
          const profileWithRole = {
            ...response.student,
            role: "student",
          };

          setStudent(profileWithRole);

          setStoredStudentData(profileWithRole);

          // Stop profile loading immediately.
          // Academic requests continue independently.

          setProfileLoading(false);

          void loadAcademicSummary();
        } else {
          setError(
            response?.message ||
              "Unable to load student profile."
          );
        }
      })
      .catch((err) => {
        if (
          !mountedRef.current ||
          !sessionActiveRef.current
        ) {
          return;
        }

        const status = err.response?.status;

        if (status === 401 || status === 403) {
          handleLogout();
          return;
        }

        setError(
          err.response?.data?.message ||
            "Unable to connect to the server. Please try again."
        );
      })
      .finally(() => {
        profileRequestRef.current = null;

        if (
          mountedRef.current &&
          sessionActiveRef.current
        ) {
          setProfileLoading(false);
        }
      });

    profileRequestRef.current = request;

    return request;
  }, [handleLogout, loadAcademicSummary]);

  // ========================================
  // INITIAL PROFILE LOADING
  // ========================================

  useEffect(() => {
    mountedRef.current = true;
    sessionActiveRef.current = true;

    void fetchProfile();

    return () => {
      mountedRef.current = false;
    };
  }, [fetchProfile]);

  // ========================================
  // ACTIVE LIVE / DEMO DATA
  // ========================================

  const activeStudent = demoMode
    ? DEMO_STUDENT_PROFILE
    : student;

  const activeAssignments = demoMode
    ? DEMO_STUDENT_ASSIGNMENTS
    : assignments;

  const activeResults = demoMode
    ? DEMO_STUDENT_RESULTS
    : results;

  const activeAttendance = demoMode
    ? DEMO_STUDENT_ATTENDANCE_RECORDS
    : attendanceRecords;

  const activeSubjectCount = demoMode
    ? DEMO_STUDENT_SUBJECT_IDS.length
    : selectedSubjectIds.length;

  const activeUnreadCount = demoMode
    ? DEMO_STUDENT_NOTIFICATIONS.filter(
        (notification) => !notification.isRead
      ).length
    : unreadNotifications;

  const activeTimetable = useMemo(
    () => (demoMode ? DEMO_STUDENT_TIMETABLE : []),
    [demoMode]
  );

  // ========================================
  // PENDING ASSIGNMENTS COUNT
  // ========================================

  const pendingAssignmentsCount = useMemo(
    () =>
      activeAssignments.filter((item) => {
        const submissionStatus = String(
          item.submissionStatus || "Not Submitted"
        ).toLowerCase();

        return (
          submissionStatus === "not submitted" ||
          submissionStatus === "pending"
        );
      }).length,
    [activeAssignments]
  );

  // ========================================
  // CURRENT PAGE TITLE
  // ========================================

  const pageTitle = useMemo(() => {
    const match = ROUTE_TITLES.find((route) =>
      location.pathname.startsWith(route.path)
    );

    return match?.title || "Dashboard";
  }, [location.pathname]);

  // ========================================
  // SIDEBAR MENU ITEMS
  // ========================================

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
        badge:
          activeSubjectCount > 0
            ? String(activeSubjectCount)
            : undefined,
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
        badge:
          activeUnreadCount > 0
            ? String(activeUnreadCount)
            : undefined,
      },
      {
        label: "Messages",
        to: "/student/dashboard/messages",
        icon: MessageSquare,
      },
    ],
    [
      activeSubjectCount,
      activeUnreadCount,
      pendingAssignmentsCount,
    ]
  );

  // ========================================
  // BOTTOM MENU ITEMS
  // ========================================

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

  // ========================================
  // STUDENT PROFILE INFORMATION
  // ========================================

  const fullName =
    [
      activeStudent?.firstName,
      activeStudent?.lastName,
    ]
      .filter(Boolean)
      .join(" ") || "Student";

  const avatarUrl = activeStudent?.profilePicture
    ? resolveUploadUrl(activeStudent.profilePicture)
    : "";

  // ========================================
  // NOTIFICATION NAVIGATION
  // ========================================

  const handleNotificationClick = useCallback(() => {
    navigateRef.current(
      "/student/dashboard/notifications"
    );
  }, []);

  // ========================================
  // SHARED OUTLET CONTEXT
  // ========================================

  const outletContext = useMemo(
    () => ({
      student: activeStudent,

      demoMode,

      dataLoading: demoMode ? false : dataLoading,

      selectedSubjectCount: activeSubjectCount,

      assignments: activeAssignments,

      results: activeResults,

      attendanceRecords: activeAttendance,

      attendanceSummary: demoMode
        ? null
        : attendanceSummary,

      timetable: activeTimetable,

      unreadNotifications: activeUnreadCount,

      setUnreadNotifications,

      refreshSummary: loadAcademicSummary,

      refreshProfile: fetchProfile,

      onLogout: handleLogout,
    }),
    [
      activeStudent,
      demoMode,
      dataLoading,
      activeSubjectCount,
      activeAssignments,
      activeResults,
      activeAttendance,
      attendanceSummary,
      activeTimetable,
      activeUnreadCount,
      loadAcademicSummary,
      fetchProfile,
      handleLogout,
    ]
  );

  // ========================================
  // DASHBOARD LAYOUT
  // ========================================
  //
  // IMPORTANT:
  // DashboardLayout is always mounted.
  // Never return a full-page loading screen
  // before rendering DashboardLayout.
  //
  // ========================================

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
      onNotificationClick={handleNotificationClick}
      onLogout={handleLogout}
      demoMode={demoMode}
      onToggleDemoMode={toggleDemoMode}
    >
      {/* ================================== */}
      {/* CONTENT AREA LOADING ONLY          */}
      {/* ================================== */}

      {!demoMode && profileLoading && !student ? (
        <div className="flex min-h-[60vh] w-full items-center justify-center p-6">
          <div className="w-full max-w-md">
            <LoadingState
              title="Loading Student Profile"
              description="Fetching your student information..."
            />
          </div>
        </div>
      ) : !demoMode && !student ? (
        /* ================================== */
        /* CONTENT AREA ERROR ONLY            */
        /* ================================== */

        <div className="flex min-h-[60vh] w-full items-center justify-center p-6">
          <div className="w-full max-w-md space-y-4">
            <ErrorState
              title="Unable to Load Student Dashboard"
              message={
                error || "Student profile unavailable."
              }
              onRetry={fetchProfile}
            />

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={toggleDemoMode}
                className="cursor-pointer rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-[#2160F5] hover:bg-blue-100"
              >
                Preview with Demo Data
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back to Login
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ================================== */
        /* ACTIVE MODULE CONTENT              */
        /* ================================== */

        <>
          {/* Preserve existing content during
              background profile refresh errors. */}

          {!demoMode && error && student && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >
              <span>{error}</span>

              <button
                type="button"
                onClick={fetchProfile}
                disabled={profileLoading}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
              >
                {profileLoading
                  ? "Retrying..."
                  : "Retry"}
              </button>
            </div>
          )}

          <Outlet context={outletContext} />
        </>
      )}
    </DashboardLayout>
  );
}

export default StudentDashboard;
