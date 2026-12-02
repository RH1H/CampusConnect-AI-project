
import { useState, useEffect } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import API from "../../config/api";

import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  Check,
} from "lucide-react";

import "./StudentRegister.css";

// COURSE-WISE DEPARTMENTS
const COURSE_DEPARTMENTS = {
  "B.Tech": [
    "Computer Science Engineering",
    "Artificial Intelligence & Data Science",
    "Artificial Intelligence & Machine Learning",
    "Information Technology",
    "Electronics & Communication Engineering",
    "Electrical & Electronics Engineering",
    "Mechanical Engineering",
    "Civil Engineering",
    "Chemical Engineering",
    "Biotechnology",
  ],

  "B.E.": [
    "Computer Science Engineering",
    "Information Science Engineering",
    "Electronics & Communication Engineering",
    "Electrical & Electronics Engineering",
    "Mechanical Engineering",
    "Civil Engineering",
  ],

  "B.Sc.": [
    "Computer Science",
    "Mathematics",
    "Physics",
    "Chemistry",
    "Statistics",
    "Biotechnology",
    "Microbiology",
    "Data Science",
  ],

  "B.Com.": [
    "General",
    "Computer Applications",
    "Accounting & Finance",
    "Banking & Insurance",
    "Taxation",
  ],

  BBA: [
    "General Management",
    "Finance",
    "Marketing",
    "Human Resource Management",
    "Business Analytics",
  ],

  BCA: [
    "Computer Applications",
    "Data Science",
    "Artificial Intelligence",
    "Cyber Security",
  ],

  BA: [
    "English",
    "Economics",
    "History",
    "Political Science",
    "Psychology",
    "Sociology",
  ],

  "B.Pharmacy": [
    "Pharmaceutics",
    "Pharmacology",
    "Pharmaceutical Chemistry",
    "Pharmacognosy",
    "Pharmacy Practice",
  ],

  "B.Arch": [
    "Architecture",
  ],
};

