import useLanguage from "../../context/useLanguage";

export default function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className = "",
}) {
  const { t } = useLanguage();

  return (
    <header
      className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-text-secondary">
            {t(eyebrow)}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
          {t(title)}
        </h1>
        {description && (
          <p className="mt-1 max-w-3xl text-sm leading-6 text-text-secondary">
            {t(description)}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  );
}
