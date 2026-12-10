
import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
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

export default function ParentAcademicCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState("list");
  const [events, setEvents] = useState([]);
  const [exams, setExams] = useState([]);
  const [studentInfo, setStudentInfo] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const month = currentDate.getMonth() + 1;
  const year = currentDate.getFullYear();

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [eventsRes, examsRes] = await Promise.all([
        calendarExamService.getParentCalendar({ month, year }),
        calendarExamService.getParentExams(),
      ]);
      setEvents(eventsRes?.events || []);
      setExams(examsRes?.exams || []);
      if (eventsRes?.student) setStudentInfo(eventsRes.student);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to load child's academic calendar."
      );
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredExams = useMemo(
    () =>
      exams.filter((ex) =>
        `${ex.examName || ""} ${ex.subjectName || ""} ${ex.subjectCode || ""}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [exams, search]
  );

  const filteredEvents = useMemo(
    () =>
      events.filter((ev) =>
        `${ev.title || ""} ${ev.category || ""} ${ev.venue || ""}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [events, search]
  );

  const nextExam = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return (
      filteredExams
        .filter((e) => new Date(e.examDate) >= todayStart)
        .sort((a, b) => new Date(a.examDate) - new Date(b.examDate))[0] || null
    );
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
        description="Fetching your child's upcoming examinations and institutional holidays..."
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
      {nextExam && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-700 p-6 text-white shadow-sm">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              Child's Next Examination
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
        title="Child's Academic Calendar & Examinations"
        subtitle={
          studentInfo
            ? `Verified schedule for ${studentInfo.firstName} ${studentInfo.lastName} (${studentInfo.course} · Sec ${studentInfo.section})`
            : "Stay informed on term holidays and upcoming examination dates"
        }
        action={
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        }
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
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
          </div>

          <div className="relative w-full sm:w-64">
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
                <div key={`empty-${i}`} className="min-h-[90px] bg-slate-50/50" />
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
                    className={`min-h-[90px] p-2 ${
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
                          title={`${ex.subjectName} (${ex.startTime} - ${ex.endTime})`}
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
                          title={ev.title}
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
            description="No scheduled examinations or holidays are listed right now."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-rose-600" />
                Upcoming Examinations ({filteredExams.length})
              </h4>
              {filteredExams.length === 0 ? (
                <p className="text-xs text-slate-500">No examinations currently scheduled.</p>
              ) : (
                filteredExams.map((ex) => (
                  <div
                    key={ex._id}
                    className="rounded-xl border border-rose-100 bg-rose-50/40 p-4 text-xs space-y-1.5"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h5 className="font-bold text-slate-900">
                          {ex.subjectName} ({ex.subjectCode})
                        </h5>
                        <p className="text-slate-500">
                          {ex.examName} · Hall: {ex.examHall}
                        </p>
                      </div>
                      <StatusBadge label={ex.status} />
                    </div>
                    <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-700">
                      <span>{new Date(ex.examDate).toLocaleDateString("en-IN")}</span>
                      <span>{ex.startTime} – {ex.endTime}</span>
                      <span className="inline-flex items-center gap-1 font-normal text-slate-500">
                        <MapPin className="h-3 w-3" /> {ex.examHall}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#2160F5]" />
                Holidays & Institutional Events ({filteredEvents.length})
              </h4>
              {filteredEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No events or holidays listed.</p>
              ) : (
                filteredEvents.map((ev) => (
                  <div
                    key={ev._id}
                    className="flex justify-between items-center rounded-xl border border-slate-200/80 bg-white p-3.5 text-xs"
                  >
                    <div>
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getEventColorClasses(
                          ev.category
                        )}`}
                      >
                        {ev.category}
                      </span>
                      <h5 className="font-bold text-slate-900 mt-1">{ev.title}</h5>
                    </div>
                    <span className="font-semibold text-slate-700">
                      {new Date(ev.startDate).toLocaleDateString("en-IN")}
                    </span>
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