const ACCENT_MAP = {
  blue: "bg-blue-50 text-[#2160F5]",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
  indigo: "bg-indigo-50 text-indigo-600",
};

export function StatCard({
  icon: Icon,
  label,
  value,
  subtext,
  accent = "blue",
  onClick,
}) {
  const iconClasses = ACCENT_MAP[accent] || ACCENT_MAP.blue;
  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`w-full rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-xs transition ${
        onClick
          ? "cursor-pointer hover:border-blue-200 hover:shadow-md"
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        {Icon ? (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClasses}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      {subtext ? (
        <p className="mt-3 text-xs font-medium text-slate-500">{subtext}</p>
      ) : null}
    </Wrapper>
  );
}

export default StatCard;