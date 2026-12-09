const VARIANT_CLASSES = {
  primary: "bg-blue-50 text-[#2160F5] border-blue-200/80",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  warning: "bg-amber-50 text-amber-700 border-amber-200/80",
  danger: "bg-rose-50 text-rose-700 border-rose-200/80",
  neutral: "bg-slate-100 text-slate-700 border-slate-200/80",
};

const STATUS_TO_VARIANT = {
  present: "success",
  reviewed: "success",
  graded: "success",
  completed: "success",
  low: "success",
  active: "success",
  read: "neutral",
  submitted: "primary",
  in_progress: "primary",
  stable: "primary",
  pending: "warning",
  "pending evaluation": "warning",
  late: "warning",
  "late submission": "warning",
  medium: "warning",
  unread: "warning",
  "not submitted": "neutral",
  absent: "danger",
  overdue: "danger",
  high: "danger",
};

export function StatusBadge({ label, variant, className = "" }) {
  const key = String(label || "").trim().toLowerCase();
  const resolvedVariant = variant || STATUS_TO_VARIANT[key] || "neutral";
  const styles = VARIANT_CLASSES[resolvedVariant] || VARIANT_CLASSES.neutral;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize whitespace-nowrap ${styles} ${className}`}
    >
      {label}
    </span>
  );
}

export default StatusBadge;