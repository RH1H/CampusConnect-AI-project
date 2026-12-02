
import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ClipboardList, UserPlus, RefreshCw } from "lucide-react";
import "./AdminTeacherAssignments.css";
import API from "../../config/api";

const API_URL = API.admin + "/assignments"; // Use the admin API base URL from the config

function AdminTeacherAssignments() {
  const navigate = useNavigate();

  const [teachers, setTeachers] = useState([]);
  const [assignments, setAssignments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    teacherId: "",
    institutionCode: "",
    course: "",
    department: "",
    academicYear: "",
    semester: "",
    section: "",
    subject: "",
  });

  const getToken = () => {
    return (
      localStorage.getItem("adminToken") ||
      sessionStorage.getItem("adminToken")
    );
  };

  const getAuthConfig = () => ({
    headers: {
      Authorization: `Bearer ${getToken()}`,
    },
  });

  const handleAuthError = (err) => {
    if (err.response?.status === 401 || err.response?.status === 403) {
      localStorage.removeItem("adminToken");
      localStorage.removeItem("adminData");
      sessionStorage.removeItem("adminToken");
      sessionStorage.removeItem("adminData");

      navigate("/admin/login");
      return true;
    }

    return false;
  };

  const fetchData = async () => {
    const token = getToken();

    if (!token) {
      navigate("/admin/login");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const [teacherResponse, assignmentResponse] = await Promise.all([
        axios.get(`${API_URL}/teachers`, getAuthConfig()),
        axios.get(API_URL, getAuthConfig()),
      ]);

      setTeachers(teacherResponse.data.teachers || []);
      setAssignments(assignmentResponse.data.assignments || []);
    } catch (err) {
      if (handleAuthError(err)) return;

      setError(
        err.response?.data?.message ||
          "Failed to load teachers and assignments."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleTeacherChange = (e) => {
    const selectedTeacher = teachers.find(
      (teacher) => teacher.teacherId === e.target.value
    );

    setFormData((previous) => ({
      ...previous,
      teacherId: selectedTeacher?.teacherId || "",
      institutionCode: selectedTeacher?.institutionCode || "",
      department: selectedTeacher?.department || "",
      subject: "",
    }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setMessage("");
    setError("");

    if (!formData.teacherId) {
      setError("Please select a teacher.");
      return;
    }

    try {
      setSubmitting(true);

      const response = await axios.post(
        API_URL,
        formData,
        getAuthConfig()
      );

      setMessage(
        response.data.message || "Teacher assigned successfully."
      );

      setFormData({
        teacherId: "",
        institutionCode: "",
        course: "",
        department: "",
        academicYear: "",
        semester: "",
        section: "",
        subject: "",
      });

      await fetchData();
    } catch (err) {
      if (handleAuthError(err)) return;

      setError(
        err.response?.data?.message ||
          "Failed to assign teacher. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedTeacher = teachers.find(
    (teacher) => teacher.teacherId === formData.teacherId
  );

  if (loading) {
    return (
      <div className="assignment-loading">
        Loading teacher assignments...
      </div>
    );
  }

  return (
    <div className="admin-assignments-page">
      <div className="assignment-page-header">
        <div>
          <h2>Teacher Assignments</h2>
          <p>Assign active teachers to courses, semesters and sections.</p>
        </div>

        <button
          type="button"
          className="assignment-refresh-btn"
          onClick={fetchData}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {message && (
        <div className="assignment-success-message">
          {message}
        </div>
      )}

      {error && (
        <div className="assignment-error-message">
          {error}
        </div>
      )}

      <div className="assignment-form-card">
        <div className="assignment-card-heading">
          <UserPlus size={21} />
          <div>
            <h3>Assign a Teacher</h3>
            <p>Enter the class details and select a teacher.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="assignment-form-grid">
            <div className="assignment-form-group">
              <label>Select Teacher</label>
              <select
                name="teacherId"
                value={formData.teacherId}
                onChange={handleTeacherChange}
                required
              >
                <option value="">Choose an active teacher</option>

                {teachers.map((teacher) => (
                  <option
                    key={teacher._id}
                    value={teacher.teacherId}
                  >
                    {teacher.teacherId} - {teacher.firstName}{" "}
                    {teacher.lastName}
                  </option>
                ))}
              </select>
            </div>

            <div className="assignment-form-group">
              <label>Institution Code</label>
              <input
                type="text"
                value={formData.institutionCode}
                placeholder="Automatically filled"
                readOnly
              />
            </div>

            <div className="assignment-form-group">
              <label>Department</label>
              <input
                type="text"
                value={formData.department}
                placeholder="Automatically filled"
                readOnly
              />
            </div>

            <div className="assignment-form-group">
              <label>Course</label>
              <input
                type="text"
                name="course"
                value={formData.course}
                onChange={handleChange}
                placeholder="Example: B.Tech"
                required
              />
            </div>

            <div className="assignment-form-group">
              <label>Academic Year</label>
              <input
                type="text"
                name="academicYear"
                value={formData.academicYear}
                onChange={handleChange}
                placeholder="Example: 2026-2027"
                required
              />
            </div>

            <div className="assignment-form-group">
              <label>Semester</label>
              <input
                type="text"
                name="semester"
                value={formData.semester}
                onChange={handleChange}
                placeholder="Example: 1"
                required
              />
            </div>

            <div className="assignment-form-group">
              <label>Section</label>
              <input
                type="text"
                name="section"
                value={formData.section}
                onChange={handleChange}
                placeholder="Example: A"
                required
              />
            </div>

            <div className="assignment-form-group">
              <label>Subject</label>
              <select
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                disabled={!selectedTeacher}
                required
              >
                <option value="">
                  {selectedTeacher
                    ? "Select a subject"
                    : "Select a teacher first"}
                </option>

                {(selectedTeacher?.subjects || []).map(
                  (subject, index) => (
                    <option key={index} value={subject}>
                      {subject}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="assignment-submit-btn"
            disabled={submitting}
          >
            <UserPlus size={17} />
            {submitting ? "Assigning..." : "Assign Teacher"}
          </button>
        </form>
      </div>

      <div className="assignment-table-card">
        <div className="assignment-card-heading">
          <ClipboardList size={21} />
          <div>
            <h3>Assigned Teachers</h3>
            <p>View the existing teacher assignments.</p>
          </div>
        </div>

        <div className="assignment-table-wrapper">
          <table className="assignment-table">
            <thead>
              <tr>
                <th>Teacher ID</th>
                <th>Teacher Name</th>
                <th>Course</th>
                <th>Department</th>
                <th>Academic Year</th>
                <th>Semester</th>
                <th>Section</th>
                <th>Subject</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {assignments.length > 0 ? (
                assignments.map((assignment) => (
                  <tr key={assignment._id}>
                    <td>
                      {assignment.teacher?.teacherId || "-"}
                    </td>
                    <td>
                      {assignment.teacher
                        ? `${assignment.teacher.firstName} ${assignment.teacher.lastName}`
                        : "Teacher unavailable"}
                    </td>
                    <td>{assignment.course}</td>
                    <td>{assignment.department}</td>
                    <td>{assignment.academicYear}</td>
                    <td>{assignment.semester}</td>
                    <td>{assignment.section}</td>
                    <td>{assignment.subject}</td>
                    <td>
                      <span
                        className={`assignment-status ${
                          assignment.status === "Active"
                            ? "active"
                            : "inactive"
                        }`}
                      >
                        {assignment.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="assignment-empty">
                    No teacher assignments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default AdminTeacherAssignments;
