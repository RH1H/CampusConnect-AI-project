import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  Sparkles,
  Users,
  X,
  XCircle,
} from "lucide-react";

import API from "../../config/api";
import { getTeacherToken } from "../../services/teacherService";
import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";

function TeacherMeetings() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedMeeting, setSelectedMeeting] = useState(null);
  const [saving, setSaving] = useState(false);
  const [generatingSummaryId, setGeneratingSummaryId] = useState("");

  const [updateForm, setUpdateForm] = useState({
    status: "confirmed",
    location: "Campus Counseling Room",
    duration: 30,
    notes: "",
    agreedActions: "",
    followUpDate: "",
  });

  const getAuthConfig = () => ({
    headers: {
      Authorization: `Bearer ${getTeacherToken()}`,
    },
  });

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${API.meeting}/teacher`, getAuthConfig());
      setMeetings(res.data?.meetings || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load parent-teacher meetings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  const openManageModal = (meeting) => {
    setSelectedMeeting(meeting);
    setUpdateForm({
      status: meeting.status === "requested" ? "confirmed" : meeting.status,
      location: meeting.location || "Campus Counseling Room",
      duration: meeting.duration || 30,
      notes: meeting.additionalNotes || "",
      agreedActions: meeting.agreedActions || "",
      followUpDate: meeting.followUpDate
        ? new Date(meeting.followUpDate).toISOString().slice(0, 10)
        : "",
    });
  };

  const handleUpdateMeeting = async (e) => {
    e.preventDefault();
    if (!selectedMeeting) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await axios.put(
        `${API.meeting}/${selectedMeeting._id}`,
        {
          status: updateForm.status,
          location: updateForm.location,
          duration: Number(updateForm.duration) || 30,
          notes: updateForm.notes,
          agreedActions: updateForm.agreedActions,
          followUpDate: updateForm.followUpDate || null,
        },
        getAuthConfig()
      );
      setNotice(res.data?.message || "Meeting updated successfully.");
      setSelectedMeeting(null);
      await loadMeetings();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update meeting.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelMeeting = async (meetingId) => {
    if (!window.confirm("Are you sure you want to cancel this meeting?")) return;
    setError("");
    setNotice("");
    try {
      const res = await axios.delete(
        `${API.meeting}/${meetingId}/cancel`,
        getAuthConfig()
      );
      setNotice(res.data?.message || "Meeting cancelled.");
      await loadMeetings();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to cancel meeting.");
    }
  };

  const handleGenerateSummary = async (meetingId) => {
    setGeneratingSummaryId(meetingId);
    setError("");
    setNotice("");
    try {
      await axios.post(
        `${API.meeting}/${meetingId}/summary`,
        {},
        getAuthConfig()
      );
      setNotice("Meeting summary generated and saved.");
      await loadMeetings();
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to generate meeting summary."
      );
    } finally {
      setGeneratingSummaryId("");
    }
  };

  const counts = useMemo(
    () => ({
      total: meetings.length,
      requested: meetings.filter((m) => m.status === "requested").length,
      confirmed: meetings.filter((m) => m.status === "confirmed").length,
      completed: meetings.filter((m) => m.status === "completed").length,
    }),
    [meetings]
  );

  const filteredMeetings = useMemo(() => {
    if (statusFilter === "all") return meetings;
    return meetings.filter((m) => m.status === statusFilter);
  }, [meetings, statusFilter]);

  if (loading) {
    return (
      <LoadingState
        title="Loading Parent-Teacher Meetings"
        description="Retrieving meeting requests and scheduled sessions..."
      />
    );
  }

  if (error && meetings.length === 0) {
    return (
      <ErrorState
        title="Unable to Load Meetings"
        message={error}
        onRetry={loadMeetings}
      />
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={CalendarDays}
          label="Total Meetings"
          value={counts.total}
          subtext="All parent-teacher requests"
          accent="blue"
        />
        <StatCard
          icon={Clock}
          label="Pending Requests"
          value={counts.requested}
          subtext="Awaiting confirmation"
          accent="amber"
        />
        <StatCard
          icon={CheckCircle2}
          label="Confirmed"
          value={counts.confirmed}
          subtext="Upcoming scheduled meetings"
          accent="emerald"
        />
        <StatCard
          icon={Users}
          label="Completed"
          value={counts.completed}
          subtext="With action notes"
          accent="blue"
        />
      </div>

      <SectionCard
        title="Parent-Teacher Meeting Requests"
        subtitle="Confirm, reschedule, or record outcomes for parent meeting requests"
        action={
          <button
            type="button"
            onClick={loadMeetings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      >
        <div className="mb-5 flex flex-wrap gap-2">
          {[
            "all",
            "requested",
            "confirmed",
            "rescheduled",
            "completed",
            "cancelled",
          ].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                statusFilter === st
                  ? "bg-[#2160F5] text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {filteredMeetings.length > 0 ? (
          <div className="space-y-4">
            {filteredMeetings.map((m) => (
              <div
                key={m._id}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">
                        {m.student
                          ? `${m.student.firstName} ${m.student.lastName}`
                          : "Student"}{" "}
                        ({m.student?.studentId || m.studentId})
                      </h4>
                      <StatusBadge label={m.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Parent:{" "}
                      <strong>
                        {m.parent
                          ? `${m.parent.firstName} ${m.parent.lastName}`
                          : "Parent"}
                      </strong>{" "}
                      · Purpose:{" "}
                      <span className="capitalize">
                        {String(m.purpose || "").replace(/_/g, " ")}
                      </span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {new Date(m.meetingDate).toLocaleDateString("en-IN")}
                        {m.meetingTime ? ` at ${m.meetingTime}` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {m.duration || 30} mins
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {m.location || "Campus Counseling Room"}
                      </span>
                    </div>
                    {m.additionalNotes && (
                      <p className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                        <strong>Notes:</strong> {m.additionalNotes}
                      </p>
                    )}
                    {m.aiGeneratedSummary && (
                      <p className="mt-2 rounded-xl bg-blue-50/70 p-3 text-xs text-slate-700">
                        <strong>Summary:</strong> {m.aiGeneratedSummary}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openManageModal(m)}
                      className="rounded-xl bg-[#2160F5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      Manage
                    </button>
                    {m.status === "completed" && !m.aiGeneratedSummary && (
                      <button
                        type="button"
                        disabled={generatingSummaryId === m._id}
                        onClick={() => handleGenerateSummary(m._id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {generatingSummaryId === m._id
                          ? "Generating..."
                          : "Summary"}
                      </button>
                    )}
                    {["requested", "confirmed", "rescheduled"].includes(
                      m.status
                    ) && (
                      <button
                        type="button"
                        onClick={() => handleCancelMeeting(m._id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="No Meetings Found"
            description="Parent meeting requests for your assigned students will appear here."
          />
        )}
      </SectionCard>

      {selectedMeeting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedMeeting(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Manage Meeting
              </h3>
              <button
                type="button"
                onClick={() => setSelectedMeeting(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateMeeting} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Status
                </label>
                <select
                  value={updateForm.status}
                  onChange={(e) =>
                    setUpdateForm({ ...updateForm, status: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="requested">Requested</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="rescheduled">Rescheduled</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Location / Mode
                  </label>
                  <input
                    type="text"
                    value={updateForm.location}
                    onChange={(e) =>
                      setUpdateForm({ ...updateForm, location: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="180"
                    value={updateForm.duration}
                    onChange={(e) =>
                      setUpdateForm({ ...updateForm, duration: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={updateForm.notes}
                  onChange={(e) =>
                    setUpdateForm({ ...updateForm, notes: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Agreed Actions
                </label>
                <textarea
                  rows={2}
                  value={updateForm.agreedActions}
                  onChange={(e) =>
                    setUpdateForm({
                      ...updateForm,
                      agreedActions: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Follow-up Date
                </label>
                <input
                  type="date"
                  value={updateForm.followUpDate}
                  onChange={(e) =>
                    setUpdateForm({
                      ...updateForm,
                      followUpDate: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedMeeting(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default TeacherMeetings;