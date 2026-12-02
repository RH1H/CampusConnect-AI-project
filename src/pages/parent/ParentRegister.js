
import { useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import API from "../../config/api";

import {
  BookOpen,
  UserRound,
  Mail,
  Phone,
  LockKeyhole,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import "../teacher/TeacherAuth.css";

function ParentRegister() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const initialFormData = {
    firstName: "",
    lastName: "",
    email: "",
    mobile: "",
    relationship: "",
    institutionCode: "",
    studentId: "",
    password: "",
    confirmPassword: "",
    agree: false,
  };

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({ ...initialFormData });

  const handleChange = (e) => {
    const { name, value, checked, type } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));

    setErrorMessage("");
    setSuccessMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (formData.password.length < 8) {
      setErrorMessage("Password must contain at least 8 characters.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    if (!formData.agree) {
      setErrorMessage("Please accept the Terms and Conditions.");
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await axios.post(
        `${API.parent}/register`,
        formData
      );

      setSuccessMessage(
        response.data?.message ||
        "Parent account registered successfully."
      );

      setFormData({ ...initialFormData });
      setShowPassword(false);
      setShowConfirmPassword(false);
    } catch (error) {
      console.error(
        "Parent registration error:",
        error.response?.data || error.message
      );

      setErrorMessage(
        error.response?.data?.message ||
        "Parent registration failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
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
          <span>Be a part of your child's learning journey.</span>
          <a href="mailto:support@campusconnect.ai">Help center â†—</a>
        </div>
      </header>

      <main className="teacher-auth-main">
        <div className="teacher-auth-card teacher-register-card">
          <section className="teacher-welcome-panel">
            <span className="teacher-eyebrow">
              TOGETHER WE HELP CHILDREN GROW
            </span>

            <h1>
              Every Step.
              <br />
              Every Achievement.
            </h1>

            <p className="teacher-welcome-description">
              Join CampusConnect AI and become an active
              partner in your child's education.
            </p>

            <div className="teacher-visual">
              <div className="teacher-visual-circle">
                <UserRound size={85} />
              </div>
              <div className="teacher-visual-book">
                <BookOpen size={55} />
              </div>
            </div>

            <div className="teacher-benefits">
              <div>
                <span>âœ“</span>
                <section>
                  <h4>Stay informed</h4>
                  <p>View attendance, grades and assignments.</p>
                </section>
              </div>

              <div>
                <span>âœ“</span>
                <section>
                  <h4>Support improvement</h4>
                  <p>Follow learning goals and progress reports.</p>
                </section>
              </div>

              <div>
                <span>âœ“</span>
                <section>
                  <h4>Work with teachers</h4>
                  <p>Stay connected with your child's educators.</p>
                </section>
              </div>
            </div>

            <div className="teacher-register-note">
              <ShieldCheck size={19} />
              <div>
                <strong>Protected parent access</strong>
                <p>
                  Child records are available only after verification.
                </p>
              </div>
            </div>
          </section>

          <section className="teacher-form-panel">
            <div className="teacher-form-heading">
              <h2>Create Parent Account</h2>
              <p>
                Enter your details and your child's school information.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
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

              <div className="teacher-section-label">
                01 &nbsp; PARENT / GUARDIAN DETAILS
              </div>

              <div className="teacher-register-grid">
                <div className="teacher-form-group">
                  <label htmlFor="firstName">First Name</label>
                  <input
                    id="firstName"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    placeholder="Enter first name"
                    required
                  />
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="lastName">Last Name</label>
                  <input
                    id="lastName"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    placeholder="Enter last name"
                    required
                  />
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="email">Email Address</label>
                  <div className="teacher-input-wrapper">
                    <Mail size={17} />
                    <input
                      id="email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="mobile">Mobile Number</label>
                  <div className="teacher-input-wrapper">
                    <Phone size={17} />
                    <input
                      id="mobile"
                      type="tel"
                      name="mobile"
                      value={formData.mobile}
                      onChange={handleChange}
                      placeholder="10-digit mobile number"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      required
                    />
                  </div>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="relationship">
                    Relationship with Child
                  </label>
                  <select
                    id="relationship"
                    name="relationship"
                    value={formData.relationship}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select relationship</option>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="institutionCode">Institution Code</label>
                  <input
                    id="institutionCode"
                    name="institutionCode"
                    value={formData.institutionCode}
                    onChange={handleChange}
                    placeholder="Enter school code"
                    required
                  />
                </div>
              </div>

              <div className="teacher-section-label teacher-password-label">
                02 &nbsp; CHILD DETAILS
              </div>

              <div className="teacher-register-grid">
                <div className="teacher-form-group teacher-full-width">
                  <label htmlFor="studentId">Child's Student ID</label>
                  <div className="teacher-input-wrapper">
                    <UserRound size={17} />
                    <input
                      id="studentId"
                      name="studentId"
                      value={formData.studentId}
                      onChange={handleChange}
                      placeholder="Enter your child's student ID"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="teacher-section-label teacher-password-label">
                03 &nbsp; ACCOUNT SECURITY
              </div>

              <div className="teacher-register-grid">
                <div className="teacher-form-group">
                  <label htmlFor="password">Create Password</label>
                  <div className="teacher-input-wrapper">
                    <LockKeyhole size={17} />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="Create password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="teacher-eye-button"
                      onClick={() =>
                        setShowPassword((previous) => !previous)
                      }
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? (
                        <EyeOff size={17} />
                      ) : (
                        <Eye size={17} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="confirmPassword">Confirm Password</label>
                  <div className="teacher-input-wrapper">
                    <LockKeyhole size={17} />
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="Confirm password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="teacher-eye-button"
                      onClick={() =>
                        setShowConfirmPassword((previous) => !previous)
                      }
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={17} />
                      ) : (
                        <Eye size={17} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <p className="teacher-password-hint">
                Use at least 8 characters for your password.
              </p>

              <label className="teacher-terms">
                <input
                  type="checkbox"
                  name="agree"
                  checked={formData.agree}
                  onChange={handleChange}
                  required
                />
                <span>
                  I agree to the <a href="#terms">Terms and Conditions</a>
                  {" "}and <a href="#privacy">Privacy Policy</a>.
                </span>
              </label>

              <button
                type="submit"
                className="teacher-submit-button"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Creating Account..." : "Create Parent Account"}
                {!isSubmitting && <ArrowRight size={18} />}
              </button>

              <p className="teacher-account-link">
                Already have an account?{" "}
                <Link to="/parent/login">Login here.</Link>
              </p>
            </form>
          </section>
        </div>
      </main>

      <footer className="teacher-auth-footer">
        <span>Â© 2026 CampusConnect AI. All rights reserved.</span>
        <span>Connecting students, parents and teachers.</span>
        <div>
          <a href="#privacy">Privacy Policy</a>
          <span> Â· </span>
          <a href="#terms">Terms of Service</a>
        </div>
      </footer>
    </div>
  );
}

export default ParentRegister;

