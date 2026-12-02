import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  Building,
  Calendar,
  CheckCircle2,
  Edit2,
  GraduationCap,
  Mail,
  Phone,
  RefreshCw,
  Save,
  User,
  XCircle,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import { ErrorState, LoadingState } from "../../components/ui/StateViews";
import teacherService, {
  getStoredTeacherData,
  setStoredTeacherData,
} from "../../services/teacherService";

function TeacherProfile() {
  const { teacher: contextTeacher, setTeacher: setContextTeacher, demoMode } =
    useOutletContext();

  const [teacher, setTeacher] = useState(
    () => contextTeacher || getStoredTeacherData()
  );
  const [formData, setFormData] = useState(
    () => contextTeacher || getStoredTeacherData() || {}
  );
  const [loading, setLoading] = useState(() => !demoMode && !contextTeacher);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadProfile = useCallback(async () => {
    const res = await teacherService.getProfile();
    if (!res?.success || !res?.teacher) {
      throw new Error(res?.message || "Unable to load teacher profile.");
    }
    return res.teacher;
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const fresh = await loadProfile();
        if (!cancelled) {
          setTeacher(fresh);
          setFormData(fresh);
          setStoredTeacherData(fresh);
          setContextTeacher?.({ ...fresh, role: "teacher" });
          setError("");
        }
      } catch (err) {
        if (!cancelled && !getStoredTeacherData()) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Unable to load your profile."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [demoMode, loadProfile, setContextTeacher]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const fresh = await loadProfile();
      setTeacher(fresh);
      setFormData(fresh);
      setStoredTeacherData(fresh);
      setContextTeacher?.({ ...fresh, role: "teacher" });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to refresh your profile."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeTeacher = demoMode ? contextTeacher : teacher;
  const activeForm = editing ? formData : activeTeacher || {};

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError("");
    setSuccess("");
  };

  const getSubjectsValue = () => {
    if (Array.isArray(activeForm.subjects)) {
      return activeForm.subjects.join(", ");
    }
    return activeForm.subjects || "";
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (demoMode) {
      setEditing(false);
      setSuccess(
        "Demo Preview: Profile editing is saved to MongoDB when signed in live."
      );
      return;
    }

    const subjects = getSubjectsValue()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      firstName: formData.firstName?.trim() || "",
      lastName: formData.lastName?.trim() || "",
      email: formData.email?.trim() || "",
      mobile: formData.mobile?.trim() || "",
      dateOfBirth: formData.dateOfBirth || "",
      gender: formData.gender || "",
      qualification: formData.qualification?.trim() || "",
      department: formData.department?.trim() || "",
      subjects,
    };

    if (
      !payload.firstName ||
      !payload.lastName ||
      !payload.email ||
      !payload.mobile ||
      !payload.qualification ||
      !payload.department ||
      subjects.length === 0
    ) {
      setError("Please complete all required fields.");
      return;
    }

    try {
      setSaving(true);
      const res = await teacherService.updateProfile(payload);
      if (!res?.success) {
        throw new Error(res?.message || "Failed to update teacher profile.");
      }

      const updated = res.teacher ? res.teacher : { ...teacher, ...payload };
      setTeacher(updated);
      setFormData(updated);
      setStoredTeacherData(updated);
      setContextTeacher?.({ ...updated, role: "teacher" });
      setEditing(false);
      setSuccess("Your profile has been updated successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to update profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return "";
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toISOString().split("T")[0];
  };

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Profile"
        description="Retrieving your teacher profile information..."
      />
    );
  }

  if (!activeTeacher && error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Profile"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  const initials = `${(activeTeacher?.firstName || "T")[0]}${
    (activeTeacher?.lastName || "")[0] || ""
  }`.toUpperCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#2160F5] text-xl font-bold text-white">
            {initials}
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {activeTeacher?.firstName} {activeTeacher?.lastName}
            </h2>
            <p className="text-sm text-slate-500">
              {activeTeacher?.department || "Faculty"} · Teacher ID:{" "}
              {activeTeacher?.teacherId || "Not assigned"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!demoMode ? (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          ) : null}

          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setFormData(activeTeacher || {});
                setEditing(true);
                setError("");
                setSuccess("");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Edit2 className="h-3.5 w-3.5" />
              Edit Profile
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setFormData(activeTeacher || {});
                setEditing(false);
                setError("");
              }}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <form onSubmit={handleSave} className="space-y-6">
        <SectionCard title="Personal Information">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <User className="h-3.5 w-3.5 text-[#2160F5]" /> First Name *
              </label>
              <input
                name="firstName"
                type="text"
                value={activeForm.firstName || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <User className="h-3.5 w-3.5 text-[#2160F5]" /> Last Name *
              </label>
              <input
                name="lastName"
                type="text"
                value={activeForm.lastName || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Mail className="h-3.5 w-3.5 text-[#2160F5]" /> Email Address *
              </label>
              <input
                name="email"
                type="email"
                value={activeForm.email || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Phone className="h-3.5 w-3.5 text-[#2160F5]" /> Mobile Number *
              </label>
              <input
                name="mobile"
                type="tel"
                value={activeForm.mobile || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-[#2160F5]" /> Date of Birth
              </label>
              <input
                name="dateOfBirth"
                type="date"
                value={formatDate(activeForm.dateOfBirth)}
                onChange={handleChange}
                disabled={!editing || saving}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Gender
              </label>
              <select
                name="gender"
                value={activeForm.gender || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Professional Information">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <GraduationCap className="h-3.5 w-3.5 text-[#2160F5]" />{" "}
                Qualification *
              </label>
              <input
                name="qualification"
                type="text"
                value={activeForm.qualification || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Department *
              </label>
              <input
                name="department"
                type="text"
                value={activeForm.department || ""}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Subjects Teaching (comma-separated) *
              </label>
              <input
                name="subjects"
                type="text"
                value={getSubjectsValue()}
                onChange={handleChange}
                disabled={!editing || saving}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Building className="h-3.5 w-3.5 text-[#2160F5]" /> Institution
                Code
              </label>
              <input
                type="text"
                value={activeForm.institutionCode || ""}
                disabled
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
          </div>

          {editing ? (
            <div className="mt-6 flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          ) : null}
        </SectionCard>
      </form>
    </div>
  );
}

export default TeacherProfile;