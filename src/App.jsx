
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

// Landing Page
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Features from "./components/Features";
import HowItWorks from "./components/HowItWorks";
import Footer from "./components/Footer";
import AICapabilities from "./components/AICapabilities";
import FAQ from "./components/FAQ";
import Contact from "./components/Contact";

// Student Portal
import StudentLogin from "./pages/student/StudentLogin";
import StudentRegister from "./pages/student/StudentRegister";
import StudentDashboard from "./pages/student/StudentDashboard";
import StudentOverview from "./pages/student/StudentOverview";
import StudentAttendance from "./pages/student/StudentAttendance";
import MySubjects from "./pages/student/MySubjects";
import StudentAssignments from "./pages/student/StudentAssignments";
import StudentAssignmentDetail from "./pages/student/StudentAssignmentDetail";
import StudentStudyMaterials from "./pages/student/StudentStudyMaterials";
import StudentTimetable from "./pages/student/StudentTimetable";
import StudentExaminations from "./pages/student/StudentExaminations";
import StudentAIProgress from "./pages/student/StudentAIProgress";
import StudentNotifications from "./pages/student/StudentNotifications";
import StudentMessages from "./pages/student/StudentMessages";
import StudentSettings from "./pages/student/StudentSettings";
import StudentLeaveManagement from "./pages/student/StudentLeaveManagement";

// Teacher Portal
import TeacherLogin from "./pages/teacher/TeacherLogin";
import TeacherRegister from "./pages/teacher/TeacherRegister";
import TeacherDashboard from "./pages/teacher/TeacherDashboard";
import TeacherOverview from "./pages/teacher/TeacherOverview";
import TeacherClasses from "./pages/teacher/TeacherClasses";
import TeacherStudents from "./pages/teacher/TeacherStudents";
import TeacherAttendance from "./pages/teacher/TeacherAttendance";
import TeacherAssignments from "./pages/teacher/TeacherAssignments";
import TeacherStudyMaterials from "./pages/teacher/TeacherStudyMaterials";
import TeacherTimetable from "./pages/teacher/TeacherTimetable";
import TeacherAnnouncements from "./pages/teacher/TeacherAnnouncements";
import TeacherReports from "./pages/teacher/TeacherReports";
import TeacherMessages from "./pages/teacher/TeacherMessages";
import TeacherProfile from "./pages/teacher/TeacherProfile";
import TeacherSettings from "./pages/teacher/TeacherSettings";
import TeacherAIAnalytics from "./pages/teacher/TeacherAIAnalytics";
import TeacherLeaveRequests from "./pages/teacher/TeacherLeaveRequests";

// Parent Portal
import ParentLogin from "./pages/parent/ParentLogin";
import ParentRegister from "./pages/parent/ParentRegister";
import ParentDashboard from "./pages/parent/ParentDashboard";
import ParentOverview from "./pages/parent/ParentOverview";
import ParentAttendance from "./pages/parent/ParentAttendance";
import ParentAIProgress from "./pages/parent/ParentAIProgress";
import ParentReports from "./pages/parent/ParentReports";
import ParentMessages from "./pages/parent/ParentMessages";
import ParentNotifications from "./pages/parent/ParentNotifications";
import ParentMeetings from "./pages/parent/ParentMeetings";
import ParentSettings from "./pages/parent/ParentSettings";
import ParentLeaveManagement from "./pages/parent/ParentLeaveManagement";

// Admin Portal
import AdminLogin from "./pages/admin/AdminLogin";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminSubjects from "./pages/admin/AdminSubjects";
import AdminTeacherAssignments from "./pages/admin/AdminTeacherAssignments";

// Academic Calendar & Exams - Phase 2
import TeacherAcademicCalendar from "./pages/teacher/TeacherAcademicCalendar";
import StudentAcademicCalendar from "./pages/student/StudentAcademicCalendar";
import ParentAcademicCalendar from "./pages/parent/ParentAcademicCalendar";

// ==========================================
// HOME PAGE
// ==========================================

