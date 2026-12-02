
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
  Users,
} from "lucide-react";
import "../teacher/TeacherAuth.css";

function ParentLogin() {
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    setErrorMessage("");
    setSuccessMessage("");
  };

  
const handleSubmit = async (e) => {
  e.preventDefault();

  if (loading) return;

  setErrorMessage("");
  setSuccessMessage("");

  if (!formData.email.trim() || !formData.password) {
    setErrorMessage("Please enter your email and password.");
    return;
  }

  try {
    setLoading(true);

    const response = await axios.post(
      `${API.parentAuth}/login`,
      {
        email: formData.email.trim(),
        password: formData.password,
      }
    );

    console.log("Parent login response:", response.data);

    const { token, parent } = response.data;

    if (!token || !parent) {
      setErrorMessage(
        response.data.message || "Invalid server response."
      );
      return;
    }

    const storage = rememberMe ? localStorage : sessionStorage;

    localStorage.removeItem("parentToken");
    localStorage.removeItem("parentData");
    sessionStorage.removeItem("parentToken");
    sessionStorage.removeItem("parentData");

    storage.setItem("parentToken", token);

    storage.setItem(
      "parentData",
      JSON.stringify({
        ...parent,
        role: "parent",
      })
    );

    setSuccessMessage("Login successful! Redirecting...");

    navigate("/parent/dashboard", { replace: true });

  } catch (error) {
    console.error(
      "Parent login error:",
      error.response?.data || error.message
    );

    setErrorMessage(
      error.response?.data?.message ||
      "Login failed. Please check your credentials or server connection."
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
            <p>PARENT PORTAL</p>
          </div>
        </Link>

        <div className="teacher-header-help">
          <span>Stay connected with your child's learning journey.</span>
          <a href="mailto:support@campusconnect.ai">Help center ↗</a>
        </div>
      </header>

      <main className="teacher-auth-main">
        <div className="teacher-auth-card">
          <section className="teacher-welcome-panel">
            <span className="teacher-eyebrow">
              A PARTNER IN YOUR CHILD'S GROWTH
            </span>

            <h1>
              Welcome Back,
              <br />
              Parent!
            </h1>

            <p className="teacher-welcome-description">
              Stay informed, support learning and celebrate
              every milestone in your child's education.
            </p>

            <div className="teacher-visual">
              <div className="teacher-visual-circle">
                <Users size={85} />
              </div>

              <div className="teacher-visual-book">
                <BookOpen size={55} />
              </div>
            </div>

            <div className="teacher-benefits">
              <div>
                <span>✓</span>
                <section>
                  <h4>Track attendance</h4>
                  <p>Stay updated on your child's school attendance.</p>
                </section>
              </div>

              <div>
                <span>✓</span>
                <section>
                  <h4>Monitor performance</h4>
                  <p>View grades, assessments and learning progress.</p>
                </section>
              </div>

              <div>
                <span>✓</span>
                <section>
                  <h4>Connect with teachers</h4>
                  <p>Communicate and collaborate with educators.</p>
                </section>
              </div>
            </div>
          </section>

          <section className="teacher-form-panel">
            <div className="teacher-form-heading">
              <h2>Parent Login</h2>
              <p>Sign in to access your parent dashboard.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="teacher-form-group">
                <label htmlFor="parentEmail">Email Address</label>

                <div className="teacher-input-wrapper">
                  <UserRound size={18} />

                  <input
                    id="parentEmail"
                    name="email"
                    type="email"
                    placeholder="Enter your registered email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="teacher-form-group">
                <label htmlFor="parentPassword">Password</label>

                <div className="teacher-input-wrapper">
                  <LockKeyhole size={18} />

                  <input
                    id="parentPassword"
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
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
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
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  Remember me
                </label>

                <Link to="/parent/forgot-password">
                  Forgot Password?
                </Link>
              </div>

              {errorMessage && (
                <div className="auth-error-message" role="alert">
                  {errorMessage}
                </div>
              )}

              {successMessage && (
                <div className="auth-success-message" role="status">
                  {successMessage}
                </div>
              )}

              <button
                type="submit"
                className="teacher-submit-button"
                disabled={loading}
              >
                {loading ? "Logging in..." : "Login to Parent Dashboard"}

                {!loading && <ArrowRight size={18} />}
              </button>

              <p className="teacher-account-link">
                Don't have an account?{" "}
                <Link to="/parent/register">Register here.</Link>
              </p>

              <div className="teacher-secure-note">
                <ShieldCheck size={17} />
                Secure access to your child's information.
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

export default ParentLogin;
