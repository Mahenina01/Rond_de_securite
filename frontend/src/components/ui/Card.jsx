import cardTextVariant from "../../constants/cardText";
import useLanguage from "../../context/useLanguage";
import { Link } from "react-router";

const Card = ({
  variant = "ronde_confirm",
  valueCount = "-----",
  evolution = null,
}) => {
  const config = cardTextVariant[variant];
  const { t } = useLanguage();

  if (!config) return null;

  const Icon = config.icon;
  const hasEvolution = typeof evolution === "number" && Number.isFinite(evolution);
  const formattedEvolution = hasEvolution
    ? `${evolution > 0 ? "+" : ""}${evolution.toFixed(1)}%`
    : "—";

  if (variant === "alert_total") {
    return (
      <Link
        to="/alertes"
        aria-label={`${t(config.text)} : ${valueCount}. ${t("Voir les alertes")}`}
        className="group relative isolate flex min-h-[176px] flex-col overflow-hidden rounded-[20px] bg-gradient-to-br from-secondary via-primary to-accent p-5 text-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-sans text-sm font-medium text-white/90">
            {t(config.text)}
          </h2>
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm transition-transform group-hover:rotate-45"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M7 17 17 7M7 7h10v10" />
            </svg>
          </span>
        </div>

        <p className="mt-3 text-5xl font-black leading-none tracking-tight">
          {valueCount}
        </p>

        <div className="mt-auto flex items-center gap-2 pt-5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary/25 text-white">
            <Icon aria-hidden="true" className="h-4 w-4" />
          </span>
          <span className="text-xs font-medium text-white/90">
            {t("Mise à jour automatique")}
          </span>
        </div>
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-[20px] border border-border/70 bg-surface p-5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex flex-row items-center justify-between gap-2">
        <h2 className="font-sans font-semibold text-text-primary">
          {t(config.text)}
        </h2>

        <Icon className={`h-10 w-10 shrink-0 ${config.color}`} />
      </div>

      <p className="flex flex-1 items-center text-4xl font-black">
        {valueCount}
      </p>

      <p className="text-sm text-text-secondary">
        {config.subtitle ? (
          t(config.subtitle)
        ) : (
          <>
            <span
              className={
                hasEvolution && evolution < 0 ? "text-red-600" : "text-success"
              }
            >
              {formattedEvolution}
            </span>{" "}
            {t("vs hier")}
          </>
        )}
      </p>
    </div>
  );
};

export default Card;
