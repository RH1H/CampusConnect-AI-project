import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { CalendarDays, Clock, MapPin, User } from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/StateViews";

const DAYS = ["All", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function StudentTimetable() {
  const { timetable } = useOutletContext();
  const [selectedDay, setSelectedDay] = useState("All");

  const filteredSessions = useMemo(() => {
    if (selectedDay === "All") return timetable;
    return timetable.filter(
      (item) => item.day?.toLowerCase() === selectedDay.toLowerCase()
    );
  }, [selectedDay, timetable]);

  return (
    <SectionCard
      title="Weekly Class Timetable"
      subtitle="View your scheduled lectures, tutorials, and lab sessions"
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {DAYS.map((day) => (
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

      {filteredSessions.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredSessions.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 transition hover:border-blue-200 hover:bg-white"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#2160F5]">
                  {item.day}
                </span>
                <StatusBadge
                  label={item.type || "Lecture"}
                  variant={item.type === "Lab" ? "primary" : "neutral"}
                />
              </div>

              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                {item.code ? `${item.code} · ` : ""}
                {item.subject}
              </h3>

              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-[#2160F5]" />
                  {item.time}
                </p>
                <p className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  {item.teacher}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {item.room}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="No Timetable Available"
          description="Your institution does not have a live student timetable endpoint published yet. Enable Demo Preview in the top bar to inspect a sample Semester 3 schedule."
        />
      )}
    </SectionCard>
  );
}

export default StudentTimetable;