function StudentRegister() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // INSTITUTIONS
  const [institutions, setInstitutions] = useState([]);
  const [institutionsLoading, setInstitutionsLoading] = useState(true);

  const [customCourse, setCustomCourse] = useState("");
  const [customDepartment, setCustomDepartment] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const [formData, setFormData] = useState({
    studentId: "",
    dob: "",
    firstName: "",
    lastName: "",
    gender: "",
    email: "",
    mobile: "",
    institutionCode: "",
    collegeName: "",
    course: "",
    department: "",
    academicYear: "",
    semester: "",
    section: "",
    parentId: "",
    password: "",
    confirmPassword: "",
    agree: false,
  });

  // FETCH REGISTERED INSTITUTIONS
  useEffect(() => {
    const fetchInstitutions = async () => {
      try {
        const response = await axios.get(
          API.institution
        );

        const institutionList =
          response.data.institutions ||
          response.data.data ||
          response.data;

        setInstitutions(
          Array.isArray(institutionList) ? institutionList : []
        );
      } catch (error) {
        console.error("Failed to fetch institutions:", error);

        setMessage("Unable to load registered institutions.");
        setMessageType("error");
      } finally {
        setInstitutionsLoading(false);
      }
    };

    fetchInstitutions();
  }, []);

  // HANDLE INPUT CHANGES
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));

    setMessage("");
    setMessageType("");
  };

  // HANDLE INSTITUTION CHANGE
  const handleInstitutionChange = (e) => {
    const institutionCode = e.target.value;

    const selectedInstitution = institutions.find(
      (institution) =>
        institution.institutionCode === institutionCode
    );

    setFormData((previous) => ({
      ...previous,
      institutionCode,
      collegeName: selectedInstitution
        ? selectedInstitution.institutionName
        : "",
    }));

    setMessage("");
    setMessageType("");
  };

  // HANDLE COURSE CHANGE
  const handleCourseChange = (e) => {
    const selectedCourse = e.target.value;

    setFormData((previous) => ({
      ...previous,
      course: selectedCourse,
      department: "",
    }));

    setCustomCourse("");
    setCustomDepartment("");

    setMessage("");
    setMessageType("");
  };

  // VALIDATE FORM
  const validateForm = (selectedCourse, selectedDepartment) => {
    const requiredFields = [
      ["Student ID", formData.studentId],
      ["Date of Birth", formData.dob],
      ["First Name", formData.firstName],
      ["Last Name", formData.lastName],
      ["Gender", formData.gender],
      ["Email Address", formData.email],
      ["Mobile Number", formData.mobile],
      ["Institution", formData.institutionCode],
      ["Course", selectedCourse],
      ["Department", selectedDepartment],
      ["Academic Year", formData.academicYear],
      ["Semester", formData.semester],
      ["Section", formData.section],
      ["Parent Linking Code", formData.parentId],
      ["Password", formData.password],
      ["Confirm Password", formData.confirmPassword],
    ];

    const missingField = requiredFields.find(
      ([, value]) => !String(value || "").trim()
    );

    if (missingField) {
      return `Please enter or select ${missingField[0]}.`;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      return "Please enter a valid email address.";
    }

    if (!/^[0-9]{10}$/.test(formData.mobile)) {
      return "Please enter a valid 10-digit mobile number.";
    }

    const passwordPattern =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

    if (!passwordPattern.test(formData.password)) {
      return "Password must contain at least 8 characters, uppercase, lowercase and a number.";
    }

    if (formData.password !== formData.confirmPassword) {
      return "Passwords do not match.";
    }

    if (!formData.agree) {
      return "Please accept the Terms and Conditions.";
    }

    return "";
  };

  // STUDENT REGISTRATION
  const handleSubmit = async (e) => {
    e.preventDefault();

    setMessage("");
    setMessageType("");

    const selectedCourse =
      formData.course === "Other"
        ? customCourse.trim()
        : formData.course;

    const selectedDepartment =
      formData.course === "Other" ||
      formData.department === "Other"
        ? customDepartment.trim()
        : formData.department;

    const validationError = validateForm(
      selectedCourse,
      selectedDepartment
    );

    if (validationError) {
      setMessage(validationError);
      setMessageType("error");
      return;
    }

    setLoading(true);

    try {
      const data = new FormData();

      // STUDENT DETAILS
      data.append("studentId", formData.studentId.trim());
      data.append("firstName", formData.firstName.trim());
      data.append("lastName", formData.lastName.trim());
      data.append("dateOfBirth", formData.dob);
      data.append("gender", formData.gender);
      data.append("email", formData.email.trim().toLowerCase());
      data.append("mobileNumber", formData.mobile.trim());

      // INSTITUTION DETAILS
      data.append("institutionCode", formData.institutionCode);
      data.append("collegeName", formData.collegeName);

      // COURSE DETAILS
      data.append("course", selectedCourse);
      data.append("department", selectedDepartment);
      data.append("academicYear", formData.academicYear);
      data.append("semester", formData.semester);
      data.append("section", formData.section);

      // PARENT DETAILS
      data.append("parentLinkingCode", formData.parentId.trim());

      // ACCOUNT DETAILS
      data.append("password", formData.password);
      data.append("confirmPassword", formData.confirmPassword);
      data.append("termsAccepted", String(formData.agree));

      const response = await axios.post(
        API.student + "/register",
        data
      );

      setMessage(
        response.data.message || "Student registration successful!"
      );

      setMessageType("success");

      // RESET FORM
      setFormData({
        studentId: "",
        dob: "",
        firstName: "",
        lastName: "",
        gender: "",
        email: "",
        mobile: "",
        institutionCode: "",
        collegeName: "",
        course: "",
        department: "",
        academicYear: "",
        semester: "",
        section: "",
        parentId: "",
        password: "",
        confirmPassword: "",
        agree: false,
      });

      setCustomCourse("");
      setCustomDepartment("");

    } catch (error) {
      console.error("Student Registration Error:", error);

      setMessage(
        error.response?.data?.message ||
          "Registration failed. Please check your backend server."
      );

      setMessageType("error");

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">

      {/* HEADER */}
      <header className="register-header">
        <Link to="/" className="register-brand">
          <div className="register-brand-icon">
            <BookOpen size={21} />
          </div>

          <div>
            <h2>
              CampusConnect <span>AI</span>
            </h2>
            <p>STUDENT PORTAL</p>
          </div>
        </Link>

        <div className="register-help">
          <span>A little help, whenever you need it.</span>
          <a href="mailto:support@campusconnect.ai">
            Help center ↗
          </a>
        </div>
      </header>

      {/* MAIN */}
      <main className="register-main">
        <div className="register-card">

          {/* LEFT WELCOME PANEL */}
          <section className="register-welcome">
            <span className="register-eyebrow">
              YOUR NEXT CHAPTER
            </span>

            <h1>
              Big dreams.
              <br />
              Bright beginnings.
            </h1>

            <p className="register-intro">
              A connected learning journey starts with you.
            </p>

            {/* STUDENT ILLUSTRATION */}
            <div className="register-illustration">
              <div className="illustration-background" />

              <div className="illustration-student">
                <div className="student-hair" />

                <div className="student-face">
                  <span className="student-eyes">• •</span>
                  <span className="student-smile">⌣</span>
                </div>

                <div className="student-neck" />
                <div className="student-body" />
                <div className="student-arm" />
              </div>

              <div className="illustration-laptop">
                <div className="laptop-display">
                  <BookOpen size={24} />
                </div>
                <div className="laptop-keyboard" />
              </div>

              <div className="illustration-desk" />

              <div className="illustration-books">
                <span />
                <span />
                <span />
              </div>

              <div className="illustration-plant">
                <span />
                <span />
                <span />
                <div />
              </div>
            </div>

            {/* BENEFITS */}
            <div className="register-benefits">
              <div className="benefit-item">
                <div className="benefit-check">
                  <Check size={12} />
                </div>

                <div>
                  <h4>Learn your way</h4>
                  <p>
                    Your classes, progress and goals, all in one place.
                  </p>
                </div>
              </div>

              <div className="benefit-item">
                <div className="benefit-check">
                  <Check size={12} />
                </div>

                <div>
                  <h4>Stay connected</h4>
                  <p>
                    Keep your teachers and parents part of your journey.
                  </p>
                </div>
              </div>

              <div className="benefit-item">
                <div className="benefit-check">
                  <Check size={12} />
                </div>

                <div>
                  <h4>Grow with confidence</h4>
                  <p>Celebrate every step forward.</p>
                </div>
              </div>
            </div>

            <div className="register-security-card">
              <ShieldCheck size={19} />

              <div>
                <h4>Better, together.</h4>
                <p>
                  Use your parent linking code to connect your
                  family to your learning.
                </p>
              </div>
            </div>
          </section>

          {/* RIGHT REGISTRATION FORM */}
          <section className="register-form-panel">
            <div className="register-form-heading">
              <h2>Create Your Student Account</h2>
              <p>
                Join CampusConnect AI and take control of your
                learning journey.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate>

              {/* STUDENT DETAILS */}
              <div className="form-section-label">
                <span>01</span> STUDENT DETAILS
              </div>

              <div className="register-grid">

                <div className="register-field">
                  <label htmlFor="studentId">Student ID</label>
                  <input
                    id="studentId"
                    name="studentId"
                    value={formData.studentId}
                    onChange={handleChange}
                    placeholder="Enter your student ID"
                    required
                  />
                </div>

                <div className="register-field">
                  <label htmlFor="dob">Date of Birth</label>
                  <div className="register-input-icon">
                    <input
                      id="dob"
                      type="date"
                      name="dob"
                      value={formData.dob}
                      onChange={handleChange}
                      max={new Date().toISOString().split("T")[0]}
                      required
                    />
                    <CalendarDays size={16} />
                  </div>
                </div>

                <div className="register-field">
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

                <div className="register-field">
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

                <div className="register-field">
                  <label htmlFor="gender">Gender</label>
                  <div className="register-select">
                    <select
                      id="gender"
                      name="gender"
                      value={formData.gender}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">
                        Prefer not to say
                      </option>
                    </select>
                    <ChevronDown size={15} />
                  </div>
                </div>

                <div className="register-field">
                  <label htmlFor="email">Email Address</label>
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

                <div className="register-field">
                  <label htmlFor="mobile">Mobile Number</label>
                  <input
                    id="mobile"
                    type="tel"
                    name="mobile"
                    value={formData.mobile}
                    onChange={handleChange}
                    placeholder="Enter mobile number"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    required
                  />
                </div>

              </div>

              {/* COLLEGE DETAILS */}
              <div className="form-section-label">
                <span>02</span> COLLEGE DETAILS
              </div>

              <div className="register-grid">

                {/* REGISTERED INSTITUTION */}
                <div className="register-field">
                  <label htmlFor="institutionCode">
                    Registered Institution
                  </label>

                  <div className="register-select">
                    <select
                      id="institutionCode"
                      name="institutionCode"
                      value={formData.institutionCode}
                      onChange={handleInstitutionChange}
                      required
                      disabled={institutionsLoading}
                    >
                      <option value="">
                        {institutionsLoading
                          ? "Loading institutions..."
                          : "Select your institution"}
                      </option>

                      {institutions.map((institution) => (
                        <option
                          key={
                            institution._id ||
                            institution.institutionCode
                          }
                          value={institution.institutionCode}
                        >
                          {institution.institutionName}
                        </option>
                      ))}
                    </select>

                    <ChevronDown size={15} />
                  </div>

                  {!institutionsLoading &&
                    institutions.length === 0 && (
                      <small>
                        No registered institutions available.
                      </small>
                    )}
                </div>

                {/* COURSE */}
                <div className="register-field">
                  <label htmlFor="course">Course</label>

                  <div className="register-select">
                    <select
                      id="course"
                      name="course"
                      value={formData.course}
                      onChange={handleCourseChange}
                      required
                    >
                      <option value="">Select course</option>
                      <option value="B.Tech">B.Tech</option>
                      <option value="B.E.">B.E.</option>
                      <option value="B.Sc.">B.Sc.</option>
                      <option value="B.Com.">B.Com.</option>
                      <option value="BBA">BBA</option>
                      <option value="BCA">BCA</option>
                      <option value="BA">BA</option>
                      <option value="B.Pharmacy">B.Pharmacy</option>
                      <option value="B.Arch">B.Arch</option>
                      <option value="Other">Other</option>
                    </select>

                    <ChevronDown size={15} />
                  </div>
                </div>

                {/* CUSTOM COURSE */}
                {formData.course === "Other" && (
                  <div className="register-field">
                    <label htmlFor="customCourse">
                      Enter Course Name
                    </label>

                    <input
                      id="customCourse"
                      type="text"
                      value={customCourse}
                      onChange={(e) =>
                        setCustomCourse(e.target.value)
                      }
                      placeholder="Enter your course name"
                      required
                    />
                  </div>
                )}

                {/* DEPARTMENT */}
                <div className="register-field">
                  <label htmlFor="department">
                    Department / Branch
                  </label>

                  {formData.course &&
                  formData.course !== "Other" ? (
                    <div className="register-select">
                      <select
                        id="department"
                        name="department"
                        value={formData.department}
                        onChange={handleChange}
                        required
                      >
                        <option value="">Select department</option>

                        {(
                          COURSE_DEPARTMENTS[formData.course] || []
                        ).map((department) => (
                          <option
                            key={department}
                            value={department}
                          >
                            {department}
                          </option>
                        ))}

                        <option value="Other">Other</option>
                      </select>

                      <ChevronDown size={15} />
                    </div>
                  ) : formData.course === "Other" ? (
                    <input
                      type="text"
                      value={customDepartment}
                      onChange={(e) =>
                        setCustomDepartment(e.target.value)
                      }
                      placeholder="Enter your department"
                      required
                    />
                  ) : (
                    <input
                      type="text"
                      placeholder="Select a course first"
                      disabled
                    />
                  )}
                </div>

                {/* CUSTOM DEPARTMENT */}
                {formData.course !== "Other" &&
                  formData.department === "Other" && (
                    <div className="register-field">
                      <label htmlFor="customDepartment">
                        Enter Department Name
                      </label>

                      <input
                        id="customDepartment"
                        type="text"
                        value={customDepartment}
                        onChange={(e) =>
                          setCustomDepartment(e.target.value)
                        }
                        placeholder="Enter your department"
                        required
                      />
                    </div>
                  )}

                {/* ACADEMIC YEAR */}
                <div className="register-field">
                  <label htmlFor="academicYear">
                    Academic Year
                  </label>

                  <div className="register-select">
                    <select
                      id="academicYear"
                      name="academicYear"
                      value={formData.academicYear}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select academic year</option>
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                      <option value="5th Year">5th Year</option>
                    </select>

                    <ChevronDown size={15} />
                  </div>
                </div>

                {/* SEMESTER */}
                <div className="register-field">
                  <label htmlFor="semester">Semester</label>

                  <div className="register-select">
                    <select
                      id="semester"
                      name="semester"
                      value={formData.semester}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select semester</option>

                      {Array.from({ length: 10 }, (_, i) => (
                        <option
                          key={i + 1}
                          value={String(i + 1)}
                        >
                          {i + 1}
                          {i === 0
                            ? "st"
                            : i === 1
                            ? "nd"
                            : i === 2
                            ? "rd"
                            : "th"}
                          {" Semester"}
                        </option>
                      ))}
                    </select>

                    <ChevronDown size={15} />
                  </div>
                </div>

                {/* SECTION */}
                <div className="register-field">
                  <label htmlFor="section">Section</label>

                  <div className="register-select">
                    <select
                      id="section"
                      name="section"
                      value={formData.section}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select section</option>
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                      <option value="C">Section C</option>
                      <option value="D">Section D</option>
                      <option value="E">Section E</option>
                      <option value="Other">Other</option>
                    </select>

                    <ChevronDown size={15} />
                  </div>
                </div>

              </div>

              {/* PARENT DETAILS */}
              <div className="form-section-label">
                <span>03</span> PARENT DETAILS
              </div>

              <div className="register-grid">
                <div className="register-field">
                  <label htmlFor="parentId">
                    Parent ID or Parent Linking Code
                  </label>

                  <input
                    id="parentId"
                    name="parentId"
                    value={formData.parentId}
                    onChange={handleChange}
                    placeholder="Enter parent ID or linking code"
                    required
                  />
                </div>
              </div>

              {/* PASSWORD */}
              <div className="form-section-label password-section-label">
                <span>04</span> KEEP YOUR ACCOUNT SAFE
              </div>

              <div className="register-grid">

                <div className="register-field">
                  <label htmlFor="password">
                    Create Password
                  </label>

                  <div className="register-password">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="Create a password"
                      required
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowPassword(!showPassword)
                      }
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="register-field">
                  <label htmlFor="confirmPassword">
                    Confirm Password
                  </label>

                  <div className="register-password">
                    <input
                      id="confirmPassword"
                      type={
                        showConfirmPassword ? "text" : "password"
                      }
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="Re-enter password"
                      required
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(
                          !showConfirmPassword
                        )
                      }
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                </div>

              </div>

              <p className="password-hint">
                Use 8+ characters with uppercase, lowercase and a number.
              </p>

              {/* TERMS */}
              <label className="register-terms">
                <input
                  type="checkbox"
                  name="agree"
                  checked={formData.agree}
                  onChange={handleChange}
                />

                <span>
                  I agree to the{" "}
                  <a href="#terms">Terms and Conditions</a> and{" "}
                  <a href="#privacy">Privacy Policy</a>.
                </span>
              </label>

              {/* RESPONSE MESSAGE */}
              {message && (
                <div
                  role="alert"
                  style={{
                    padding: "10px",
                    marginBottom: "14px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    background:
                      messageType === "success"
                        ? "#dcfce7"
                        : "#fee2e2",
                    color:
                      messageType === "success"
                        ? "#166534"
                        : "#b91c1c",
                  }}
                >
                  {message}
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit"
                className="create-account-button"
                disabled={loading || institutionsLoading}
                style={{
                  opacity:
                    loading || institutionsLoading ? 0.7 : 1,
                  cursor:
                    loading || institutionsLoading
                      ? "not-allowed"
                      : "pointer",
                }}
              >
                {loading
                  ? "Creating Account..."
                  : "Create Account"}

                {!loading && <ArrowRight size={17} />}
              </button>

              <p className="existing-account">
                Already have an account?{" "}
                <Link to="/student/login">Login here.</Link>
              </p>

            </form>
          </section>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="register-footer">
        <span>
          © 2026 CampusConnect AI. All rights reserved.
        </span>

        <span>
          Intelligent Parent, Teacher & Student Collaboration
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

export default StudentRegister;
