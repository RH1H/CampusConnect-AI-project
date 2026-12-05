
import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Percent,
  Save,
  Search,
  Users,
  XCircle,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import {
  EmptyState,
  LoadingState,
} from "../../components/ui/StateViews";
import teacherService, { extractArray } from "../../services/teacherService";
import {
  DEMO_TEACHER_ASSIGNED_CLASSES,
  DEMO_TEACHER_ATTENDANCE_BY_CLASS,
} from "../../data/demo/teacherDemoData";

const SELECTED_ASSIGN_STORAGE_KEY = "teacherAttendanceAssignId";

const getLocalDate = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function TeacherAttendance() {
  const { demoMode } = useOutletContext();

  const [date, setDate] = useState(() => getLocalDate());
  const [search, setSearch] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [selectedAssign, setSelectedAssign] = useState(null);
  const [students, setStudents] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assignmentsLoading, setAssignmentsLoading] = useState(() => !demoMode);
  const [isLocked, setIsLocked] = useState(false);

  const [message, setMessage] = useState("");
  const [msgType, setMsgType] = useState("");

  const showMessage = (type, text) => {
    setMsgType(type);
    setMessage(text);
  };

  // Load teacher assignments
  useEffect(() => {
    if (demoMode) {
      setAssignmentsLoading(false);
      return;
    }

    let cancelled = false;
    setAssignmentsLoading(true);

    const fetchAssignments = async () => {
      try {
        const res = await teacherService.getMyAssignedClasses();
        if (!cancelled) {
          setAssignments(extractArray(res, "assignments"));
        }
      } catch (err) {
        if (!cancelled) {
          setAssignments([]);
          showMessage(
            "error",
            err.response?.data?.message ||
              err.message ||
              "Failed to load assignments."
          );
        }
      } finally {
        if (!cancelled) setAssignmentsLoading(false);
      }
    };

    fetchAssignments();
    return () => {
      cancelled = true;
    };
  }, [demoMode]);

  const activeAssignments = useMemo(
    () => (demoMode ? DEMO_TEACHER_ASSIGNED_CLASSES : assignments),
    [demoMode, assignments]
  );

  // Restore last selected class after page refresh
  useEffect(() => {
    if (activeAssignments.length === 0) {
      setSelectedAssign(null);
      return;
    }

    const savedId = sessionStorage.getItem(SELECTED_ASSIGN_STORAGE_KEY);
    const matched =
      activeAssignments.find((item) => String(item._id) === String(savedId)) ||
      activeAssignments[0];

    setSelectedAssign((prev) => {
      if (
        prev &&
        activeAssignments.some((item) => String(item._id) === String(prev._id))
      ) {
        return prev;
      }
      return matched;
    });
  }, [activeAssignments]);

  const applyDemoAttendance = useCallback((assignment) => {
    if (!assignment) {
      setStudents([]);
      setIsLocked(false);
      setLoading(false);
      return;
    }
    const demo = DEMO_TEACHER_ATTENDANCE_BY_CLASS[assignment._id];
    setIsLocked(Boolean(demo?.isLocked));
    setStudents(
      (demo?.records || []).map((r) => ({
        ...r.student,
        status: r.status,
        remarks: r.remarks || "",
        approvedLeave: null,
      }))
    );
    setLoading(false);
  }, []);

  // Load students, saved attendance, and approved leaves when class or date changes
  useEffect(() => {
    if (!selectedAssign) return;

    if (demoMode) {
      applyDemoAttendance(selectedAssign);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const loadAttendance = async () => {
      try {
        const assignmentId = selectedAssign._id;
        const [studentRes, attendanceRes] = await Promise.all([
          teacherService.getAttendanceStudents(assignmentId),
          teacherService.getAttendance(assignmentId, date),
        ]);

        if (cancelled) return;

        const studentList = extractArray(studentRes, "students");
        const locked = Boolean(attendanceRes?.isLocked);
        const existingRecords = extractArray(attendanceRes, "records");
        const approvedLeavesMap = attendanceRes?.approvedLeaves || {};

        const existingMap = new Map();
        existingRecords.forEach((record) => {
          const studentId =
            typeof record.student === "object"
              ? record.student?._id
              : record.student;
          if (studentId) {
            existingMap.set(String(studentId), {
              status: record.status === "Absent" ? "Absent" : "Present",
              remarks: record.remarks || "",
            });
          }
        });

        setIsLocked(locked);
        setStudents(
          studentList.map((student) => {
            const existing = existingMap.get(String(student._id));
            const approvedLeave =
              approvedLeavesMap[String(student._id)] || null;

            // Preserve existing/locked records; never auto-mark approved-leave students Present
            const initialStatus = existing
              ? existing.status
              : approvedLeave
              ? "Absent"
              : "Present";

            return {
              ...student,
              status: initialStatus,
              remarks: existing?.remarks || "",
              approvedLeave,
            };
          })
        );
      } catch (err) {
        if (!cancelled) {
          setStudents([]);
          setIsLocked(false);
          showMessage(
            "error",
            err.response?.data?.message ||
              err.message ||
              "Failed to load attendance."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAttendance();
    return () => {
      cancelled = true;
    };
  }, [applyDemoAttendance, date, demoMode, selectedAssign]);

  const handleSelectAssignment = (assignmentId) => {
    const found =
      activeAssignments.find((item) => String(item._id) === assignmentId) ||
      null;
    setSelectedAssign(found);
    setMessage("");

    if (found) {
      sessionStorage.setItem(SELECTED_ASSIGN_STORAGE_KEY, String(found._id));
    } else {
      sessionStorage.removeItem(SELECTED_ASSIGN_STORAGE_KEY);
    }

    if (!found) {
      setStudents([]);
      setIsLocked(false);
      setLoading(false);
    }
  };

  const handleDateChange = (newDate) => {
    setDate(newDate);
    setMessage("");
  };

  const handleStatus = (studentId, status) => {
    if (isLocked) return;
    setStudents((prev) =>
      prev.map((student) =>
        student._id === studentId ? { ...student, status } : student
      )
    );
  };

  const handleRemarks = (studentId, remarks) => {
    if (isLocked) return;
    setStudents((prev) =>
      prev.map((student) =>
        student._id === studentId ? { ...student, remarks } : student
      )
    );
  };

  const markAllPresent = () => {
    if (isLocked || loading || students.length === 0) return;
    // Do not auto-mark students with an approved leave as Present
    setStudents((prev) =>
      prev.map((student) =>
        student.approvedLeave
          ? student
          : { ...student, status: "Present" }
      )
    );
    showMessage(
      "success",
      "Marked all non-leave students as Present. Students on approved leave were kept unchanged."
    );
  };

  const filteredStudents = useMemo(() => {
    const q = search.toLowerCase();
    return students.filter((student) => {
      const name = `${student.firstName || ""} ${
        student.lastName || ""
      }`.toLowerCase();
      return (
        name.includes(q) ||
        (student.studentId || "").toLowerCase().includes(q)
      );
    });
  }, [search, students]);

  const total = students.length;
  const present = students.filter((s) => s.status === "Present").length;
  const absent = students.filter((s) => s.status === "Absent").length;
  const approvedLeaveCount = students.filter((s) => Boolean(s.approvedLeave)).length;
  const attendanceRate =
    total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0;

  const saveAttendance = async () => {
    if (isLocked) {
      showMessage(
        "error",
        "Attendance is locked. Only the administrator can modify it."
      );
      return;
    }
    if (!selectedAssign || students.length === 0) {
      showMessage("error", "Please select a class with enrolled students.");
      return;
    }

    if (demoMode) {
      setIsLocked(true);
      showMessage(
        "success",
        "Demo Preview: Attendance submitted and locked in preview."
      );
      return;
    }

    try {
      setSaving(true);
      setMessage("");
      const payload = {
        assignmentId: selectedAssign._id,
        date,
        records: students.map((student) => ({
          studentId: student._id,
          status: student.status === "Absent" ? "Absent" : "Present",
          remarks: student.remarks || "",
        })),
      };
      const res = await teacherService.saveAttendance(payload);
      setIsLocked(true);

      const notifyCount = res?.notifications?.totalAlerts || 0;
      const suppressedCount =
        res?.notifications?.suppressedApprovedLeave || 0;
      const notifyNote =
        notifyCount > 0
          ? ` Parent email/SMS alerts triggered for ${notifyCount} parent(s).`
          : "";
      const leaveNote =
        suppressedCount > 0
          ? ` Absence alerts suppressed for ${suppressedCount} student(s) on approved leave.`
          : "";

      showMessage(
        "success",
        (res?.message || "Attendance submitted successfully and is now locked.") +
          notifyNote +
          leaveNote
      );
    } catch (err) {
      const status = err.response?.status;
      const alreadyLocked = Boolean(err.response?.data?.isLocked);

      if (status === 403 && alreadyLocked && selectedAssign) {
        setIsLocked(true);
        try {
          const attendanceRes = await teacherService.getAttendance(
            selectedAssign._id,
            date
          );
          const existingRecords = extractArray(attendanceRes, "records");
          const existingMap = new Map();
          existingRecords.forEach((record) => {
            const studentId =
              typeof record.student === "object"
                ? record.student?._id
                : record.student;
            if (studentId) {
              existingMap.set(String(studentId), {
                status: record.status === "Absent" ? "Absent" : "Present",
                remarks: record.remarks || "",
              });
            }
          });
          setStudents((prev) =>
            prev.map((student) => {
              const existing = existingMap.get(String(student._id));
              return existing ? { ...student, ...existing } : student;
            })
          );
        } catch {
          // Keep locked state even if reload fails
        }
      }

      showMessage(
        "error",
        err.response?.data?.message || "Failed to save attendance."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Card */}
      <SectionCard
        title="Attendance Management"
        subtitle="Select your assigned class and date to mark or review attendance"
        action={
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <CalendarDays className="h-3.5 w-3.5 text-[#2160F5]" />
            {new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </span>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Select Subject / Class
            </label>
            <select
              value={selectedAssign?._id || ""}
              onChange={(e) => handleSelectAssignment(e.target.value)}
              disabled={!demoMode && assignmentsLoading}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#2160F5]"
            >
              <option value="">
                {!demoMode && assignmentsLoading
                  ? "Loading assignments..."
                  : "Choose your assigned class"}
              </option>
              {activeAssignments.map((assignment) => (
                <option key={assignment._id} value={assignment._id}>
                  {assignment.course} - {assignment.section} -{" "}
                  {assignment.subject}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Attendance Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-[#2160F5]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Search Student
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Name or student ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={students.length === 0}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={markAllPresent}
              disabled={isLocked || students.length === 0 || loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Mark All Present
            </button>
          </div>
        </div>
      </SectionCard>

      {message ? (
        <div
          role="alert"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            msgType === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {msgType === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {message}
          </span>
          <button
            type="button"
            onClick={() => setMessage("")}
            className="text-lg leading-none cursor-pointer"
            aria-label="Close message"
          >
            ×
          </button>
        </div>
      ) : null}

      {!assignmentsLoading && activeAssignments.length === 0 && !loading ? (
        <EmptyState
          icon={BookOpen}
          title="No Classes Assigned"
          description="Your assigned classes will appear here once configured by your administrator."
        />
      ) : null}

      {!assignmentsLoading &&
      activeAssignments.length > 0 &&
      !selectedAssign &&
      !loading ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Select a Class to Continue"
          description="Choose one of your assigned subjects above to load eligible students and mark attendance."
        />
      ) : null}

      {loading ? (
        <LoadingState
          title="Loading Attendance Roster"
          description="Fetching eligible students and checking lock status..."
        />
      ) : null}

      {!loading && selectedAssign && students.length > 0 ? (
        <>
          {isLocked ? (
            <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-[#2160F5]">
              <Lock className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  Attendance Submitted — Locked
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  This attendance has already been submitted. You can review records, but modifications require an administrator.
                </p>
              </div>
            </div>
          ) : null}

          {approvedLeaveCount > 0 ? (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                <strong>{approvedLeaveCount}</strong> student(s) in this class have an{" "}
                <strong>Approved Leave</strong> on {date}. They are highlighted below and are not automatically marked Present. Absence alerts are automatically suppressed for approved leave.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              icon={Users}
              label="Total Students"
              value={total}
              subtext="Eligible students"
              accent="blue"
            />
            <StatCard
              icon={CheckCircle2}
              label="Present"
              value={present}
              subtext="Marked present"
              accent="emerald"
            />
            <StatCard
              icon={XCircle}
              label="Absent"
              value={absent}
              subtext="Marked absent"
              accent="rose"
            />
            <StatCard
              icon={Percent}
              label="Attendance Rate"
              value={`${attendanceRate}%`}
              subtext="Session rate"
              accent="indigo"
            />
          </div>

          <SectionCard
            title={`${selectedAssign.subject} · Attendance Sheet`}
            subtitle={`${selectedAssign.course} · ${selectedAssign.academicYear} · Sem ${selectedAssign.semester} · Sec ${selectedAssign.section}`}
            action={
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                {filteredStudents.length} of {total} students
              </span>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Student ID</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((student, idx) => (
                    <tr
                      key={student._id}
                      className={
                        student.approvedLeave
                          ? "bg-amber-50/40 hover:bg-amber-50/70"
                          : "hover:bg-slate-50/70"
                      }
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#2160F5]">
                            {(student.firstName || "S")
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-900">
                                {student.firstName} {student.lastName}
                              </p>
                              {student.approvedLeave ? (
                                <span
                                  title={`Approved ${student.approvedLeave.leaveType} Leave (${student.approvedLeave.leaveId}): ${student.approvedLeave.startDateKey} to ${student.approvedLeave.endDateKey}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                                >
                                  <CalendarCheck className="h-3 w-3" />
                                  Approved Leave ({student.approvedLeave.leaveType})
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Student {idx + 1}
                              {student.approvedLeave
                                ? ` · ${student.approvedLeave.startDateKey} to ${student.approvedLeave.endDateKey}`
                                : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                        {student.studentId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleStatus(student._id, "Present")}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${
                              student.status === "Present"
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Present
                          </button>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleStatus(student._id, "Absent")}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${
                              student.status === "Absent"
                                ? "border-rose-600 bg-rose-600 text-white"
                                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            }`}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Absent
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          placeholder="Add remarks..."
                          value={student.remarks}
                          disabled={isLocked}
                          onChange={(e) =>
                            handleRemarks(student._id, e.target.value)
                          }
                          className="w-full min-w-[150px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-[#2160F5] disabled:bg-slate-100"
                        />
                      </td>
                    </tr>
                  ))}
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan="4"
                        className="px-4 py-8 text-center text-xs text-slate-500"
                      >
                        No students match your search.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
              <p className="flex items-center gap-2 text-xs text-slate-500">
                {isLocked ? (
                  <Lock className="h-4 w-4 text-[#2160F5]" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-slate-400" />
                )}
                {isLocked
                  ? "Attendance is locked. Only an administrator can modify saved records."
                  : "Review all statuses before submitting. Saved attendance locks automatically."}
              </p>

              <button
                type="button"
                onClick={saveAttendance}
                disabled={isLocked || saving || loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2160F5] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {isLocked ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {isLocked
                  ? "Attendance Locked"
                  : saving
                  ? "Saving..."
                  : "Save Attendance"}
              </button>
            </div>
          </SectionCard>
        </>
      ) : null}

      {!loading && selectedAssign && students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No Registered Students Found"
          description="No active students have enrolled in this assigned subject and class yet."
        />
      ) : null}
    </div>
  );
}

export default TeacherAttendance;