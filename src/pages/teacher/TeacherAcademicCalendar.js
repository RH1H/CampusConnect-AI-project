import { useState, useEffect, useCallback, useMemo } from "react";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  Search,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import calendarExamService from "../../services/calendarExamService";
import teacherService, { extractArray } from "../../services/teacherService";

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

const getEventColorClasses = (category = "") => {
  if (category.includes("Examination")) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  if (category === "Holiday") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (category === "Assignment Deadline") {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (category === "Workshop" || category === "Seminar") {
    return "bg-purple-50 text-purple-700 border-purple-200";
  }
  return "bg-blue-50 text-[#2160F5] border-blue-200";
};

export default function TeacherAcademicCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState("calendar"); // "calendar" | "list"
  const [events, setEvents] = useState([]);
  const [exams, setExams] = useState([]);
  const [assignedClasses, setAssignedClasses] = useState([]);

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedExam, setSelectedExam] = useState(null);

  const month = currentDate.getMonth() + 1;
  const year = currentDate.getFullYear();

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [eventsRes, examsRes, classesRes] = await Promise.all([
        calendarExamService.getTeacherCalendar({ month, year }),
        calendarExamService.getTeacherExams(),
        teacherService.getMyAssignedClasses(),
      ]);

      setEvents(eventsRes?.events || []);
      setExams(examsRes?.exams || []);
      if (classesRes?.success) {
        setAssignedClasses(extractArray(classesRes, "assignments"));
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to load academic calendar and examination schedules."
      );
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Class & Subject dropdown options from real TeacherAssignment records
  const classOptions = useMemo(() => {
    const map = new Map();
    for (const c of assignedClasses) {
      const key = `${c.course}::${c.semester}::${c.section}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: `${c.course} · Sem ${c.semester} · Sec ${c.section}`,
        });
      }
    }
    return Array.from(map.values());
  }, [assignedClasses]);

  const subjectOptions = useMemo(() => {
    return Array.from(
      new Set(assignedClasses.map((c) => c.subject).filter(Boolean))
    );
  }, [assignedClasses]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const matchesCat =
        categoryFilter === "all" || ev.category === categoryFilter;
      const matchesSearch = `${ev.title || ""} ${ev.description || ""} ${
        ev.venue || ""
      }`
        .toLowerCase()
        .includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [events, categoryFilter, search]);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      const examClassKey = `${ex.course}::${ex.semester}::${ex.section}`;
      const matchesClass =
        classFilter === "all" || examClassKey === classFilter;
      const matchesSubject =
        subjectFilter === "all" ||
        String(ex.subjectName || "").toLowerCase() ===
          subjectFilter.toLowerCase();
      const matchesCat =
        categoryFilter === "all" ||
        categoryFilter === "Internal Examination" ||
        categoryFilter === "Semester Examination";
      const matchesSearch = `${ex.examName || ""} ${ex.subjectName || ""} ${
        ex.subjectCode || ""
      } ${ex.examHall || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());

      return matchesClass && matchesSubject && matchesCat && matchesSearch;
    });
  }, [exams, classFilter, subjectFilter, categoryFilter, search]);

  const nextExam = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const upcoming = filteredExams
      .filter((e) => new Date(e.examDate) >= todayStart)
      .sort((a, b) => new Date(a.examDate) - new Date(b.examDate));
    return upcoming[0] || null;
  }, [filteredExams]);

  const daysRemaining = useMemo(() => {
    if (!nextExam) return null;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const target = new Date(nextExam.examDate);
    target.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((target - now) / (1000 * 60 * 60 * 24)));
  }, [nextExam]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayIndex = new Date(year, month - 1, 1).getDay();

  if (loading) {
    return (
      <LoadingState
        title="Loading Academic Calendar"
        description="Fetching holidays, institutional events, and exam schedules for your assigned classes..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load Calendar"
        message={error}
        onRetry={loadData}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Upcoming Exam Countdown Banner */}
      {nextExam ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-700 p-6 text-white shadow-sm">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              Next Assigned Class Exam
            </span>
            <h3 className="text-lg font-extrabold">
              {nextExam.subjectName} ({nextExam.subjectCode})
            </h3>
            <p className="text-xs text-white/85">
              {nextExam.examName} · {nextExam.course} Sem {nextExam.semester} Sec{" "}
              {nextExam.section} · {nextExam.examHall} ({nextExam.startTime} –{" "}
              {nextExam.endTime})
            </p>
          </div>
          <div className="flex items-baseline gap-2 rounded-xl bg-white/15 px-5 py-3">
            <span className="text-3xl font-black">{daysRemaining}</span>
            <span className="text-xs font-semibold uppercase tracking-wider">
              {daysRemaining === 1 ? "Day Left" : "Days Left"}
            </span>
          </div>
        </div>
      ) : null}

      <SectionCard
        title="Academic Calendar & Examination Schedule"
        subtitle="View institutional holidays, academic events, and examinations for your assigned classes"
        action={
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      >
        {/* Controls & Filters */}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "calendar"
                  ? "bg-[#2160F5] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              Calendar View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "list"
                  ? "bg-[#2160F5] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              List View
            </button>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Assigned Classes</option>
              {classOptions.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Subjects</option>
              {subjectOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Categories</option>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events or exams..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
            />
          </div>
        </div>

        {/* Month Navigation Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">
              {currentDate.toLocaleString("default", { month: "long" })} {year}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(year, month - 2, 1))}
                className="rounded-lg p-1 text-slate-600 hover:bg-white cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date())}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#2160F5] border border-slate-200 hover:bg-blue-50 cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(year, month, 1))}
                className="rounded-lg p-1 text-slate-600 hover:bg-white cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Exams</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Holidays</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Academic</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Deadlines</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-purple-500" /> Workshops</span>
          </div>
        </div>

        {viewMode === "calendar" ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-500">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-2.5">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 text-xs">
              {Array.from({ length: firstDayIndex }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[96px] bg-slate-50/60" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const cellDate = new Date(year, month - 1, day);
                const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(
                  day
                ).padStart(2, "0")}`;

                const dayExams = filteredExams.filter(
                  (e) =>
                    new Date(e.examDate).toISOString().split("T")[0] === dateKey
                );
                const dayEvents = filteredEvents.filter((ev) => {
                  const s = new Date(ev.startDate).toISOString().split("T")[0];
                  const end = new Date(ev.endDate).toISOString().split("T")[0];
                  return dateKey >= s && dateKey <= end;
                });

                const todayKey = new Date().toISOString().split("T")[0];
                const isToday = todayKey === dateKey;

                return (
                  <div
                    key={dateKey}
                    className={`min-h-[96px] p-2 ${
                      isToday ? "bg-blue-50/40" : "bg-white"
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 rounded-full text-center text-xs font-bold leading-6 ${
                        isToday ? "bg-[#2160F5] text-white" : "text-slate-700"
                      }`}
                    >
                      {day}
                    </span>
                    <div className="mt-1 space-y-1">
                      {dayExams.map((ex) => (
                        <button
                          key={ex._id}
                          type="button"
                          onClick={() => setSelectedExam(ex)}
                          className="block w-full truncate rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-left text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          title={`${ex.subjectName} (${ex.startTime} - ${ex.endTime})`}
                        >
                          {ex.subjectCode} · {ex.startTime}
                        </button>
                      ))}
                      {dayEvents.map((ev) => (
                        <div
                          key={ev._id}
                          className={`truncate rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getEventColorClasses(
                            ev.category
                          )}`}
                          title={`${ev.category}: ${ev.title}`}
                        >
                          {ev.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : filteredEvents.length === 0 && filteredExams.length === 0 ? (
          <EmptyState
            icon={CalendarIcon}
            title="No Events or Examinations Found"
            description="No scheduled events or exams match your current filters."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Examinations List */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-rose-600" />
                Assigned Class Examinations ({filteredExams.length})
              </h4>
              {filteredExams.length === 0 ? (
                <p className="text-xs text-slate-500">No examinations match filters.</p>
              ) : (
                filteredExams.map((ex) => (
                  <div
                    key={ex._id}
                    className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-rose-700">
                          {ex.subjectName} ({ex.subjectCode})
                        </span>
                        <p className="text-slate-600">
                          {ex.examName} · {ex.course} Sem {ex.semester} Sec{" "}
                          {ex.section}
                        </p>
                      </div>
                      <StatusBadge label={ex.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-slate-600">
                      <span>
                        Date:{" "}
                        <strong>
                          {new Date(ex.examDate).toLocaleDateString("en-IN")}
                        </strong>
                      </span>
                      <span>
                        Time: <strong>{ex.startTime} – {ex.endTime}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {ex.examHall}
                      </span>
                    </div>
                    {ex.instructions ? (
                      <p className="rounded-lg bg-white/80 p-2 text-[11px] text-slate-600 border border-rose-100">
                        <strong>Instructions:</strong> {ex.instructions}
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {/* Academic Events List */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#2160F5]" />
                Academic Events & Holidays ({filteredEvents.length})
              </h4>
              {filteredEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No events match filters.</p>
              ) : (
                filteredEvents.map((ev) => (
                  <div
                    key={ev._id}
                    className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getEventColorClasses(
                          ev.category
                        )}`}
                      >
                        {ev.category}
                      </span>
                      <span className="font-semibold text-slate-700">
                        {new Date(ev.startDate).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <h5 className="text-sm font-bold text-slate-900">
                      {ev.title}
                    </h5>
                    {ev.description ? (
                      <p className="text-slate-600">{ev.description}</p>
                    ) : null}
                    <p className="text-[11px] text-slate-500">
                      Venue: {ev.venue || "Campus"}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </SectionCard>

      {/* Exam Details Modal */}
      {selectedExam ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedExam(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {selectedExam.subjectName} ({selectedExam.subjectCode})
              </h3>
              <StatusBadge label={selectedExam.status} />
            </div>
            <p className="text-slate-600">{selectedExam.examName} ({selectedExam.examType})</p>
            <div className="rounded-xl bg-slate-50 p-3 space-y-1.5 text-slate-700">
              <p><strong>Class:</strong> {selectedExam.course} · Sem {selectedExam.semester} · Sec {selectedExam.section}</p>
              <p><strong>Date:</strong> {new Date(selectedExam.examDate).toLocaleDateString("en-IN")}</p>
              <p><strong>Timing:</strong> {selectedExam.startTime} – {selectedExam.endTime}</p>
              <p><strong>Exam Hall:</strong> {selectedExam.examHall}</p>
              <p><strong>Max Marks:</strong> {selectedExam.maxMarks}</p>
            </div>
            {selectedExam.instructions ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5" /> Examination Instructions
                </p>
                <p className="mt-1">{selectedExam.instructions}</p>
              </div>
            ) : null}
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedExam(null)}
                className="rounded-xl bg-[#2160F5] px-4 py-2 font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}