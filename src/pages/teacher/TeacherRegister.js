
import { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import API from "../../config/api";

import {
  BookOpen,
  UserRound,
  Mail,
  Phone,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  GraduationCap,
} from "lucide-react";
import "./TeacherAuth.css";

function TeacherRegister() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    teacherId: "",
    firstName: "",
    lastName: "",
    email: "",
    mobile: "",
    qualification: "",
    department: "",
    subjects: "",
    institutionCode: "",
    password: "",
    confirmPassword: "",
    agree: false,
  });

  const handleChange = (e) => {
    const { name, value, checked, type } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  
const handleSubmit = async (e) => {
  e.preventDefault();

  if (loading) return;

  if (formData.password.length < 8) {
    alert("Password must contain at least 8 characters.");
    return;
  }

  if (formData.password !== formData.confirmPassword) {
    alert("Passwords do not match.");
    return;
  }

  if (!formData.agree) {
    alert("Please accept the Terms and Conditions.");
    return;
  }

  try {
    setLoading(true);

    const response = await axios.post(
      API.teacher + "/register",
      formData
    );

    alert(response.data.message);

    setFormData({
      teacherId: "",
      firstName: "",
      lastName: "",
      email: "",
      mobile: "",
      qualification: "",
      department: "",
      subjects: "",
      institutionCode: "",
      password: "",
      confirmPassword: "",
      agree: false,
    });

  } catch (error) {
    console.error(
      "Teacher registration error:",
      error.response?.data || error.message
    );

    alert(
      error.response?.data?.message ||
      "Teacher registration failed. Please try again."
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
            <h2>CampusConnect <span>AI</span></h2>
            <p>TEACHER PORTAL</p>
          </div>
        </Link>

        <div className="teacher-header-help">
          <span>We're here to support your teaching journey.</span>
          <a href="mailto:support@campusconnect.ai">Help center ↗</a>
        </div>
      </header>

      <main className="teacher-auth-main">
        <div className="teacher-auth-card teacher-register-card">

          <section className="teacher-welcome-panel">
            <span className="teacher-eyebrow">YOUR IMPACT STARTS HERE</span>

            <h1>
              Inspire Minds.
              <br />
              Shape Futures.
            </h1>

            <p className="teacher-welcome-description">
              Join CampusConnect AI and make every
              student's learning journey count.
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
                  <h4>One connected classroom</h4>
                  <p>Manage your classes in one place.</p>
                </section>
              </div>

              <div>
                <span>✓</span>
                <section>
                  <h4>Understand every learner</h4>
                  <p>Use academic insights to guide students.</p>
                </section>
              </div>

              <div>
                <span>✓</span>
                <section>
                  <h4>Collaborate with families</h4>
                  <p>Keep parents informed and involved.</p>
                </section>
              </div>
            </div>

            <div className="teacher-register-note">
              <ShieldCheck size={19} />
              <div>
                <strong>Trusted educator access</strong>
                <p>Your institution verifies teacher accounts.</p>
              </div>
            </div>
          </section>

          <section className="teacher-form-panel">
            <div className="teacher-form-heading">
              <h2>Create Your Teacher Account</h2>
              <p>
                Register with your institution details to join
                CampusConnect AI.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="teacher-section-label">
                01 &nbsp; TEACHER DETAILS
              </div>

              <div className="teacher-register-grid">
                <div className="teacher-form-group">
                  <label htmlFor="teacherId">Teacher ID</label>
                  <div className="teacher-input-wrapper">
                    <UserRound size={17} />
                    <input
                      id="teacherId"
                      name="teacherId"
                      value={formData.teacherId}
                      onChange={handleChange}
                      placeholder="Enter teacher ID"
                      required
                    />
                  </div>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="institutionCode">Institution Code</label>
                  <input
                    id="institutionCode"
                    name="institutionCode"
                    value={formData.institutionCode}
                    onChange={handleChange}
                    placeholder="Enter institution code"
                    required
                  />
                </div>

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
                  <label htmlFor="qualification">Qualification</label>
                  <select
                    id="qualification"
                    name="qualification"
                    value={formData.qualification}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select qualification</option>
                    <option value="B.Ed">B.Ed</option>
                    <option value="M.Ed">M.Ed</option>
                    <option value="B.A">B.A</option>
                    <option value="B.Sc">B.Sc</option>
                    <option value="B.Com">B.Com</option>
                    <option value="M.A">M.A</option>
                    <option value="M.Sc">M.Sc</option>
                    <option value="Ph.D">Ph.D</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="department">Department</label>
                  <select
                    id="department"
                    name="department"
                    value={formData.department}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select department</option>
                    <option value="Mathematics">Mathematics</option>
                    <option value="Science">Science</option>
                    <option value="English">English</option>
                    <option value="Social Studies">Social Studies</option>
                    <option value="Computer Science">Computer Science</option>
                    <option value="Languages">Languages</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="teacher-form-group teacher-full-width">
                  <label htmlFor="subjects">Subjects Teaching</label>
                  <input
                    id="subjects"
                    name="subjects"
                    value={formData.subjects}
                    onChange={handleChange}
                    placeholder="e.g. Mathematics, Physics"
                    required
                  />
                </div>
              </div>

              <div className="teacher-section-label teacher-password-label">
                02 &nbsp; ACCOUNT SECURITY
              </div>

              <div className="teacher-register-grid">
                <div className="teacher-form-group">
                  <label htmlFor="password">Create Password</label>
                  <div className="teacher-input-wrapper">
                    <LockIcon />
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
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <div className="teacher-form-group">
                  <label htmlFor="confirmPassword">Confirm Password</label>
                  <div className="teacher-input-wrapper">
                    <LockIcon />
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
                        setShowConfirmPassword(!showConfirmPassword)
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
                disabled={loading}
              >
              {loading ? "Submitting..." : "Create Teacher Account"}
              {!loading && <ArrowRight size={18} />}
              </button>

              <p className="teacher-account-link">
                Already have an account?{" "}
                <Link to="/teacher/login">Login here.</Link>
              </p>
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

function LockIcon() {
  return <span className="teacher-lock-symbol"><ShieldCheck size={17} /></span>;
}

export default TeacherRegister;
