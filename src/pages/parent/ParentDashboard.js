
import { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarCheck,
  CalendarRange,
  Clock,
  FileCheck,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Sparkles,
} from "lucide-react";

import DashboardLayout from "../../components/layout/DashboardLayout";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import parentService, {
  clearParentSession,
  getParentToken,
  getStoredParentData,
  setStoredParentData,
} from "../../services/parentService";
import {
  DEMO_PARENT_ASSIGNMENTS,
  DEMO_PARENT_ATTENDANCE,
  DEMO_PARENT_NOTIFICATIONS,
  DEMO_PARENT_PROFILE,
  DEMO_PARENT_RESULTS,
  DEMO_PARENT_STUDENT,
} from "../../data/demo/parentDemoData";

const ROUTE_TITLES = [
  { path: "/parent/dashboard/attendance", title: "Child Attendance" },
  { path: "/parent/dashboard/leave-management", title: "Leave Management" },
  { path: "/parent/dashboard/reports", title: "Academic Reports" },
  { path: "/parent/dashboard/ai-progress", title: "AI Progress" },
  { path: "/parent/dashboard/academic-calendar", title: "Academic Calendar" },
  { path: "/parent/dashboard/messages", title: "Messages" },
  { path: "/parent/dashboard/notifications", title: "Notifications" },
  { path: "/parent/dashboard/meetings", title: "Meetings" },
  { path: "/parent/dashboard/settings", title: "Settings" },
  { path: "/parent/dashboard", title: "Child Overview" },
];

function ParentDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [demoMode, setDemoMode] = useState(
    () => sessionStorage.getItem("parentDemoMode") === "true"
  );

  const [parent, setParent] = useState(() => getStoredParentData());
  const [student, setStudent] = useState(
    () => getStoredParentData()?.student || null
  );
  const [attendanceData, setAttendanceData] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(() => !getStoredParentData());
  const [error, setError] = useState("");

  const handleLogout = useCallback(() => {
    clearParentSession();
    sessionStorage.removeItem("parentDemoMode");
    navigate("/parent/login", { replace: true });
  }, [navigate]);

  const toggleDemoMode = useCallback(() => {
    setDemoMode((prev) => {
      const next = !prev;
      sessionStorage.setItem("parentDemoMode", String(next));
      return next;
    });
  }, []);

  const loadSummary = useCallback(async () => {
    const token = getParentToken();
    if (!token) return;

    const [attendanceRes, unreadRes] = await Promise.allSettled([
      parentService.getAttendance(),
      parentService.getUnreadNotificationCount(),
    ]);

    if (attendanceRes.status === "fulfilled" && attendanceRes.value?.success) {
      setAttendanceData(attendanceRes.value);
      if (attendanceRes.value.student) {
        setStudent(attendanceRes.value.student);
        const current = getStoredParentData();
        if (current) {
          setStoredParentData({
            ...current,
            student: {
              ...current.student,
              ...attendanceRes.value.student,
            },
          });
        }
      }
    } else if (
      attendanceRes.status === "rejected" &&
      (attendanceRes.reason?.response?.status === 401 ||
        attendanceRes.reason?.response?.status === 403)
    ) {
      handleLogout();
      return;
    }

    if (unreadRes.status === "fulfilled" && unreadRes.value?.success) {
      setUnreadNotifications(
        Number(unreadRes.value.unreadCount ?? unreadRes.value.count ?? 0)
      );
    }
  }, [handleLogout]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const token = getParentToken();
      const stored = getStoredParentData();

      if (!token || !stored) {
        if (!cancelled) {
          setLoading(false);
          navigate("/parent/login", { replace: true });
        }
        return;
      }

      if (stored.role && stored.role !== "parent") {
        if (!cancelled) handleLogout();
        return;
      }

      if (!cancelled) {
        setParent({ ...stored, role: "parent" });
        setStudent(stored.student || null);
        setLoading(false);
      }

      if (!cancelled && !demoMode) {
        await loadSummary();
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [demoMode, handleLogout, loadSummary, navigate]);

  const activeParent = demoMode ? DEMO_PARENT_PROFILE : parent;
  const activeStudent = demoMode ? DEMO_PARENT_STUDENT : student;
  const activeAttendance = demoMode
    ? DEMO_PARENT_ATTENDANCE
    : attendanceData;
  const activeUnreadCount = demoMode
    ? DEMO_PARENT_NOTIFICATIONS.filter((n) => !n.isRead).length
    : unreadNotifications;

  const pageTitle = useMemo(() => {
    const match = ROUTE_TITLES.find((route) =>
      location.pathname.startsWith(route.path)
    );
    return match?.title || "Child Overview";
  }, [location.pathname]);

  const menuItems = useMemo(
    () => [
      {
        label: "Overview",
        to: "/parent/dashboard",
        end: true,
        icon: LayoutDashboard,
      },
      {
        label: "Attendance",
        to: "/parent/dashboard/attendance",
        icon: CalendarCheck,
      },
      {
        label: "Leave Management",
        to: "/parent/dashboard/leave-management",
        icon: FileCheck,
      },
      {
        label: "Academic Reports",
        to: "/parent/dashboard/reports",
        icon: FileText,
      },
      {
        label: "Academic Calendar",
        to: "/parent/dashboard/academic-calendar",
        icon: CalendarRange,
      },
      {
        label: "AI Progress",
        to: "/parent/dashboard/ai-progress",
        icon: Sparkles,
      },
      {
        label: "Messages",
        to: "/parent/dashboard/messages",
        icon: MessageSquare,
      },
      {
        label: "Meetings",
        to: "/parent/dashboard/meetings",
        icon: Clock,
      },
      {
        label: "Notifications",
        to: "/parent/dashboard/notifications",
        icon: Bell,
        badge:
          activeUnreadCount > 0 ? String(activeUnreadCount) : undefined,
      },
    ],
    [activeUnreadCount]
  );

  const bottomItems = useMemo(
    () => [
      {
        label: "Settings",
        to: "/parent/dashboard/settings",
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
            title="Loading Parent Portal"
            description="Fetching your linked student profile and attendance..."
          />
        </div>
      </div>
    );
  }

  if ((error || !parent) && !demoMode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] p-6">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="Unable to Load Parent Dashboard"
            message={error || "Parent session unavailable."}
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

  const parentName =
    [activeParent?.firstName, activeParent?.lastName]
      .filter(Boolean)
      .join(" ") ||
    activeParent?.name ||
    "Parent";

  const childSummaryText = activeStudent
    ? `Child: ${activeStudent.firstName} ${activeStudent.lastName} (${activeStudent.studentId})`
    : activeParent?.relationship || "Parent";

  const outletContext = {
    parent: activeParent,
    student: activeStudent,
    demoMode,
    attendanceData: activeAttendance,
    assignments: demoMode ? DEMO_PARENT_ASSIGNMENTS : [],
    results: demoMode ? DEMO_PARENT_RESULTS : [],
    unreadNotifications: activeUnreadCount,
    setUnreadNotifications,
    refreshSummary: loadSummary,
    onLogout: handleLogout,
  };

  return (
    <DashboardLayout
      portalLabel="PARENT PORTAL"
      menuItems={menuItems}
      bottomItems={bottomItems}
      pageTitle={pageTitle}
      breadcrumb={`CampusConnect AI / Parent / ${pageTitle}`}
      userName={parentName}
      userMeta={childSummaryText}
      unreadCount={activeUnreadCount}
      onNotificationClick={() => navigate("/parent/dashboard/notifications")}
      onLogout={handleLogout}
      demoMode={demoMode}
      onToggleDemoMode={toggleDemoMode}
    >
      <Outlet context={outletContext} />
    </DashboardLayout>
  );
}

export default ParentDashboard;