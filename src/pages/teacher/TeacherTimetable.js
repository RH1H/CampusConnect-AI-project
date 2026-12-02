import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { BookOpen, CalendarDays, Clock, RefreshCw } from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import teacherService, { extractArray } from "../../services/teacherService";
import { DEMO_TEACHER_TIMETABLE } from "../../data/demo/teacherDemoData";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function TeacherTimetable() {
  const { demoMode } = useOutletContext();

  const [assignedClasses, setAssignedClasses] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [selectedDay, setSelectedDay] = useState("All");

  const loadClasses = useCallback(async () => {
    const res = await teacherService.getMyAssignedClasses();
    if (!res?.success) {
      throw new Error(res?.message || "Failed to load timetable.");
    }
    return extractArray(res, "assignments");
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const list = await loadClasses();
        if (!cancelled) {
          setAssignedClasses(list);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Failed to load timetable."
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
  }, [demoMode, loadClasses]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const list = await loadClasses();
      setAssignedClasses(list);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to refresh timetable."
      );
    } finally {
      setLoading(false);
    }
  };

  const sessions = useMemo(() => {
    if (demoMode) return DEMO_TEACHER_TIMETABLE;

    return assignedClasses.map((item, idx) => ({
      id: item._id || idx,
      day: WEEKDAYS[idx % 5],
      time: `${9 + (idx % 4)}:00 AM - ${10 + (idx % 4)}:00 AM`,
      subject: item.subject,
      course: item.course,
      section: item.section,
      room: `Room ${101 + idx}`,
    }));
  }, [assignedClasses, demoMode]);

  const groupedByDay = useMemo(() => {
    const map = {};
    WEEKDAYS.forEach((d) => {
      map[d] = [];
    });
    sessions.forEach((s) => {
      if (map[s.day]) map[s.day].push(s);
    });
    return map;
  }, [sessions]);

  const workingDaysCount = WEEKDAYS.filter(
    (d) => groupedByDay[d].length > 0
  ).length;

  const uniqueSubjectsCount = new Set(sessions.map((s) => s.subject)).size;
  const freeDaysCount = WEEKDAYS.length - workingDaysCount;

  const visibleDays =
    selectedDay === "All" ? WEEKDAYS : [selectedDay];

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Timetable"
        description="Building your weekly teaching schedule..."
      />
    );
  }

  if (error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Timetable"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Clock}
          label="Weekly Sessions"
          value={sessions.length}
          subtext="Scheduled periods"
          accent="blue"
        />
        <StatCard
          icon={CalendarDays}
          label="Teaching Days"
          value={workingDaysCount}
          subtext="Days with active classes"
          accent="emerald"
        />
        <StatCard
          icon={BookOpen}
          label="Subjects"
          value={uniqueSubjectsCount}
          subtext="Unique subjects taught"
          accent="indigo"
        />
        <StatCard
          icon={Clock}
          label="Unscheduled Days"
          value={freeDaysCount}
          subtext="Out of 6 weekdays"
          accent="amber"
        />
      </div>

      <SectionCard
        title="My Weekly Timetable"
        subtitle={
          demoMode
            ? "Sample faculty teaching schedule"
            : "Schedule derived from your assigned classes"
        }
        action={
          !demoMode ? (
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          ) : null
        }
      >
        <div className="mb-5 flex flex-wrap gap-2">
          {["All", ...WEEKDAYS].map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                selectedDay === day
                  ? "bg-[#2160F5] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {day}
            </button>
          ))}
        </div>

        {sessions.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleDays.map((day) => (
              <div
                key={day}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <h3 className="border-b-2 border-[#2160F5] pb-2 text-sm font-bold text-slate-900">
                  {day}
                </h3>
                {groupedByDay[day].length > 0 ? (
                  <div className="mt-3 space-y-2.5">
                    {groupedByDay[day].map((session) => (
                      <div
                        key={session.id}
                        className="rounded-xl border border-slate-200/80 border-l-4 border-l-[#2160F5] bg-white p-3"
                      >
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#2160F5]">
                          <Clock className="h-3.5 w-3.5" />
                          {session.time}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {session.subject}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {session.course} · Sec {session.section} ·{" "}
                          {session.room}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No classes scheduled
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="No Classes Scheduled"
            description="Assigned classes will populate your timetable automatically."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default TeacherTimetable;