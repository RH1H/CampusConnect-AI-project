import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Edit,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import {
  EmptyState,
  LoadingState,
} from "../../components/ui/StateViews";
import teacherService, { extractArray } from "../../services/teacherService";
import { DEMO_TEACHER_ANNOUNCEMENTS } from "../../data/demo/teacherDemoData";

function TeacherAnnouncements() {
  const { demoMode } = useOutletContext();

  const [todayIso] = useState(() => new Date().toISOString().split("T")[0]);

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(() => !demoMode);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState(() => ({
    title: "",
    description: "",
    date: new Date().toISOString().split("T")[0],
  }));

  const loadAnnouncements = useCallback(async () => {
    const res = await teacherService.getAnnouncements();
    return extractArray(res, "announcements");
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;

    const run = async () => {
      try {
        const items = await loadAnnouncements();
        if (!cancelled) {
          setAnnouncements(items);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load announcements."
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
  }, [demoMode, loadAnnouncements]);

  const handleRefresh = async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const items = await loadAnnouncements();
      setAnnouncements(items);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to refresh announcements."
      );
    } finally {
      setLoading(false);
    }
  };

  const activeAnnouncements = demoMode
    ? DEMO_TEACHER_ANNOUNCEMENTS
    : announcements;

  const filteredAnnouncements = useMemo(
    () =>
      activeAnnouncements.filter((ann) =>
        `${ann.title || ""} ${ann.description || ""}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [activeAnnouncements, search]
  );

  const openCreateForm = () => {
    setEditingId(null);
    setFormData({ title: "", description: "", date: todayIso });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const handleEdit = (ann) => {
    setEditingId(ann._id);
    setFormData({
      title: ann.title || "",
      description: ann.description || "",
      date: ann.date || todayIso,
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!formData.title.trim() || !formData.description.trim()) {
      setError("Title and description are required.");
      return;
    }

    if (demoMode) {
      setShowForm(false);
      setSuccess(
        "Demo Preview: Turn off Demo Preview to save announcements."
      );
      return;
    }

    try {
      setSaving(true);
      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        date: formData.date,
      };

      if (editingId) {
        const res = await teacherService.updateAnnouncement(editingId, payload);
        const updated = res?.announcement;
        if (updated) {
          setAnnouncements((prev) =>
            prev.map((item) => (item._id === editingId ? updated : item))
          );
        }
        setSuccess("Announcement updated.");
      } else {
        const res = await teacherService.createAnnouncement(payload);
        const created = res?.announcement;
        if (created) {
          setAnnouncements((prev) => [created, ...prev]);
        }
        setSuccess("Announcement created.");
      }

      setShowForm(false);
      setEditingId(null);
      setFormData({ title: "", description: "", date: todayIso });
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to save announcement."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (demoMode) {
      setConfirmDeleteId(null);
      setSuccess("Demo Preview: Sample items cannot be deleted.");
      return;
    }

    try {
      await teacherService.deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((item) => item._id !== id));
      setConfirmDeleteId(null);
      setSuccess("Announcement removed.");
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to delete announcement."
      );
    }
  };

  if (loading && !demoMode) {
    return (
      <LoadingState
        title="Loading Announcements"
        description="Fetching your class announcements..."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={Megaphone}
          label="Total Announcements"
          value={activeAnnouncements.length}
          subtext="Published updates"
          accent="blue"
        />
        <StatCard
          icon={CalendarDays}
          label="Latest Date"
          value={
            activeAnnouncements[0]?.date
              ? new Date(activeAnnouncements[0].date).toLocaleDateString(
                  "en-IN"
                )
              : "—"
          }
          subtext="Most recent notice"
          accent="emerald"
        />
        <StatCard
          icon={Search}
          label="Filtered Results"
          value={filteredAnnouncements.length}
          subtext="Shown below"
          accent="indigo"
        />
      </div>

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {showForm ? (
        <SectionCard
          title={editingId ? "Edit Announcement" : "Create Announcement"}
          subtitle="Share exam schedules, project reviews, or class notices"
          action={
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          }
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Title *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="Announcement title"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Date *
                </label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, date: e.target.value }))
                  }
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#2160F5]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Description *
                </label>
                <textarea
                  rows={4}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Announcement details..."
                  required
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-[#2160F5]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#2160F5] px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Update Announcement"
                  : "Create Announcement"}
              </button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Announcements"
        subtitle="Create and manage class notices"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {!demoMode ? (
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            ) : null}
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Announcement
            </button>
          </div>
        }
      >
        <div className="mb-5 relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 outline-none focus:border-[#2160F5] focus:bg-white"
          />
        </div>

        {filteredAnnouncements.length > 0 ? (
          <div className="space-y-3">
            {filteredAnnouncements.map((ann) => (
              <div
                key={ann._id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {ann.title}
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {ann.date
                        ? new Date(ann.date).toLocaleDateString("en-IN")
                        : "Date not set"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(ann)}
                      title="Edit"
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId === ann._id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDelete(ann._id)}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ann._id)}
                        title="Delete"
                        className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {ann.description}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Megaphone}
            title="No Announcements Found"
            description="Create your first announcement to notify students."
          />
        )}
      </SectionCard>
    </div>
  );
}

export default TeacherAnnouncements;