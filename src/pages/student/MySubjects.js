import { useState, useEffect, useCallback, useMemo } from "react";
import { useOutletContext } from "react-router-dom";
import {
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  Lock,
  Search,
  Sparkles,
} from "lucide-react";

import StatCard from "../../components/ui/StatCard";
import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/StateViews";
import studentService from "../../services/studentService";
import {
  DEMO_AVAILABLE_SUBJECTS,
  DEMO_STUDENT_SUBJECT_IDS,
} from "../../data/demo/studentDemoData";

const resolveType = (subject) => {
  if (
    subject.subjectType === "Core" ||
    subject.subjectType === "Lab" ||
    subject.subjectType === "Elective"
  ) {
    return subject.subjectType;
  }
  if (/\blab\b|laboratory|practical/i.test(subject.name || "")) {
    return "Lab";
  }
  return "Core";
};

function MySubjects() {
  const { demoMode, refreshSummary } = useOutletContext();

  const [search, setSearch] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [selectedElectiveId, setSelectedElectiveId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchSubjects = useCallback(async () => {
    const applySubjects = (list, selectedIds) => {
      const normalized = list.map((s) => ({
        ...s,
        subjectType: resolveType(s),
      }));
      setSubjects(normalized);

      const selectedSet = new Set(selectedIds || []);
      const firstChosenElective = normalized.find(
        (s) => s.subjectType === "Elective" && selectedSet.has(s._id)
      );
      setSelectedElectiveId(firstChosenElective?._id || "");
    };

    if (demoMode) {
      applySubjects(DEMO_AVAILABLE_SUBJECTS, DEMO_STUDENT_SUBJECT_IDS);
      setError("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await studentService.getSubjects();
      if (data?.success) {
        applySubjects(data.subjects || [], data.selectedSubjectIds || []);
      } else {
        setError(data?.message || "Unable to load subjects.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load subjects. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const { coreSubjects, labSubjects, electiveSubjects } = useMemo(() => {
    return {
      coreSubjects: subjects.filter((s) => s.subjectType === "Core"),
      labSubjects: subjects.filter((s) => s.subjectType === "Lab"),
      electiveSubjects: subjects.filter((s) => s.subjectType === "Elective"),
    };
  }, [subjects]);

  const filterBySearch = useCallback(
    (list) =>
      list.filter((subject) =>
        `${subject.name} ${subject.code} ${subject.department}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [search]
  );

  const filteredCore = useMemo(
    () => filterBySearch(coreSubjects),
    [coreSubjects, filterBySearch]
  );
  const filteredLabs = useMemo(
    () => filterBySearch(labSubjects),
    [filterBySearch, labSubjects]
  );
  const filteredElectives = useMemo(
    () => filterBySearch(electiveSubjects),
    [electiveSubjects, filterBySearch]
  );

  const mandatoryIds = useMemo(
    () => [...coreSubjects, ...labSubjects].map((s) => s._id),
    [coreSubjects, labSubjects]
  );

  const totalEnrolled =
    mandatoryIds.length + (selectedElectiveId ? 1 : 0);

  const requiresElective = electiveSubjects.length > 0;
  const canSave = !requiresElective || Boolean(selectedElectiveId);

  const handleSelectElective = (id) => {
    setSuccess("");
    setError("");
    setSelectedElectiveId(id);
  };

  const handleSave = async () => {
    setSuccess("");
    setError("");

    if (requiresElective && !selectedElectiveId) {
      setError("Please select 1 elective subject before saving.");
      return;
    }

    const payloadIds = [
      ...mandatoryIds,
      ...(selectedElectiveId ? [selectedElectiveId] : []),
    ];

    if (demoMode) {
      setSuccess(
        `Demo Preview: Enrolled in ${coreSubjects.length} Core + ${labSubjects.length} Labs + ${
          selectedElectiveId ? 1 : 0
        } Elective (${payloadIds.length} total).`
      );
      return;
    }

    try {
      setSaving(true);
      const data = await studentService.saveSubjects(payloadIds);
      if (data?.success) {
        setSuccess(data.message || "Subjects saved successfully!");
        await refreshSummary?.();
      } else {
        setError(data?.message || "Unable to save subjects.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save subjects. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <LoadingState
        title="Loading Subjects"
        description="Fetching your core courses, labs, and elective options..."
      />
    );
  }

  if (error && subjects.length === 0) {
    return (
      <ErrorState
        title="Unable to Load Subjects"
        message={error}
        onRetry={fetchSubjects}
      />
    );
  }

  const renderFixedCard = (subject, Icon) => (
    <div
      key={subject._id}
      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
            <Icon className="h-5 w-5" />
          </div>
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#2160F5]">
            {subject.code}
          </span>
        </div>

        <h3 className="mt-4 text-sm font-semibold text-slate-900">
          {subject.name}
        </h3>
        <p className="mt-1 text-xs text-slate-500">{subject.department}</p>

        <div className="mt-4 flex items-center gap-3 border-t border-slate-200/70 pt-3 text-xs text-slate-600">
          <span>Semester {subject.semester}</span>
          <span className="text-slate-300">•</span>
          <span>{subject.credits} Credits</span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-slate-400" />
          Admin Assigned (Fixed)
        </span>
        <StatusBadge label="Included" variant="success" />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#2160F5] to-[#3B76F6] p-6 text-white shadow-sm sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-blue-100">
            Academic Curriculum
          </span>
          <h2 className="mt-1.5 text-2xl font-bold">My Subjects</h2>
          <p className="mt-1 text-sm text-blue-100">
            Your core subjects and labs are assigned by your institution. Choose 1 elective from the available options.
          </p>
        </div>
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15">
          <GraduationCap className="h-7 w-7 text-white" />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={BookOpen}
          label="Core Subjects"
          value={coreSubjects.length}
          subtext="Fixed by Admin"
          accent="blue"
        />
        <StatCard
          icon={FlaskConical}
          label="Lab Courses"
          value={labSubjects.length}
          subtext="Fixed by Admin"
          accent="indigo"
        />
        <StatCard
          icon={Sparkles}
          label="Elective Choice"
          value={`${selectedElectiveId ? 1 : 0} / ${
            electiveSubjects.length > 0 ? 1 : 0
          }`}
          subtext={`From ${electiveSubjects.length} offered electives`}
          accent={selectedElectiveId || !requiresElective ? "emerald" : "amber"}
        />
        <StatCard
          icon={BookmarkCheck}
          label="Total Enrolled"
          value={totalEnrolled}
          subtext={`Out of ${subjects.length} offered`}
          accent="emerald"
        />
      </div>

      {/* Search & Alerts */}
      <SectionCard
        title="Subject Enrollment"
        subtitle="Review mandatory courses and pick 1 elective before saving"
        action={
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search subject name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 outline-none transition focus:border-[#2160F5] focus:bg-white"
            />
          </div>
        }
      >
        {success ? (
          <div
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            {error}
          </div>
        ) : null}

        {subjects.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No Subjects Available"
            description="No active subjects have been configured for your academic group yet."
          />
        ) : (
          <div className="space-y-8">
            {/* 1. Core Subjects (Locked) */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Core Subjects ({coreSubjects.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Compulsory theory subjects assigned by your administrator (unchangeable)
                  </p>
                </div>
                <StatusBadge label="Admin Locked" variant="neutral" />
              </div>
              {filteredCore.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {filteredCore.map((subject) =>
                    renderFixedCard(subject, BookOpen)
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No core subjects match your search.
                </p>
              )}
            </div>

            {/* 2. Labs (Locked) */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Laboratory Courses ({labSubjects.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Compulsory practical labs assigned by your administrator (unchangeable)
                  </p>
                </div>
                <StatusBadge label="Admin Locked" variant="neutral" />
              </div>
              {filteredLabs.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredLabs.map((subject) =>
                    renderFixedCard(subject, FlaskConical)
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No lab courses match your search.
                </p>
              )}
            </div>

            {/* 3. Electives (Choose 1) */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Elective Subjects ({electiveSubjects.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select exactly 1 elective subject to complete your enrollment
                  </p>
                </div>
                <StatusBadge
                  label={
                    selectedElectiveId
                      ? "1 of 1 Selected"
                      : "Select 1 Elective"
                  }
                  variant={selectedElectiveId ? "primary" : "warning"}
                />
              </div>

              {filteredElectives.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredElectives.map((subject) => {
                    const isSelected = selectedElectiveId === subject._id;
                    return (
                      <div
                        key={subject._id}
                        className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                          isSelected
                            ? "border-[#2160F5] bg-blue-50/40 shadow-xs"
                            : "border-slate-200/80 bg-white hover:border-blue-200"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
                              <Sparkles className="h-5 w-5" />
                            </div>
                            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#2160F5]">
                              {subject.code}
                            </span>
                          </div>

                          <h3 className="mt-4 text-sm font-semibold text-slate-900">
                            {subject.name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {subject.department}
                          </p>

                          <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                            <span>Semester {subject.semester}</span>
                            <span className="text-slate-300">•</span>
                            <span>{subject.credits} Credits</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectElective(subject._id)}
                          disabled={saving}
                          className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                            isSelected
                              ? "border-[#2160F5] bg-[#2160F5] text-white hover:bg-blue-700"
                              : "border-blue-200 bg-white text-[#2160F5] hover:bg-blue-50"
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              Selected Elective
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-4 w-4" />
                              Choose This Elective
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {electiveSubjects.length === 0
                    ? "No elective subjects have been added for your semester yet."
                    : "No elective subjects match your search."}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Save Bar */}
        <div className="mt-8 flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {coreSubjects.length} Core + {labSubjects.length} Labs +{" "}
              {selectedElectiveId ? 1 : 0} Elective = {totalEnrolled} Enrolled
              Subjects
            </p>
            <p className="text-xs text-slate-500">
              {canSave
                ? "All mandatory courses are included. Click Save to confirm your enrollment."
                : "Please choose 1 elective subject above before saving."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || saving || !canSave}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2160F5] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <BookmarkCheck className="h-4 w-4" />
            {saving ? "Saving..." : "Save My Subjects"}
          </button>
        </div>
      </SectionCard>
    </div>
  );
}

export default MySubjects;