function Home() {
  return (
    <>
      <Navbar />

      <main>
        <Hero />
        <Features />
        <AICapabilities />
        <HowItWorks />
        <FAQ />
        <Contact />
      </main>

      <Footer />
    </>
  );
}

// ==========================================
// JWT DECODER
// ==========================================

function decodeToken(token) {
  try {
    const parts = token.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const base64 = parts[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded = base64.padEnd(
      Math.ceil(base64.length / 4) * 4,
      "="
    );

    const bytes = Uint8Array.from(
      atob(padded),
      (char) => char.charCodeAt(0)
    );

    return JSON.parse(
      new TextDecoder().decode(bytes)
    );
  } catch {
    return null;
  }
}

// ==========================================
// SESSION VALIDATION
// ==========================================

function getValidSession(role) {
  const tokenKey = `${role}Token`;
  const dataKey = `${role}Data`;

  const storages = [
    sessionStorage,
    localStorage,
  ];

  for (const storage of storages) {
    try {
      const token = storage.getItem(tokenKey);
      const storedData = storage.getItem(dataKey);

      if (!token || !storedData) {
        continue;
      }

      const data = JSON.parse(storedData);
      const payload = decodeToken(token);

      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !payload
      ) {
        continue;
      }

      const tokenRole = String(
        payload.role || ""
      ).trim().toLowerCase();

      const profileRole = String(
        data.role || ""
      ).trim().toLowerCase();

      // Validate token role.
      if (tokenRole !== role) {
        continue;
      }

      // Validate profile role when available.
      if (profileRole && profileRole !== role) {
        continue;
      }

      // Validate token expiration.
      if (
        typeof payload.exp !== "number" ||
        !Number.isFinite(payload.exp) ||
        payload.exp * 1000 <= Date.now()
      ) {
        continue;
      }

      return {
        token,
        data,
      };
    } catch (error) {
      console.error(
        "Session validation failed:",
        error
      );
    }
  }

  return null;
}

// ==========================================
// PROTECTED ROUTE
// ==========================================

