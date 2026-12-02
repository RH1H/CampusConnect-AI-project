import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Bell,
  CheckCircle2,
  LogOut,
  Palette,
  Settings,
  Shield,
} from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";

const PREFS_KEY = "campusconnect_teacher_prefs";

const DEFAULT_PREFS = {
  language: "English",
  timezone: "GMT+5:30 (India Standard Time)",
  dateFormat: "DD/MM/YYYY",
  theme: "light",
  notifications: {
    email: true,
    sms: false,
    push: true,
    attendance: true,
    assignments: true,
    results: true,
    messages: true,
  },
};

const loadPrefs = () => {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
};

function TeacherSettings() {
  const { onLogout } = useOutletContext();

  const [activeTab, setActiveTab] = useState("general");
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [savedNotice, setSavedNotice] = useState("");

  const updatePrefs = (updater) => {
    setPrefs((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
    setSavedNotice("Preferences saved locally.");
  };

  const tabs = [
    { id: "general", label: "General", icon: Settings },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "security", label: "Security", icon: Shield },
  ];

  return (
    <div className="space-y-6">
      <SectionCard
        title="Settings"
        subtitle="Manage your portal preferences and session controls"
      >
        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-100 pb-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#2160F5] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {savedNotice ? (
          <div
            role="status"
            className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        ) : null}

        {activeTab === "general" ? (
          <div className="space-y-4">
            <div className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-900">Language</p>
                <p className="text-xs text-slate-500">
                  Preferred interface language
                </p>
              </div>
              <select
                value={prefs.language}
                onChange={(e) =>
                  updatePrefs((p) => ({ ...p, language: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Telugu">Telugu</option>
              </select>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-900">Timezone</p>
                <p className="text-xs text-slate-500">Local display timezone</p>
              </div>
              <select
                value={prefs.timezone}
                onChange={(e) =>
                  updatePrefs((p) => ({ ...p, timezone: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="GMT+5:30 (India Standard Time)">
                  GMT+5:30 (India Standard Time)
                </option>
              </select>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Date Format
                </p>
                <p className="text-xs text-slate-500">
                  Format used for dates across tables
                </p>
              </div>
              <select
                value={prefs.dateFormat}
                onChange={(e) =>
                  updatePrefs((p) => ({ ...p, dateFormat: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>
        ) : null}

        {activeTab === "notifications" ? (
          <div className="space-y-3">
            {[
              {
                key: "email",
                label: "Email Notifications",
                desc: "Receive updates via email",
              },
              {
                key: "push",
                label: "In-App Alerts",
                desc: "Show portal alert badges",
              },
              {
                key: "attendance",
                label: "Attendance Alerts",
                desc: "Notify on low-attendance trends",
              },
              {
                key: "assignments",
                label: "Assignment Updates",
                desc: "Reminders for upcoming deadlines",
              },
              {
                key: "messages",
                label: "Parent & Student Messages",
                desc: "Alert when new messages arrive",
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
                  checked={Boolean(prefs.notifications[item.key])}
                  onChange={() =>
                    updatePrefs((p) => ({
                      ...p,
                      notifications: {
                        ...p.notifications,
                        [item.key]: !p.notifications[item.key],
                      },
                    }))
                  }
                  className="h-4 w-4 accent-[#2160F5] cursor-pointer"
                />
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === "appearance" ? (
          <div className="flex flex-wrap gap-3">
            {["light", "system"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => updatePrefs((p) => ({ ...p, theme: mode }))}
                className={`rounded-2xl border px-6 py-4 text-sm font-semibold capitalize transition cursor-pointer ${
                  prefs.theme === mode
                    ? "border-[#2160F5] bg-blue-50 text-[#2160F5]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {mode} Theme
              </button>
            ))}
          </div>
        ) : null}

        {activeTab === "security" ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-900">
                Password & 2FA Management
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Self-service password reset requires a dedicated backend endpoint. Contact your institution administrator for account credential updates.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  End Current Session
                </p>
                <p className="text-xs text-slate-500">
                  Sign out and clear your local teacher authentication token.
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}

export default TeacherSettings;