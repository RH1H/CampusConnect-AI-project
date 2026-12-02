
import { useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import API from "../../config/api";

import {
  BookOpen,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  GraduationCap,
} from "lucide-react";
import "./StudentLogin.css";

function StudentLogin() {
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const navigate = useNavigate();

  
const handleSubmit = async (e) => {
  e.preventDefault();

  if (!studentId.trim() || !password) {
    setMessage("Please enter your Student ID and password.");
    setMessageType("error");
    return;
  }

  try {
    setLoading(true);
    setMessage("");

    const response = await axios.post(
      API.student + "/login",
      {
        studentId: studentId.trim(),
        password,
      }
    );

    const { token, student } = response.data;

    if (!response.data.success || !token || !student) {
      throw new Error(
        response.data.message || "Invalid login response."
      );
    }

    // Clear old student session.
    localStorage.removeItem("studentToken");
    localStorage.removeItem("studentData");
    sessionStorage.removeItem("studentToken");
    sessionStorage.removeItem("studentData");

    // Ensure the role matches the ProtectedRoute.
    const studentWithRole = {
      ...student,
      role: "student",
    };

    // Store token and student details together.
    const storage = rememberMe ? localStorage : sessionStorage;

    storage.setItem("studentToken", token);
    storage.setItem(
      "studentData",
      JSON.stringify(studentWithRole)
    );

    setMessage("Login successful! Redirecting...");
    setMessageType("success");

    navigate("/student/dashboard", { replace: true });

  } catch (error) {
    console.error("Student Login Error:", error);
    console.log("Backend response:", error.response?.data);

    setMessage(
      error.response?.data?.message ||
      error.message ||
      "Invalid Student ID or password."
    );

    setMessageType("error");
  } finally {
    setLoading(false);
  }
};


  return (
    <div className="login-page">
      <header className="login-header">
        <Link to="/" className="brand">
          <div className="brand-icon">
            <BookOpen size={23} />
          </div>

          <div>
            <div className="brand-name">
              CampusConnect <span>AI</span>
            </div>
            <div className="brand-subtitle">STUDENT PORTAL</div>
          </div>
        </Link>

        <div className="header-help">
          <span>A little help, whenever you need it.</span>
          <a href="mailto:support@campusconnect.ai">
            Help center ↗
          </a>
        </div>
      </header>

      <main className="login-main">
        <div className="login-card">

          <section className="welcome-panel">
            <div className="student-label">MADE FOR STUDENTS</div>

            <h1>
              Welcome Back,
              <br />
              Student!
            </h1>

            <p className="welcome-description">
              Your learning journey continues here.
            </p>

            <div className="student-illustration">
              <div className="illustration-circle circle-one"></div>
              <div className="illustration-circle circle-two"></div>

              <div className="study-card">
                <div className="study-avatar">
                  <GraduationCap size={66} />
                </div>

                <div className="study-book">
                  <BookOpen size={48} />
                </div>

                <div className="study-laptop">
                  <div className="laptop-screen">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <div className="laptop-base"></div>
                </div>
              </div>

              <div className="floating-book">
                <BookOpen size={27} />
              </div>
            </div>

            <div className="welcome-bottom">
              <h3>Learn, Grow and Achieve Together.</h3>
              <p>One connected space. Endless possibilities.</p>
            </div>
          </section>

          <section className="login-form-panel">
            <div className="form-heading">
              <h2>Student Login</h2>
              <p>Sign in to access your learning dashboard.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="studentId">Student ID</label>

                <div className="input-wrapper">
                  <UserRound size={19} />
                  <input
                    id="studentId"
                    type="text"
                    placeholder="Enter your student ID"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>

                <div className="input-wrapper">
                  <LockKeyhole size={19} />

                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </div>
              </div>

              <div className="form-options">
                <label className="remember-option">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me</span>
                </label>

                <Link to="/student/forgot-password">
                  Forgot Password?
                </Link>
              </div>

              {message && (
                <p
                  style={{
                    color: messageType === "success" ? "green" : "red",
                    marginBottom: "12px",
                    fontSize: "14px",
                  }}
                  role="alert"
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                className="login-button"
                disabled={loading}
              >
                {loading ? "Logging in..." : "Login"}
                {!loading && <ArrowRight size={19} />}
              </button>

              <div className="register-link">
                <span>Don't have an account?</span>
                <Link to="/student/register">Register here.</Link>
              </div>

              <div className="secure-note">
                <ShieldCheck size={17} />
                <span>Secure access to your student portal.</span>
              </div>
            </form>
          </section>
        </div>
      </main>

      <footer className="login-footer">
        <span>© 2026 CampusConnect AI. All rights reserved.</span>

        <span className="footer-mission">
          Connecting students, parents and teachers.
        </span>

        <div>
          <a href="#privacy">Privacy Policy</a>
          <span> · </span>
          <a href="#terms">Terms of Service</a>
        </div>
      </footer>
    </div>
  );
}

export default StudentLogin;