function ProtectedRoute({ children, role }) {
  const session = getValidSession(role);

  if (!session) {
    return (
      <Navigate
        to={`/${role}/login`}
        replace
      />
    );
  }

  return children;
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* =================================
            LANDING PAGE
        ================================= */}

        <Route
          path="/"
          element={<Home />}
        />

        {/* =================================
            STUDENT AUTHENTICATION
        ================================= */}

        <Route
          path="/student/login"
          element={<StudentLogin />}
        />

        <Route
          path="/student/register"
          element={<StudentRegister />}
        />

        {/* =================================
            STUDENT DASHBOARD
        ================================= */}

        <Route
          path="/student/dashboard"
          element={
            <ProtectedRoute role="student">
              <StudentDashboard />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<StudentOverview />}
          />

          <Route
            path="attendance"
            element={<StudentAttendance />}
          />

          <Route
            path="leave-management"
            element={<StudentLeaveManagement />}
          />

          <Route
            path="subjects"
            element={<MySubjects />}
          />

          <Route
            path="study-materials"
            element={<StudentStudyMaterials />}
          />

          <Route
            path="assignments"
            element={<StudentAssignments />}
          />

          <Route
            path="assignments/:assignmentId"
            element={<StudentAssignmentDetail />}
          />

          <Route
            path="timetable"
            element={<StudentTimetable />}
          />

          <Route
            path="examinations"
            element={<StudentExaminations />}
          />

          <Route
            path="academic-calendar"
            element={<StudentAcademicCalendar />}
          />

          <Route
            path="ai-progress"
            element={<StudentAIProgress />}
          />

          <Route
            path="notifications"
            element={<StudentNotifications />}
          />

          <Route
            path="messages"
            element={<StudentMessages />}
          />

          <Route
            path="settings"
            element={<StudentSettings />}
          />

          <Route
            path="*"
            element={
              <Navigate
                to="/student/dashboard"
                replace
              />
            }
          />
        </Route>

        {/* =================================
            TEACHER AUTHENTICATION
        ================================= */}

        <Route
          path="/teacher/login"
          element={<TeacherLogin />}
        />

        <Route
          path="/teacher/register"
          element={<TeacherRegister />}
        />

        {/* =================================
            TEACHER DASHBOARD
        ================================= */}

        <Route
          path="/teacher/dashboard"
          element={
            <ProtectedRoute role="teacher">
              <TeacherDashboard />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<TeacherOverview />}
          />

          <Route
            path="classes"
            element={<TeacherClasses />}
          />

          <Route
            path="students"
            element={<TeacherStudents />}
          />

          <Route
            path="attendance"
            element={<TeacherAttendance />}
          />

          <Route
            path="leave-requests"
            element={<TeacherLeaveRequests />}
          />

          <Route
            path="assignments"
            element={<TeacherAssignments />}
          />

          <Route
            path="study-materials"
            element={<TeacherStudyMaterials />}
          />

          <Route
            path="timetable"
            element={<TeacherTimetable />}
          />

          <Route
            path="academic-calendar"
            element={<TeacherAcademicCalendar />}
          />

          <Route
            path="announcements"
            element={<TeacherAnnouncements />}
          />

          <Route
            path="reports"
            element={<TeacherReports />}
          />

          <Route
            path="messages"
            element={<TeacherMessages />}
          />

          <Route
            path="ai-analytics"
            element={<TeacherAIAnalytics />}
          />

          <Route
            path="profile"
            element={<TeacherProfile />}
          />

          <Route
            path="settings"
            element={<TeacherSettings />}
          />

          <Route
            path="*"
            element={
              <Navigate
                to="/teacher/dashboard"
                replace
              />
            }
          />
        </Route>

        {/* =================================
            PARENT AUTHENTICATION
        ================================= */}

        <Route
          path="/parent/login"
          element={<ParentLogin />}
        />

        <Route
          path="/parent/register"
          element={<ParentRegister />}
        />

        {/* =================================
            PARENT DASHBOARD
        ================================= */}

        <Route
          path="/parent/dashboard"
          element={
            <ProtectedRoute role="parent">
              <ParentDashboard />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<ParentOverview />}
          />

          <Route
            path="attendance"
            element={<ParentAttendance />}
          />

          <Route
            path="leave-management"
            element={<ParentLeaveManagement />}
          />

          <Route
            path="reports"
            element={<ParentReports />}
          />

          <Route
            path="ai-progress"
            element={<ParentAIProgress />}
          />

          <Route
            path="messages"
            element={<ParentMessages />}
          />

          <Route
            path="notifications"
            element={<ParentNotifications />}
          />

          <Route
            path="meetings"
            element={<ParentMeetings />}
          />

          <Route
            path="academic-calendar"
            element={<ParentAcademicCalendar />}
          />

          <Route
            path="settings"
            element={<ParentSettings />}
          />

          <Route
            path="*"
            element={
              <Navigate
                to="/parent/dashboard"
                replace
              />
            }
          />
        </Route>

        {/* =================================
            ADMIN AUTHENTICATION
        ================================= */}

        <Route
          path="/admin/login"
          element={<AdminLogin />}
        />

        {/* =================================
            ADMIN DASHBOARD
        ================================= */}

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute role="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* =================================
            ADMIN SUBJECT MANAGEMENT
        ================================= */}

        <Route
          path="/admin/subjects"
          element={
            <ProtectedRoute role="admin">
              <AdminSubjects />
            </ProtectedRoute>
          }
        />

        {/* =================================
            ADMIN TEACHER ASSIGNMENTS
        ================================= */}

        <Route
          path="/admin/teacher-assignments"
          element={
            <ProtectedRoute role="admin">
              <AdminTeacherAssignments />
            </ProtectedRoute>
          }
        />

        {/* ADMIN DEFAULT ROUTE */}

        <Route
          path="/admin"
          element={
            <Navigate
              to="/admin/dashboard"
              replace
            />
          }
        />

        {/* =================================
            INVALID ROUTE FALLBACK
        ================================= */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;