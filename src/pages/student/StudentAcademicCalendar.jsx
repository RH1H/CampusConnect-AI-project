import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Printer,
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

const toLocalDateKey = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
};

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

export default function StudentAcademicCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("calendar");
  const [error, setError] = useState("");

  const month = currentDate.getMonth() + 1;
  const year = currentDate.getFullYear();

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [eventsRes, examsRes] = await Promise.all([
        calendarExamService.getStudentCalendar({ month, year }),
        calendarExamService.getStudentExams(),
      ]);
      setEvents(eventsRes?.events || []);
      setExams(examsRes?.exams || []);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load academic schedule."
      );
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
      const matchesCat =
        categoryFilter === "all" ||
        categoryFilter === "Internal Examination" ||
        categoryFilter === "Semester Examination";
      const matchesSearch = `${ex.examName || ""} ${ex.subjectName || ""} ${
        ex.subjectCode || ""
      } ${ex.examHall || ""}`
        .toLowerCase()
        .includes(search.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [exams, categoryFilter, search]);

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
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(nextExam.examDate);
    target.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((target - today) / (1000 * 60 * 60 * 24)));
  }, [nextExam]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayIndex = new Date(year, month - 1, 1).getDay();
  const todayKey = toLocalDateKey(new Date());

  if (loading) {
    return (
      <LoadingState
        title="Loading Academic Calendar"
        description="Fetching your examination schedule, holidays, and events..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load Academic Schedule"
        message={error}
        onRetry={loadData}
      />
    );
  }

  return (
    <div className="space-y-6">
      {nextExam && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-700 p-6 text-white shadow-sm">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              Next Upcoming Examination
            </span>
            <h3 className="text-lg font-extrabold">
              {nextExam.subjectName} ({nextExam.subjectCode})
            </h3>
            <p className="text-xs text-white/85">
              {nextExam.examName} · {nextExam.examHall} · {nextExam.startTime} –{" "}
              {nextExam.endTime}
            </p>
          </div>
          <div className="flex items-baseline gap-2 rounded-xl bg-white/15 px-5 py-3">
            <span className="text-3xl font-black">{daysRemaining}</span>
            <span className="text-xs font-semibold uppercase tracking-wider">
              {daysRemaining === 1 ? "Day Left" : "Days Left"}
            </span>
          </div>
        </div>
      )}

      <SectionCard
        title="Academic Calendar & Examination Timetable"
        subtitle="Verified schedule for your enrolled subjects, holidays, and institutional milestones"
        action={
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print Timetable
            </button>
          </div>
        }
      >
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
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
              placeholder="Search exams or events..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
            />
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-2.5 print:hidden">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">
              {currentDate.toLocaleString("default", { month: "long" })} {year}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(year, month - 2, 1))}
                className="rounded-lg p-1 text-slate-600 hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date())}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2160F5] hover:bg-blue-50 cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(year, month, 1))}
                className="rounded-lg p-1 text-slate-600 hover:bg-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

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
                <div key={`empty-${i}`} className="min-h-[96px] bg-slate-50/50" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const dateKey = `${year}-${String(month).padStart(
                  2,
                  "0"
                )}-${String(day).padStart(2, "0")}`;

                const dayExams = filteredExams.filter(
                  (e) => toLocalDateKey(e.examDate) === dateKey
                );
                const dayEvents = filteredEvents.filter((ev) => {
                  const s = toLocalDateKey(ev.startDate);
                  const end = toLocalDateKey(ev.endDate);
                  return dateKey >= s && dateKey <= end;
                });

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
                        <div
                          key={ex._id}
                          className="truncate rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"
                          title={`${ex.subjectName} (${ex.startTime} - ${ex.endTime}) at ${ex.examHall}`}
                        >
                          {ex.subjectCode} · {ex.startTime}
                        </div>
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
        ) : filteredExams.length === 0 && filteredEvents.length === 0 ? (
          <EmptyState
            icon={CalendarIcon}
            title="No Events or Examinations Found"
            description="No scheduled examinations or events match your current filters."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-rose-600" />
                Subject-wise Examination Timetable ({filteredExams.length})
              </h4>
              {filteredExams.length === 0 ? (
                <p className="text-xs text-slate-500">No examinations scheduled.</p>
              ) : (
                filteredExams.map((ex) => (
                  <div
                    key={ex._id}
                    className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h5 className="font-bold text-slate-900">
                          {ex.subjectName} ({ex.subjectCode})
                        </h5>
                        <p className="text-slate-600">{ex.examName}</p>
                      </div>
                      <StatusBadge label={ex.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-slate-700">
                      <span>
                        Date:{" "}
                        <strong>
                          {new Date(ex.examDate).toLocaleDateString("en-IN")}
                        </strong>
                      </span>
                      <span>
                        Timing: <strong>{ex.startTime} – {ex.endTime}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {ex.examHall}
                      </span>
                    </div>
                    {ex.instructions ? (
                      <p className="rounded-lg border border-rose-100 bg-white/80 p-2 text-[11px] text-slate-600">
                        <strong>Instructions:</strong> {ex.instructions}
                      </p>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#2160F5]" />
                Holidays & Academic Events ({filteredEvents.length})
              </h4>
              {filteredEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No holidays or events listed.</p>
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
                    <h5 className="text-sm font-bold text-slate-900">{ev.title}</h5>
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
    </div>
  );
}