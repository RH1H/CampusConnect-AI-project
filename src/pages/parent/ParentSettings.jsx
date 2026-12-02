import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { CheckCircle2, LogOut, ShieldCheck } from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";

const PREFS_KEY = "campusconnect_parent_prefs";

const DEFAULT_PREFS = {
  attendanceAlerts: true,
  resultAlerts: true,
  teacherMessages: true,
};

const loadPrefs = () => {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
};

function ParentSettings() {
  const { parent, student, demoMode, onLogout } = useOutletContext();

  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [savedNotice, setSavedNotice] = useState("");

  const togglePref = (key) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
    setSavedNotice("Preferences saved locally.");
  };

  const parentName =
    [parent?.firstName, parent?.lastName].filter(Boolean).join(" ") ||
    parent?.name ||
    "Parent";

  return (
    <div className="space-y-6">
      <SectionCard
        title="Parent Account & Linked Student"
        subtitle="Verified family portal details"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Parent Name</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {parentName}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Email</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {parent?.email || "—"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Relationship</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {parent?.relationship || "Parent"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Linked Student</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {student
                ? `${student.firstName} ${student.lastName} (${student.studentId})`
                : "Not linked"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Status</p>
            <div className="mt-1">
              <StatusBadge label={parent?.status || "Active"} />
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Alert Preferences"
        subtitle="Saved locally in your browser"
      >
        {savedNotice ? (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        ) : null}

        <div className="space-y-3">
          {[
            {
              key: "attendanceAlerts",
              label: "Attendance Alerts",
              desc: "Highlight absences and below-75% attendance notices",
            },
            {
              key: "resultAlerts",
              label: "Assessment & Grade Updates",
              desc: "Surface newly published examination scores",
            },
            {
              key: "teacherMessages",
              label: "Teacher Communication Alerts",
              desc: "Show unread badges for new messages from faculty",
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 p-4"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {item.label}
                </p>
                <p className="text-xs text-slate-500">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs[item.key])}
                onChange={() => togglePref(item.key)}
                className="h-4 w-4 accent-[#2160F5] cursor-pointer"
              />
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Session & Security">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {demoMode ? "Demo Preview Active" : "Authenticated Parent Session"}
              </p>
              <p className="text-xs text-slate-500">
                Only institution-approved parents can view linked student records.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </SectionCard>
    </div>
  );
}

export default ParentSettings;