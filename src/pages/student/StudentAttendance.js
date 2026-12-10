import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  RefreshCw,
  Search,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService, { extractArray } from "../../services/studentService";
import { DEMO_STUDENT_ATTENDANCE_RECORDS } from "../../data/demo/studentDemoData";

function StudentAttendance() {
  const { demoMode } = useOutletContext();

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [search, setSearch] = useState("");

  const fetchAttendance = useCallback(async () => {
    if (demoMode) {
      setRecords(DEMO_STUDENT_ATTENDANCE_RECORDS);
      setSummary(null);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await studentService.getAttendance();
      if (data?.success) {
        setRecords(extractArray(data, "records"));
        setSummary(data.summary || null);
      } else {
        setError(data?.message || "Unable to load attendance records.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load attendance. Please try again."
      );
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  const metrics = useMemo(() => {
    if (summary && summary.totalRecords > 0) {
      return {
        total: summary.totalRecords,
        present: summary.present,
        absent: summary.absent,
        rate: Number(summary.attendanceRate || 0),
      };
    }

    const total = records.length;
    const present = records.filter(
      (r) => String(r.status || "").toLowerCase() === "present"
    ).length;
    const absent = records.filter(
      (r) => String(r.status || "").toLowerCase() === "absent"
    ).length;
    const rate = total > 0 ? (present / total) * 100 : 0;

    return { total, present, absent, rate };
  }, [records, summary]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map();
    for (const r of records) {
      const subject = r.subject || "General";
      if (!map.has(subject)) {
        map.set(subject, { subject, total: 0, present: 0, absent: 0 });
      }
      const entry = map.get(subject);
      entry.total += 1;
      if (String(r.status || "").toLowerCase() === "present") {
        entry.present += 1;
      } else if (String(r.status || "").toLowerCase() === "absent") {
        entry.absent += 1;
      }
    }
    return Array.from(map.values()).map((item) => ({
      ...item,
      rate: item.total > 0 ? (item.present / item.total) * 100 : 0,
    }));
  }, [records]);

  const subjectsList = useMemo(
    () => subjectBreakdown.map((item) => item.subject),
    [subjectBreakdown]
  );

  const filteredRecords = useMemo(
    () =>
      records.filter((item) => {
        const matchesStatus =
          statusFilter === "all" ||
          String(item.status || "").toLowerCase() === statusFilter;
        const matchesSubject =
          subjectFilter === "all" || item.subject === subjectFilter;
        const matchesSearch = `${item.subject || ""} ${item.remarks || ""} ${
          item.date || ""
        }`
          .toLowerCase()
          .includes(search.toLowerCase());
        return matchesStatus && matchesSubject && matchesSearch;
      }),
    [records, search, statusFilter, subjectFilter]
  );

  if (loading) {
    return (
      <LoadingState
        title="Loading Attendance"
        description="Fetching your session-by-session attendance records..."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to Load Attendance"
        message={error}
        onRetry={fetchAttendance}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={CheckCircle2}
          label="Present Sessions"
          value={metrics.present}
          subtext={`Out of ${metrics.total} recorded classes`}
          accent="emerald"
        />
        <StatCard
          icon={AlertCircle}
          label="Absent Sessions"
          value={metrics.absent}
          subtext="Classes missed"
          accent="rose"
        />
        <StatCard
          icon={CalendarCheck}
          label="Attendance Rate"
          value={`${metrics.rate.toFixed(1)}%`}
          subtext={metrics.rate >= 75 ? "Meets 75% requirement" : "Below 75% threshold"}
          accent={metrics.rate >= 75 ? "blue" : "amber"}
        />
      </div>

      {/* Subject-wise Breakdown */}
      {subjectBreakdown.length > 0 ? (
        <SectionCard
          title="Subject-wise Attendance"
          subtitle="Attendance percentage calculated from your recorded sessions"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {subjectBreakdown.map((item) => (
              <div
                key={item.subject}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {item.subject}
                  </p>
                  <span className="text-sm font-bold text-[#2160F5]">
                    {item.rate.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      item.rate >= 75 ? "bg-[#2160F5]" : "bg-amber-500"
                    }`}
                    style={{ width: `${Math.min(100, item.rate)}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {item.present} present · {item.absent} absent · {item.total} total
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      {/* Attendance Log */}
      <SectionCard
        title="Attendance History"
        subtitle={`${filteredRecords.length} of ${records.length} records shown`}
        action={
          <button
            type="button"
            onClick={fetchAttendance}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      >
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {["all", "present", "absent"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                  statusFilter === status
                    ? "bg-[#2160F5] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#2160F5] focus:bg-white"
            >
              <option value="all">All Subjects</option>
              {subjectsList.map((subject) => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subject or remarks..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white sm:w-56"
              />
            </div>
          </div>
        </div>

        {filteredRecords.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {filteredRecords.map((item, idx) => (
              <div
                key={item.attendanceId ? `${item.attendanceId}-${idx}` : idx}
                className="flex flex-col justify-between gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {item.subject || "Subject"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.date
                      ? new Date(item.date).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "Date not provided"}
                    {item.remarks ? ` · ${item.remarks}` : ""}
                  </p>
                </div>
                <StatusBadge label={item.status || "Unknown"} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CalendarCheck}
            title="No Attendance Records Found"
            description="Attendance submitted by your teachers will appear here."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default StudentAttendance;