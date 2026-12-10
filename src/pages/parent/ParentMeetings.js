import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { CalendarDays, Clock, MapPin, User } from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState, LoadingState } from "../../components/ui/StateViews";
import parentService, { extractArray } from "../../services/parentService";
import { DEMO_PARENT_MEETINGS } from "../../data/demo/parentDemoData";

function ParentMeetings() {
  const { demoMode } = useOutletContext();

  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const res = await parentService.getMeetings();
        if (!cancelled) {
          setMeetings(extractArray(res, "meetings"));
        }
      } catch {
        if (!cancelled) setMeetings([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [demoMode]);

  const activeMeetings = demoMode ? DEMO_PARENT_MEETINGS : meetings;

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Meetings"
        description="Checking scheduled parent-teacher meetings..."
      />
    );
  }

  return (
    <SectionCard
      title="Parent-Teacher Meetings"
      subtitle="Upcoming and past collaborative review sessions"
    >
      {activeMeetings.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeMeetings.map((m, idx) => (
            <div
              key={m._id || idx}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{m.title}</h3>
                <StatusBadge
                  label={m.status || "Scheduled"}
                  variant={m.status === "Completed" ? "success" : "primary"}
                />
              </div>
              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 text-[#2160F5]" />
                  {m.teacherName || "Teacher"} · {m.subject || "Academic Review"}
                </p>
                <p className="flex items-center gap-2">
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                  {m.date ? new Date(m.date).toLocaleDateString("en-IN") : "TBD"}
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {m.time || "Time TBD"}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {m.mode || "Campus / Online"}
                </p>
              </div>
              {m.notes ? (
                <p className="mt-3 border-t border-slate-200/70 pt-3 text-xs text-slate-500">
                  {m.notes}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="No Meetings Scheduled"
          description="Parent-teacher meetings scheduled by faculty will appear here. Toggle Demo Preview in the top bar to see a sample meeting schedule."
        />
      )}
    </SectionCard>
  );
}

export default ParentMeetings;