
import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import API from "../../config/api";


import {
  BookOpen,
  Plus,
  Search,
  Edit,
  Trash2,
  X,
  CheckCircle,
  XCircle,
  GraduationCap,
} from "lucide-react";

import "./AdminSubjects.css";

const API_URL = API.admin + "/subjects"; // Use the admin API base URL from the config
const INSTITUTION_API_URL = API.institution; // Use the institution API base URL from the config

const initialForm = {
  institutionCode: "",
  subjectName: "",
  subjectCode: "",
  department: "",
  course: "",
  academicYear: "",
  semester: "",
};

function AdminSubjects() {
  // -------------------- STATE --------------------

  const [subjects, setSubjects] = useState([]);
  const [institutions, setInstitutions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingInstitutions, setLoadingInstitutions] = useState(false);

  const [error, setError] = useState("");

  const [formData, setFormData] = useState(initialForm);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedInstitutionCode, setSelectedInstitutionCode] =
    useState("");

  // -------------------- AUTH CONFIG --------------------

  const getAuthConfig = () => {
    const token =
      localStorage.getItem("adminToken") ||
      sessionStorage.getItem("adminToken");

    return {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  };

  // -------------------- FETCH REGISTERED INSTITUTIONS --------------------

  const fetchInstitutions = useCallback(async () => {
    try {
      setLoadingInstitutions(true);

      const response = await axios.get(
        INSTITUTION_API_URL,
        getAuthConfig()
      );

      const institutionData = Array.isArray(response.data)
        ? response.data
        : response.data.institutions || [];

      setInstitutions(institutionData);
    } catch (err) {
      console.error("Error fetching institutions:", err);

      setError(
        err.response?.data?.message ||
          "Failed to load registered institutions."
      );
    } finally {
      setLoadingInstitutions(false);
    }
  }, []);

  useEffect(() => {
    fetchInstitutions();
  }, [fetchInstitutions]);

  // -------------------- FETCH SUBJECTS --------------------

  const fetchSubjects = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await axios.get(API_URL, {
        ...getAuthConfig(),
        params: selectedInstitutionCode
          ? { institutionCode: selectedInstitutionCode }
          : {},
      });

      const subjectData = Array.isArray(response.data)
        ? response.data
        : response.data.subjects || [];

      const formattedSubjects = subjectData.map((subject) => ({
        ...subject,
        subjectName: subject.name || subject.subjectName || "",
        subjectCode: subject.code || subject.subjectCode || "",
      }));

      setSubjects(formattedSubjects);
    } catch (err) {
      console.error("Error fetching subjects:", err);

      setError(
        err.response?.data?.message ||
          "Failed to load subjects. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedInstitutionCode]);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  // -------------------- SUBJECT STATISTICS --------------------

  const activeCount = subjects.filter(
    (subject) => subject.status === "Active"
  ).length;

  const inactiveCount = subjects.length - activeCount;

  const filteredSubjects = subjects.filter((subject) =>
    [
      subject.subjectName,
      subject.subjectCode,
      subject.department,
      subject.course,
      subject.academicYear,
      subject.semester,
      subject.institutionCode,
    ]
      .join(" ")
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );

  // -------------------- INSTITUTION NAME --------------------

  const getInstitutionName = (institutionCode) => {
    const institution = institutions.find(
      (item) =>
        item.institutionCode === institutionCode
    );

    return institution
      ? institution.institutionName
      : institutionCode || "-";
  };

  // -------------------- FORM HANDLING --------------------

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const openAddModal = () => {
    setEditingId(null);

    setFormData({
      ...initialForm,
      institutionCode: selectedInstitutionCode,
    });

    setError("");
    setShowModal(true);
  };

  const openEditModal = (subject) => {
    setEditingId(subject._id || subject.id);

    setFormData({
      institutionCode: subject.institutionCode || "",
      subjectName: subject.subjectName || subject.name || "",
      subjectCode: subject.subjectCode || subject.code || "",
      department: subject.department || "",
      course: subject.course || "",
      academicYear: subject.academicYear || "",
      semester: String(subject.semester || ""),
    });

    setError("");
    setShowModal(true);
  };

  // -------------------- ADD / UPDATE SUBJECT --------------------

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");

      const payload = {
        institutionCode: formData.institutionCode,
        name: formData.subjectName.trim(),
        code: formData.subjectCode.trim().toUpperCase(),
        department: formData.department,
        course: formData.course,
        academicYear: formData.academicYear,
        semester: formData.semester,
      };

      if (editingId) {
        await axios.put(
          `${API_URL}/${editingId}`,
          payload,
          getAuthConfig()
        );
      } else {
        await axios.post(
          API_URL,
          payload,
          getAuthConfig()
        );
      }

      await fetchSubjects();

      setShowModal(false);
      setFormData({ ...initialForm });
      setEditingId(null);
    } catch (err) {
      console.error("Error saving subject:", err);

      setError(
        err.response?.data?.message ||
          "Failed to save subject. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  // -------------------- CHANGE SUBJECT STATUS --------------------

  const toggleStatus = async (id) => {
    try {
      setError("");

      const subject = subjects.find(
        (item) => (item._id || item.id) === id
      );

      if (!subject) return;

      const newStatus =
        subject.status === "Active" ? "Inactive" : "Active";

      await axios.patch(
        `${API_URL}/${id}/status`,
        { status: newStatus },
        getAuthConfig()
      );

      await fetchSubjects();
    } catch (err) {
      console.error("Error updating subject status:", err);

      setError(
        err.response?.data?.message ||
          "Failed to update subject status."
      );
    }
  };

  // -------------------- DELETE SUBJECT --------------------

  const deleteSubject = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this subject?"
    );

    if (!confirmed) return;

    try {
      setError("");

      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      await fetchSubjects();
    } catch (err) {
      console.error("Error deleting subject:", err);

      setError(
        err.response?.data?.message ||
          "Failed to delete subject."
      );
    }
  };

  // -------------------- CLOSE MODAL --------------------

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setFormData({ ...initialForm });
    setEditingId(null);
  };

  // -------------------- UI --------------------

  return (
    <div className="admin-subjects-page">

      {/* HEADER */}

      <div className="subjects-header">
        <div>
          <h1>Subject Management</h1>
          <p>Manage subjects across multiple institutions.</p>
        </div>

        <button
          className="add-subject-btn"
          onClick={openAddModal}
          disabled={loadingInstitutions || institutions.length === 0}
        >
          <Plus size={18} />
          Add Subject
        </button>
      </div>

      {/* STATISTICS */}

      <div className="subject-stats">

        <div className="subject-stat-card">
          <div className="stat-icon blue">
            <BookOpen size={23} />
          </div>
          <div>
            <p>Total Subjects</p>
            <h2>{subjects.length}</h2>
          </div>
        </div>

        <div className="subject-stat-card">
          <div className="stat-icon green">
            <CheckCircle size={23} />
          </div>
          <div>
            <p>Active Subjects</p>
            <h2>{activeCount}</h2>
          </div>
        </div>

        <div className="subject-stat-card">
          <div className="stat-icon orange">
            <XCircle size={23} />
          </div>
          <div>
            <p>Inactive Subjects</p>
            <h2>{inactiveCount}</h2>
          </div>
        </div>

        <div className="subject-stat-card">
          <div className="stat-icon purple">
            <GraduationCap size={23} />
          </div>
          <div>
            <p>Departments</p>
            <h2>
              {
                new Set(
                  subjects.map((subject) => subject.department)
                ).size
              }
            </h2>
          </div>
        </div>

      </div>

      {/* SUBJECTS CONTENT */}

      <div className="subjects-content">

        <div className="subjects-toolbar">

          <div>
            <h2>All Subjects</h2>
            <p>View and manage institution subjects.</p>
          </div>

          <div className="subjects-toolbar-actions">

            {/* INSTITUTION FILTER */}

            <div className="institution-filter">
              <select
                value={selectedInstitutionCode}
                onChange={(e) =>
                  setSelectedInstitutionCode(e.target.value)
                }
              >
                <option value="">All Institutions</option>

                {institutions.map((institution) => (
                  <option
                    key={institution._id || institution.institutionCode}
                    value={institution.institutionCode}
                  >
                    {institution.institutionName} (
                    {institution.institutionCode})
                  </option>
                ))}
              </select>
            </div>

            {/* SEARCH */}

            <div className="subject-search">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search subjects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

          </div>

        </div>

        {/* ERROR MESSAGE */}

        {error && (
          <p className="subject-error">
            {error}
          </p>
        )}

        {/* LOADING MESSAGE */}

        {loading && (
          <p className="subject-loading">
            Loading subjects...
          </p>
        )}

        {/* SUBJECT TABLE */}

        {!loading && (
          <div className="subjects-table-wrapper">
            <table className="subjects-table">

              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Subject Code</th>
                  <th>Institution</th>
                  <th>Department</th>
                  <th>Course</th>
                  <th>Academic Year</th>
                  <th>Semester</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredSubjects.length > 0 ? (
                  filteredSubjects.map((subject) => {
                    const subjectId = subject._id || subject.id;

                    return (
                      <tr key={subjectId}>

                        <td className="subject-name">
                          <BookOpen size={17} />
                          {subject.subjectName}
                        </td>

                        <td>{subject.subjectCode}</td>

                        <td>
                          {getInstitutionName(subject.institutionCode)}
                        </td>

                        <td>{subject.department}</td>
                        <td>{subject.course}</td>
                        <td>{subject.academicYear || "-"}</td>
                        <td>{subject.semester}</td>

                        <td>
                          <span
                            className={`subject-status ${
                              subject.status === "Active"
                                ? "active"
                                : "inactive"
                            }`}
                          >
                            {subject.status}
                          </span>
                        </td>

                        <td>
                          <div className="subject-actions">

                            <button
                              className="edit-action"
                              title="Edit subject"
                              onClick={() => openEditModal(subject)}
                            >
                              <Edit size={17} />
                            </button>

                            <button
                              className="toggle-action"
                              title="Change status"
                              onClick={() => toggleStatus(subjectId)}
                            >
                              {subject.status === "Active" ? (
                                <XCircle size={17} />
                              ) : (
                                <CheckCircle size={17} />
                              )}
                            </button>

                            <button
                              className="delete-action"
                              title="Delete subject"
                              onClick={() => deleteSubject(subjectId)}
                            >
                              <Trash2 size={17} />
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="9" className="empty-subjects">
                      {searchTerm
                        ? "No matching subjects found."
                        : "No subjects found. Click Add Subject to create one."}
                    </td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>
        )}

      </div>

      {/* ADD / EDIT MODAL */}

      {showModal && (
        <div
          className="subject-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="subject-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="modal-header">
              <div>
                <h2>
                  {editingId ? "Edit Subject" : "Add New Subject"}
                </h2>
                <p>Enter the subject details below.</p>
              </div>

              <button
                className="modal-close"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>

              {/* REGISTERED INSTITUTION DROPDOWN */}

              <div className="form-group">
                <label>Institution *</label>

                <select
                  name="institutionCode"
                  value={formData.institutionCode}
                  onChange={handleChange}
                  required
                >
                  <option value="">
                    {loadingInstitutions
                      ? "Loading institutions..."
                      : "Select Registered Institution"}
                  </option>

                  {institutions.map((institution) => (
                    <option
                      key={institution._id || institution.institutionCode}
                      value={institution.institutionCode}
                    >
                      {institution.institutionName} (
                      {institution.institutionCode})
                    </option>
                  ))}

                </select>

                {!loadingInstitutions && institutions.length === 0 && (
                  <small>
                    No registered institutions found. Register an institution first.
                  </small>
                )}
              </div>

              {/* SUBJECT NAME */}

              <div className="form-group">
                <label>Subject Name *</label>

                <input
                  type="text"
                  name="subjectName"
                  value={formData.subjectName}
                  onChange={handleChange}
                  placeholder="Enter subject name"
                  required
                />
              </div>

              {/* SUBJECT CODE */}

              <div className="form-group">
                <label>Subject Code *</label>

                <input
                  type="text"
                  name="subjectCode"
                  value={formData.subjectCode}
                  onChange={handleChange}
                  placeholder="Example: CS101"
                  required
                />
              </div>

              {/* DEPARTMENT */}

              <div className="form-group">
                <label>Department *</label>

                <select
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select Department</option>

                  <option value="Computer Science Engineering">
                    Computer Science Engineering
                  </option>

                  <option value="Artificial Intelligence & Data Science">
                    Artificial Intelligence & Data Science
                  </option>

                  <option value="Artificial Intelligence & Machine Learning">
                    Artificial Intelligence & Machine Learning
                  </option>

                  <option value="Information Technology">
                    Information Technology
                  </option>

                  <option value="Electronics & Communication Engineering">
                    Electronics & Communication Engineering
                  </option>

                  <option value="Electrical & Electronics Engineering">
                    Electrical & Electronics Engineering
                  </option>

                  <option value="Mechanical Engineering">
                    Mechanical Engineering
                  </option>

                  <option value="Civil Engineering">
                    Civil Engineering
                  </option>

                  <option value="Chemical Engineering">
                    Chemical Engineering
                  </option>

                  <option value="Biotechnology">
                    Biotechnology
                  </option>

                  <option value="Other">
                    Other
                  </option>
                </select>
              </div>

              {/* COURSE AND ACADEMIC YEAR */}

              <div className="form-row">

                <div className="form-group">
                  <label>Course *</label>

                  <select
                    name="course"
                    value={formData.course}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select Course</option>
                    <option value="B.Tech">B.Tech</option>
                    <option value="B.E.">B.E.</option>
                    <option value="B.Sc.">B.Sc.</option>
                    <option value="B.Com.">B.Com.</option>
                    <option value="BBA">BBA</option>
                    <option value="BCA">BCA</option>
                    <option value="M.Tech">M.Tech</option>
                    <option value="MCA">MCA</option>
                    <option value="Diploma">Diploma</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Academic Year *</label>

                  <select
                    name="academicYear"
                    value={formData.academicYear}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select Academic Year</option>
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="5th Year">5th Year</option>
                  </select>
                </div>

              </div>

              {/* SEMESTER */}

              <div className="form-group">
                <label>Semester *</label>

                <select
                  name="semester"
                  value={formData.semester}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select Semester</option>

                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(
                    (semester) => (
                      <option
                        key={semester}
                        value={String(semester)}
                      >
                        Semester {semester}
                      </option>
                    )
                  )}

                </select>
              </div>

              {/* BUTTONS */}

              <div className="modal-actions">

                <button
                  type="button"
                  className="cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-subject-btn"
                  disabled={saving || institutions.length === 0}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                    ? "Update Subject"
                    : "Save Subject"}
                </button>

              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}

export default AdminSubjects;
