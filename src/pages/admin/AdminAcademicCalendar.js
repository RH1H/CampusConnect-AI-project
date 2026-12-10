import { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import API from "../../config/api";
import calendarExamService from "../../services/calendarExamService";
import {
  Calendar as CalendarIcon,
  Clock,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  XCircle,
  Search,
  Send,
  Ban,
} from "lucide-react";

const EVENT_CATEGORIES = [
  "Holiday",
  "Internal Examination",
  "Semester Examination",
  "Academic Event",
  "Assignment Deadline",
  "Workshop",
  "Seminar",
  "General Event",
];

const EXAM_TYPES = [
  "Internal Examination 1",
  "Internal Examination 2",
  "Semester Examination",
  "Lab Practical Examination",
  "Supplementary Examination",
  "Class Test / Quiz",
];

const toLocalDateTimeInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const toLocalDateInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const getCategoryBadgeStyle = (category = "") => {
  if (category.includes("Examination")) return "bg-rose-100 text-rose-800";
  if (category === "Holiday") return "bg-emerald-100 text-emerald-800";
  if (category === "Assignment Deadline") return "bg-amber-100 text-amber-800";
  if (category === "Workshop" || category === "Seminar") {
    return "bg-purple-100 text-purple-800";
  }
  return "bg-blue-100 text-blue-800";
};

export default function AdminAcademicCalendar() {
  const [activeTab, setActiveTab] = useState("calendar");
  const [events, setEvents] = useState([]);
  const [exams, setExams] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [instFilter, setInstFilter] = useState("all");
  const [courseFilter, setCourseFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [timeScope, setTimeScope] = useState("all"); // "all" | "upcoming" | "completed"

  // Modals
  const [showEventModal, setShowEventModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    open: false,
    title: "",
    message: "",
    confirmLabel: "Confirm",
    onConfirm: null,
  });

  const [eventForm, setEventForm] = useState({
    title: "",
    description: "",
    category: "Academic Event",
    institutionCode: "",
    course: "",
    department: "",
    academicYear: "",
    semester: "",
    section: "",
    startDate: "",
    endDate: "",
    venue: "Campus",
    targetAudience: "All",
    status: "Published",
  });

  const [examForm, setExamForm] = useState({
    examName: "",
    examType: "Internal Examination 1",
    subjectId: "",
    institutionCode: "",
    course: "",
    department: "",
    academicYear: "",
    semester: "",
    section: "",
    examDate: "",
    startTime: "09:30",
    endTime: "12:30",
    examHall: "",
    maxMarks: 100,
    instructions: "Carry your student ID card. Electronic devices are prohibited.",
    status: "Published",
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const token =
        localStorage.getItem("adminToken") || sessionStorage.getItem("adminToken");

      const [eventsRes, examsRes, instRes, subjRes] = await Promise.all([
        calendarExamService.getAdminEvents({}),
        calendarExamService.getAdminExams({}),
        axios.get(API.institution),
        axios.get(`${API.admin}/subjects`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      setEvents(eventsRes.events || []);
      setExams(examsRes.exams || []);
      setInstitutions(instRes.data.institutions || instRes.data || []);
      setSubjects(subjRes.data.subjects || subjRes.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load calendar data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const subjectsForExamInstitution = useMemo(() => {
    if (!examForm.institutionCode) return subjects;
    return subjects.filter(
      (s) =>
        String(s.institutionCode || "").toUpperCase() ===
        String(examForm.institutionCode).toUpperCase()
    );
  }, [subjects, examForm.institutionCode]);

  const openCreateEvent = () => {
    setEditingItem(null);
    setEventForm({
      title: "",
      description: "",
      category: "Academic Event",
      institutionCode: institutions[0]?.institutionCode || "",
      course: "",
      department: "",
      academicYear: "",
      semester: "",
      section: "",
      startDate: "",
      endDate: "",
      venue: "Campus",
      targetAudience: "All",
      status: "Published",
    });
    setShowEventModal(true);
  };

  const openEditEvent = (ev) => {
    setEditingItem(ev);
    setEventForm({
      title: ev.title || "",
      description: ev.description || "",
      category: ev.category || "Academic Event",
      institutionCode: ev.institutionCode || "",
      course: ev.course || "",
      department: ev.department || "",
      academicYear: ev.academicYear || "",
      semester: ev.semester || "",
      section: ev.section || "",
      startDate: toLocalDateTimeInput(ev.startDate),
      endDate: toLocalDateTimeInput(ev.endDate),
      venue: ev.venue || "",
      targetAudience: ev.targetAudience || "All",
      status: ev.status || "Published",
    });
    setShowEventModal(true);
  };

  const openCreateExam = () => {
    const defaultInst = institutions[0]?.institutionCode || "";
    const firstSubj =
      subjects.find(
        (s) =>
          String(s.institutionCode || "").toUpperCase() ===
          String(defaultInst).toUpperCase()
      ) || subjects[0];

    setEditingItem(null);
    setExamForm({
      examName: "Semester Examination",
      examType: "Semester Examination",
      subjectId: firstSubj?._id || "",
      institutionCode: defaultInst,
      course: firstSubj?.course || "B.Tech",
      department: firstSubj?.department || "",
      academicYear: firstSubj?.academicYear || "2026-2027",
      semester: firstSubj?.semester || "1",
      section: "A",
      examDate: "",
      startTime: "09:30",
      endTime: "12:30",
      examHall: "Exam Hall 101",
      maxMarks: 100,
      instructions: "Carry your student ID card. Electronic devices are prohibited.",
      status: "Published",
    });
    setShowExamModal(true);
  };

  const openEditExam = (ex) => {
    setEditingItem(ex);
    setExamForm({
      examName: ex.examName || "",
      examType: ex.examType || "Semester Examination",
      subjectId: ex.subject?._id || ex.subject || "",
      institutionCode: ex.institutionCode || "",
      course: ex.course || "",
      department: ex.department || "",
      academicYear: ex.academicYear || "",
      semester: ex.semester || "",
      section: ex.section || "",
      examDate: toLocalDateInput(ex.examDate),
      startTime: ex.startTime || "09:30",
      endTime: ex.endTime || "12:30",
      examHall: ex.examHall || "",
      maxMarks: ex.maxMarks || 100,
      instructions: ex.instructions || "",
      status: ex.status || "Published",
    });
    setShowExamModal(true);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    try {
      setError("");
      setSuccess("");
      if (editingItem) {
        await calendarExamService.updateAdminEvent(editingItem._id, eventForm);
        setSuccess("Academic event updated successfully!");
      } else {
        await calendarExamService.createAdminEvent(eventForm);
        setSuccess("Academic event created!");
      }
      setShowEventModal(false);
      setEditingItem(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save academic event.");
    }
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    try {
      setError("");
      setSuccess("");
      if (editingItem) {
        await calendarExamService.updateAdminExam(editingItem._id, examForm);
        setSuccess("Examination schedule updated!");
      } else {
        await calendarExamService.createAdminExam(examForm);
        setSuccess("Examination scheduled successfully!");
      }
      setShowExamModal(false);
      setEditingItem(null);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save examination.");
    }
  };

  const handleToggleEventStatus = async (ev, nextStatus) => {
    try {
      setError("");
      await calendarExamService.updateAdminEvent(ev._id, { status: nextStatus });
      setSuccess(`Event marked as ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update event status.");
    }
  };

  const requestDeleteEvent = (ev) => {
    setConfirmModal({
      open: true,
      title: "Delete Academic Event",
      message: `Are you sure you want to permanently delete "${ev.title}"?`,
      confirmLabel: "Delete Event",
      onConfirm: async () => {
        try {
          await calendarExamService.deleteAdminEvent(ev._id);
          setSuccess("Event deleted successfully.");
          await loadData();
        } catch (err) {
          setError(err.response?.data?.message || "Failed to delete event.");
        } finally {
          setConfirmModal((p) => ({ ...p, open: false }));
        }
      },
    });
  };

  const requestCancelExam = (ex) => {
    setConfirmModal({
      open: true,
      title: "Cancel Examination",
      message: `Cancel "${ex.subjectName} (${ex.subjectCode})"? Eligible students, teachers, and parents will be notified.`,
      confirmLabel: "Cancel Exam",
      onConfirm: async () => {
        try {
          await calendarExamService.cancelAdminExam(ex._id);
          setSuccess("Examination cancelled and stakeholders notified.");
          await loadData();
        } catch (err) {
          setError(err.response?.data?.message || "Failed to cancel examination.");
        } finally {
          setConfirmModal((p) => ({ ...p, open: false }));
        }
      },
    });
  };

  const matchesCohortFilters = useCallback(
    (item) => {
      if (
        instFilter !== "all" &&
        String(item.institutionCode || "").toUpperCase() !==
          instFilter.toUpperCase()
      ) {
        return false;
      }
      if (
        courseFilter.trim() &&
        !String(item.course || "")
          .toLowerCase()
          .includes(courseFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (
        yearFilter.trim() &&
        !String(item.academicYear || "")
          .toLowerCase()
          .includes(yearFilter.trim().toLowerCase())
      ) {
        return false;
      }
      if (
        semesterFilter.trim() &&
        String(item.semester || "").trim().toLowerCase() !==
          semesterFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (
        sectionFilter.trim() &&
        String(item.section || "").trim().toLowerCase() !==
          sectionFilter.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    },
    [instFilter, courseFilter, yearFilter, semesterFilter, sectionFilter]
  );

  const now = Date.now();

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (!matchesCohortFilters(ev)) return false;
      const endMs = new Date(ev.endDate || ev.startDate).getTime();
      if (timeScope === "upcoming" && endMs < now) return false;
      if (timeScope === "completed" && endMs >= now) return false;

      const text = `${ev.title || ""} ${ev.category || ""} ${ev.venue || ""}`.toLowerCase();
      return text.includes(search.toLowerCase());
    });
  }, [events, matchesCohortFilters, timeScope, now, search]);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      if (!matchesCohortFilters(ex)) return false;
      const examMs = new Date(ex.examDate).getTime();
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      if (timeScope === "upcoming" && examMs < todayStart.getTime()) return false;
      if (timeScope === "completed" && examMs >= todayStart.getTime()) return false;

      const text = `${ex.examName || ""} ${ex.subjectName || ""} ${
        ex.subjectCode || ""
      } ${ex.examHall || ""}`.toLowerCase();
      return text.includes(search.toLowerCase());
    });
  }, [exams, matchesCohortFilters, timeScope, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Academic Calendar & Exam Schedule
          </h2>
          <p className="text-xs text-slate-500">
            Publish institutional milestones, term holidays, and conflict-checked exam timetables.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={openCreateEvent}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Add Academic Event
          </button>
          <button
            type="button"
            onClick={openCreateExam}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 cursor-pointer"
          >
            <Clock className="h-4 w-4" /> Schedule Examination
          </button>
        </div>
      </div>

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> {success}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" /> {error}
        </div>
      )}

      {/* Cohort & Time Scope Filter Bar */}
      <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs md:grid-cols-4 lg:grid-cols-7">
        <div className="relative col-span-2 lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, subject, venue..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 outline-none focus:border-blue-600 focus:bg-white"
          />
        </div>

        <select
          value={instFilter}
          onChange={(e) => setInstFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 outline-none"
        >
          <option value="all">All Institutions</option>
          {institutions.map((i) => (
            <option key={i._id} value={i.institutionCode}>
              {i.institutionCode}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          placeholder="Course (e.g. B.Tech)"
          className="rounded-xl border border-slate-200 px-2.5 py-2 outline-none"
        />

        <input
          type="text"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          placeholder="Year (2026-2027)"
          className="rounded-xl border border-slate-200 px-2.5 py-2 outline-none"
        />

        <div className="flex gap-2">
          <input
            type="text"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            placeholder="Sem"
            className="w-1/2 rounded-xl border border-slate-200 px-2.5 py-2 outline-none"
          />
          <input
            type="text"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            placeholder="Sec"
            className="w-1/2 rounded-xl border border-slate-200 px-2.5 py-2 outline-none"
          />
        </div>

        <select
          value={timeScope}
          onChange={(e) => setTimeScope(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-700 outline-none"
        >
          <option value="all">All Dates</option>
          <option value="upcoming">Upcoming</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("calendar")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
            activeTab === "calendar"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <CalendarIcon className="h-4 w-4" /> Academic Events ({filteredEvents.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("exams")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
            activeTab === "exams"
              ? "border-rose-600 text-rose-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Clock className="h-4 w-4" /> Exam Schedules ({filteredExams.length})
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <RefreshCw className="h-8 w-8 animate-spin" />
        </div>
      ) : activeTab === "calendar" ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Event Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Institution / Cohort</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Venue & Target</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-slate-400">
                    No academic events match your filters.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev) => (
                  <tr key={ev._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {ev.title}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getCategoryBadgeStyle(
                          ev.category
                        )}`}
                      >
                        {ev.category}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{ev.institutionCode}</span>
                      {ev.course ? (
                        <span className="block text-[11px] text-slate-500">
                          {ev.course} {ev.semester ? `Sem ${ev.semester}` : ""}{" "}
                          {ev.section ? `Sec ${ev.section}` : ""}
                        </span>
                      ) : (
                        <span className="block text-[11px] text-slate-400">
                          Institution-wide
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {new Date(ev.startDate).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      <span>{ev.venue}</span>
                      <span className="block text-[11px] text-slate-400">
                        {ev.targetAudience}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          ev.status === "Published"
                            ? "bg-emerald-100 text-emerald-800"
                            : ev.status === "Cancelled"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditEvent(ev)}
                          title="Edit Event"
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {ev.status !== "Published" ? (
                          <button
                            type="button"
                            onClick={() => handleToggleEventStatus(ev, "Published")}
                            title="Publish Event"
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Send className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleEventStatus(ev, "Cancelled")}
                            title="Cancel Event"
                            className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 cursor-pointer"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => requestDeleteEvent(ev)}
                          title="Delete Event"
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Exam Name</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Cohort</th>
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Hall</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredExams.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-slate-400">
                    No examination schedules match your filters.
                  </td>
                </tr>
              ) : (
                filteredExams.map((ex) => (
                  <tr key={ex._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {ex.examName}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {ex.examType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {ex.subjectName} ({ex.subjectCode})
                    </td>
                    <td className="px-4 py-3">
                      {ex.institutionCode} · {ex.course} Sem {ex.semester} Sec{" "}
                      {ex.section}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      {new Date(ex.examDate).toLocaleDateString("en-IN")} (
                      {ex.startTime} – {ex.endTime})
                    </td>
                    <td className="px-4 py-3">{ex.examHall}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          ex.status === "Published"
                            ? "bg-emerald-100 text-emerald-800"
                            : ex.status === "Cancelled"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ex.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditExam(ex)}
                          title="Edit Examination"
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {ex.status !== "Cancelled" && (
                          <button
                            type="button"
                            onClick={() => requestCancelExam(ex)}
                            title="Cancel Examination"
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Event Create / Edit Modal */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-base font-bold text-slate-900">
              {editingItem ? "Edit Academic Event" : "Add Academic Event"}
            </h3>
            <form onSubmit={handleSaveEvent} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Event Title *</label>
                <input
                  required
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Category *</label>
                <select
                  value={eventForm.category}
                  onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 outline-none"
                >
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Institution Code *</label>
                <select
                  required
                  value={eventForm.institutionCode}
                  onChange={(e) =>
                    setEventForm({ ...eventForm, institutionCode: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 outline-none"
                >
                  <option value="">Select Institution</option>
                  {institutions.map((i) => (
                    <option key={i._id} value={i.institutionCode}>
                      {i.institutionName} ({i.institutionCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Start Date & Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={eventForm.startDate}
                  onChange={(e) => setEventForm({ ...eventForm, startDate: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 outline-none"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">End Date & Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={eventForm.endDate}
                  onChange={(e) => setEventForm({ ...eventForm, endDate: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 outline-none"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Course (Optional)</label>
                <input
                  value={eventForm.course}
                  onChange={(e) => setEventForm({ ...eventForm, course: e.target.value })}
                  placeholder="Leave blank for all"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Academic Year (Optional)</label>
                <input
                  value={eventForm.academicYear}
                  onChange={(e) =>
                    setEventForm({ ...eventForm, academicYear: e.target.value })
                  }
                  placeholder="e.g. 2026-2027"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Semester (Optional)</label>
                <input
                  value={eventForm.semester}
                  onChange={(e) => setEventForm({ ...eventForm, semester: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Section (Optional)</label>
                <input
                  value={eventForm.section}
                  onChange={(e) => setEventForm({ ...eventForm, section: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Venue</label>
                <input
                  value={eventForm.venue}
                  onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Target Audience</label>
                <select
                  value={eventForm.targetAudience}
                  onChange={(e) =>
                    setEventForm({ ...eventForm, targetAudience: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                >
                  <option value="All">All Campus</option>
                  <option value="Students">Students Only</option>
                  <option value="Teachers">Faculty Only</option>
                  <option value="Parents">Parents Only</option>
                  <option value="Class">Specific Class</option>
                </select>
              </div>

              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={eventForm.description}
                  onChange={(e) =>
                    setEventForm({ ...eventForm, description: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div className="col-span-2 mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEventModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {editingItem ? "Update Event" : "Save Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Exam Create / Edit Modal */}
      {showExamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-base font-bold text-slate-900">
              {editingItem ? "Edit Examination Schedule" : "Schedule Examination"}
            </h3>
            <form onSubmit={handleSaveExam} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Exam Name *</label>
                <input
                  required
                  value={examForm.examName}
                  onChange={(e) => setExamForm({ ...examForm, examName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Exam Type *</label>
                <select
                  value={examForm.examType}
                  onChange={(e) => setExamForm({ ...examForm, examType: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                >
                  {EXAM_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Institution *</label>
                <select
                  required
                  value={examForm.institutionCode}
                  onChange={(e) =>
                    setExamForm({
                      ...examForm,
                      institutionCode: e.target.value,
                      subjectId: "",
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                >
                  <option value="">Select Institution</option>
                  {institutions.map((i) => (
                    <option key={i._id} value={i.institutionCode}>
                      {i.institutionName} ({i.institutionCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Subject *</label>
                <select
                  required
                  value={examForm.subjectId}
                  onChange={(e) => {
                    const subj = subjectsForExamInstitution.find(
                      (s) => s._id === e.target.value
                    );
                    setExamForm({
                      ...examForm,
                      subjectId: e.target.value,
                      ...(subj
                        ? {
                            course: subj.course || examForm.course,
                            department: subj.department || examForm.department,
                            academicYear: subj.academicYear || examForm.academicYear,
                            semester: subj.semester || examForm.semester,
                          }
                        : {}),
                    });
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                >
                  <option value="">Select Subject</option>
                  {subjectsForExamInstitution.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.code}) · {s.course} Sem {s.semester}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Course & Section *</label>
                <div className="mt-1 flex gap-2">
                  <input
                    required
                    value={examForm.course}
                    onChange={(e) => setExamForm({ ...examForm, course: e.target.value })}
                    placeholder="B.Tech"
                    className="w-2/3 rounded-xl border border-slate-200 p-2.5"
                  />
                  <input
                    required
                    value={examForm.section}
                    onChange={(e) => setExamForm({ ...examForm, section: e.target.value })}
                    placeholder="A"
                    className="w-1/3 rounded-xl border border-slate-200 p-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Year & Sem *</label>
                <div className="mt-1 flex gap-2">
                  <input
                    required
                    value={examForm.academicYear}
                    onChange={(e) =>
                      setExamForm({ ...examForm, academicYear: e.target.value })
                    }
                    placeholder="2026-2027"
                    className="w-2/3 rounded-xl border border-slate-200 p-2.5"
                  />
                  <input
                    required
                    value={examForm.semester}
                    onChange={(e) => setExamForm({ ...examForm, semester: e.target.value })}
                    placeholder="1"
                    className="w-1/3 rounded-xl border border-slate-200 p-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Exam Date *</label>
                <input
                  type="date"
                  required
                  value={examForm.examDate}
                  onChange={(e) => setExamForm({ ...examForm, examDate: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Start *</label>
                  <input
                    type="time"
                    required
                    value={examForm.startTime}
                    onChange={(e) =>
                      setExamForm({ ...examForm, startTime: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">End *</label>
                  <input
                    type="time"
                    required
                    value={examForm.endTime}
                    onChange={(e) =>
                      setExamForm({ ...examForm, endTime: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Exam Hall *</label>
                <input
                  required
                  value={examForm.examHall}
                  onChange={(e) => setExamForm({ ...examForm, examHall: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Max Marks</label>
                <input
                  type="number"
                  min="1"
                  value={examForm.maxMarks}
                  onChange={(e) => setExamForm({ ...examForm, maxMarks: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Instructions</label>
                <textarea
                  rows={2}
                  value={examForm.instructions}
                  onChange={(e) =>
                    setExamForm({ ...examForm, instructions: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5"
                />
              </div>

              <div className="col-span-2 mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowExamModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-5 py-2 font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  {editingItem ? "Update Schedule" : "Schedule Examination"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmModal.title}</h3>
            <p className="text-sm text-slate-600">{confirmModal.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmModal((p) => ({ ...p, open: false }))}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}