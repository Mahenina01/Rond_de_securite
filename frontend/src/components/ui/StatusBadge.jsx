const toneStyles = {
  success: "bg-success/10 text-success ring-success/20",
  warning: "bg-amber-50 text-amber-700 ring-amber-600/20",
  danger: "bg-red-50 text-red-700 ring-red-600/20",
  info: "bg-accent-light text-accent-hover ring-accent/20",
  neutral: "bg-gray-100 text-gray-700 ring-gray-500/20",
};

export default function StatusBadge({ children, tone = "neutral" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
        toneStyles[tone] ?? toneStyles.neutral
      }`}
    >
      {children}
    </span>
  );
}
