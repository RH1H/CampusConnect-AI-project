
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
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
import "./TeacherAuth.css";

function TeacherLogin() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [formData, setFormData] = useState({
    teacherId: "",
    password: "",
  });

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    setError("");
  };

  
const handleSubmit = async (e) => {
  e.preventDefault();

  setError("");
  setSuccess("");
  setLoading(true);

  try {
    const response = await axios.post(
      API.teacher + "/login",
      {
        teacherId: formData.teacherId.trim(),
        password: formData.password,
      }
    );

    const { token, teacher } = response.data;

    if (!response.data.success || !token || !teacher) {
      throw new Error(
        response.data.message || "Invalid login response."
      );
    }

    // Clear previous teacher session.
    localStorage.removeItem("teacherToken");
    localStorage.removeItem("teacherData");
    sessionStorage.removeItem("teacherToken");
    sessionStorage.removeItem("teacherData");

    // IMPORTANT: Add the teacher role.
    const teacherWithRole = {
      ...teacher,
      role: "teacher",
    };

    // Store according to Remember Me.
    const storage = rememberMe ? localStorage : sessionStorage;

    storage.setItem("teacherToken", token);
    storage.setItem(
      "teacherData",
      JSON.stringify(teacherWithRole)
    );

    setSuccess("Login successful! Redirecting...");

    navigate("/teacher/dashboard", { replace: true });

  } catch (err) {
    console.error("Teacher login error:", err);

    setError(
      err.response?.data?.message ||
        err.message ||
        "Unable to login. Please try again."
    );
  } finally {
    setLoading(false);
  }
};

  return (
    <div className="teacher-auth-page">
      <header className="teacher-auth-header">
        <Link to="/" className="teacher-auth-brand">
          <div className="teacher-brand-icon">
            <BookOpen size={22} />
          </div>
          <div>
            <h2>
              CampusConnect <span>AI</span>
            </h2>
            <p>TEACHER PORTAL</p>
          </div>
        </Link>

        <div className="teacher-header-help">
          <span>We're here to support your teaching journey.</span>
          <a href="mailto:support@campusconnect.ai">Help center ↗</a>
        </div>
      </header>

      <main className="teacher-auth-main">
        <div className="teacher-auth-card">
          <section className="teacher-welcome-panel">
            <span className="teacher-eyebrow">
              EMPOWERING EDUCATORS
            </span>

            <h1>
              Welcome Back,
              <br />
              Teacher!
            </h1>

            <p className="teacher-welcome-description">
              Inspire students, track progress and make
              learning meaningful every day.
            </p>

            <div className="teacher-visual">
              <div className="teacher-visual-circle">
                <GraduationCap size={90} />
              </div>
              <div className="teacher-visual-book">
                <BookOpen size={55} />
              </div>
            </div>

            <div className="teacher-benefits">
              <div>
                <span>✓</span>
                <section>
                  <h4>Manage your classroom</h4>
                  <p>Keep classes and student records organized.</p>
                </section>
              </div>

              <div>
                <span>✓</span>
                <section>
                  <h4>Track student progress</h4>
                  <p>Monitor attendance and academic performance.</p>
                </section>
              </div>

              <div>
                <span>✓</span>
                <section>
                  <h4>Connect with parents</h4>
                  <p>Build stronger parent-teacher relationships.</p>
                </section>
              </div>
            </div>
          </section>

          <section className="teacher-form-panel">
            <div className="teacher-form-heading">
              <h2>Teacher Login</h2>
              <p>Sign in to access your teacher dashboard.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="teacher-form-group">
                <label htmlFor="teacherId">Teacher ID / Email</label>
                <div className="teacher-input-wrapper">
                  <UserRound size={18} />
                  <input
                    id="teacherId"
                    name="teacherId"
                    type="text"
                    placeholder="Enter your teacher ID or email"
                    value={formData.teacherId}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="teacher-form-group">
                <label htmlFor="password">Password</label>
                <div className="teacher-input-wrapper">
                  <LockKeyhole size={18} />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={formData.password}
                    onChange={handleChange}
                    required
                  />
                  <button
                    type="button"
                    className="teacher-eye-button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </div>

              <div className="teacher-form-options">
                <label>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) =>
                      setRememberMe(e.target.checked)
                    }
                  />
                  Remember me
                </label>

                <Link to="/teacher/forgot-password">
                  Forgot Password?
                </Link>
              </div>

              {error && (
                <p style={{ color: "#dc2626", marginBottom: "12px" }}>
                  {error}
                </p>
              )}

              {success && (
                <p style={{ color: "green", marginBottom: "12px" }}>
                  {success}
                </p>
              )}

              <button
                type="submit"
                className="teacher-submit-button"
                disabled={loading}
              >
                {loading ? "Signing in..." : "Login to Dashboard"}
                {!loading && <ArrowRight size={18} />}
              </button>

              <p className="teacher-account-link">
                Don't have an account?{" "}
                <Link to="/teacher/register">Register here.</Link>
              </p>

              <div className="teacher-secure-note">
                <ShieldCheck size={17} />
                Secure access to your teacher portal.
              </div>
            </form>
          </section>
        </div>
      </main>

      <footer className="teacher-auth-footer">
        <span>© 2026 CampusConnect AI. All rights reserved.</span>
        <span>Connecting students, parents and teachers.</span>
        <div>
          <a href="#privacy">Privacy Policy</a>
          <span> · </span>
          <a href="#terms">Terms of Service</a>
        </div>
      </footer>
    </div>
  );
}

export default TeacherLogin;
