import { useOutletContext } from "react-router-dom";
import { LogOut, ShieldCheck, UserRound } from "lucide-react";

import SectionCard from "../../components/ui/SectionCard";
import StatusBadge from "../../components/ui/StatusBadge";

function StudentSettings() {
  const { student, demoMode, onLogout } = useOutletContext();

  const fullName =
    [student?.firstName, student?.lastName].filter(Boolean).join(" ") ||
    "Student";

  return (
    <div className="space-y-6">
      <SectionCard
        title="Student Account Information"
        subtitle="Your verified academic and contact details"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
            <p className="text-xs text-slate-500">Full Name</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {fullName}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
            <p className="text-xs text-slate-500">Student ID</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {student?.studentId || "—"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
            <p className="text-xs text-slate-500">Email Address</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {student?.email || "—"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
            <p className="text-xs text-slate-500">Mobile Number</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {student?.mobileNumber || "—"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
            <p className="text-xs text-slate-500">Institution</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {student?.collegeName || "—"} ({student?.institutionCode || "—"})
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
            <p className="text-xs text-slate-500">Account Status</p>
            <div className="mt-1">
              <StatusBadge label={student?.status || "Active"} />
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Session & Security"
        subtitle="Manage your active portal session"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2160F5]">
              {demoMode ? (
                <UserRound className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {demoMode ? "Demo Preview Active" : "Authenticated Student Session"}
              </p>
              <p className="text-xs text-slate-500">
                Protected by JWT authentication. Profile updates are managed by your institution administrator.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </SectionCard>
    </div>
  );
}

export default StudentSettings;