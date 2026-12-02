import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import "./ParentAttendance.css";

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
import parentService from "../../services/parentService";
import { DEMO_PARENT_ATTENDANCE } from "../../data/demo/parentDemoData";

const getMonthBounds = (monthValue) => {
  if (!monthValue || !/^\d{4}-\d{2}$/.test(monthValue)) {
    return {};
  }
  const [y, m] = monthValue.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, "0");
  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
};

function ParentAttendance() {
  const { student, demoMode } = useOutletContext();

  const [selectedMonth, setSelectedMonth] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");

  const loadAttendance = useCallback(async (monthVal) => {
    const bounds = getMonthBounds(monthVal);
    const res = await parentService.getAttendance(bounds);
    if (res?.success === false) {
      throw new Error(res?.message || "Failed to load attendance.");
    }
    return {
      summary: res.summary || null,
      records: res.records || [],
    };
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const result = await loadAttendance(selectedMonth);
        if (!cancelled) {
          setSummary(result.summary);
          setRecords(result.records);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Failed to load attendance."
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
  }, [demoMode, loadAttendance, selectedMonth]);

  const handleMonthChange = (value) => {
    setSelectedMonth(value);
    if (!demoMode) setLoading(true);
  };

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadAttendance(selectedMonth);
      setSummary(result.summary);
      setRecords(result.records);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to refresh attendance."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeRecords = useMemo(() => {
    if (!demoMode) return records;
    const bounds = getMonthBounds(selectedMonth);
    if (!bounds.startDate) return DEMO_PARENT_ATTENDANCE.records;
    return DEMO_PARENT_ATTENDANCE.records.filter(
      (r) => r.date >= bounds.startDate && r.date <= bounds.endDate
    );
  }, [demoMode, records, selectedMonth]);

  const activeSummary = useMemo(() => {
    if (!demoMode && summary) return summary;
    const total = activeRecords.length;
    const present = activeRecords.filter((r) => r.status === "Present").length;
    const absent = activeRecords.filter((r) => r.status === "Absent").length;
    const late = activeRecords.filter((r) => r.status === "Late").length;
    const rate =
      total === 0 ? 0 : Number((((present + late) / total) * 100).toFixed(2));
    return { total, present, absent, late, attendanceRate: rate };
  }, [activeRecords, demoMode, summary]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map();
    activeRecords.forEach((r) => {
      const subj = r.subject || "General";
      if (!map.has(subj)) {
        map.set(subj, { subject: subj, total: 0, present: 0, absent: 0 });
      }
      const entry = map.get(subj);
      entry.total += 1;
      if (r.status === "Present" || r.status === "Late") entry.present += 1;
      else if (r.status === "Absent") entry.absent += 1;
    });
    return Array.from(map.values()).map((item) => ({
      ...item,
      rate: item.total > 0 ? (item.present / item.total) * 100 : 0,
    }));
  }, [activeRecords]);

  const filteredRecords = useMemo(
    () =>
      activeRecords.filter((r) => {
        const matchesStatus =
          statusFilter === "all" ||
          String(r.status || "").toLowerCase() === statusFilter;
        const matchesSearch = `${r.subject || ""} ${r.teacher || ""} ${
          r.remarks || ""
        }`
          .toLowerCase()
          .includes(search.toLowerCase());
        return matchesStatus && matchesSearch;
      }),
    [activeRecords, search, statusFilter]
  );

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Attendance"
        description="Fetching your child's classroom attendance records..."
      />
    );
  }

  if (error && !demoMode) {
    return (
      <ErrorState
        title="Unable to Load Attendance"
        message={error}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={CheckCircle2}
          label="Days Present"
          value={activeSummary.present ?? 0}
          subtext={`Out of ${activeSummary.total ?? 0} sessions`}
          accent="emerald"
        />
        <StatCard
          icon={AlertCircle}
          label="Days Absent"
          value={activeSummary.absent ?? 0}
          subtext="Missed classes"
          accent="rose"
        />
        <StatCard
          icon={CalendarCheck}
          label="Attendance Rate"
          value={`${Number(activeSummary.attendanceRate ?? 0).toFixed(1)}%`}
          subtext={
            student
              ? `${student.firstName} ${student.lastName}`
              : "Overall rate"
          }
          accent="blue"
        />
      </div>

      {subjectBreakdown.length > 0 ? (
        <SectionCard
          title="Subject-wise Attendance"
          subtitle="Breakdown across enrolled subjects"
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
                  {item.present} present · {item.absent} absent · {item.total}{" "}
                  total
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Attendance History"
        subtitle={
          student
            ? `Records for ${student.firstName} ${student.lastName} (${student.studentId})`
            : "Classroom session records"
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
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              aria-label="Filter by month"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#2160F5] focus:bg-white"
            />
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subject, teacher..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white sm:w-56"
              />
            </div>
          </div>
        </div>

        {filteredRecords.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((r, idx) => (
                  <tr
                    key={`${r.date}-${r.subject}-${idx}`}
                    className="hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {r.date
                        ? new Date(r.date).toLocaleDateString("en-IN")
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">
                      {r.subject || "Subject"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {r.teacher || "N/A"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={r.status || "Unknown"} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {r.remarks || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={CalendarCheck}
            title="No Attendance Records Found"
            description="No attendance records match the selected filter."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default ParentAttendance;