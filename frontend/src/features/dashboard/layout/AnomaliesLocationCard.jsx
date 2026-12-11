import { useEffect, useState } from "react";
import { Link } from "react-router";
import useLanguage from "../../../context/useLanguage";
import alertsService from "../../../service/alertsService";

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.detail ||
  error?.message ||
  fallback;

const AnomaliesLocationCard = () => {
  const { t } = useLanguage();
  const [locations, setLocations] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadLocations = async () => {
      try {
        const summary = await alertsService.getSummary();
        if (!Array.isArray(summary?.locations)) {
          throw new Error(
            t("Le serveur n'a pas renvoyé la liste des emplacements en anomalie."),
          );
        }

        if (active) {
          setLocations(summary.locations);
          setError("");
        }
      } catch (requestError) {
        console.error(
          "Erreur de chargement des emplacements en anomalie :",
          requestError,
        );
        if (active) {
          setError(
            getErrorMessage(
              requestError,
              t("Impossible de charger les emplacements en anomalie."),
            ),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const intervalId = window.setInterval(() => {
      void loadLocations();
    }, 60_000);

    void loadLocations();

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [t]);

  return (
    <aside
      className="flex min-w-0 flex-1 flex-col rounded-xl bg-surface p-5 shadow-sm"
      aria-busy={loading}
      aria-labelledby="dashboard-location-anomalies-title"
    >
      <h2
        id="dashboard-location-anomalies-title"
        className="text-lg font-semibold text-text-primary"
      >
        {t("Emplacements avec des anomalies")}
      </h2>

      {loading && (
        <p role="status" className="mt-4 text-sm text-text-secondary">
          {t("Chargement...")}
        </p>
      )}
      {!loading && error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}
      {!loading && !error && locations.length === 0 && (
        <p className="mt-4 text-sm text-text-secondary">
          {t("Aucun emplacement en anomalie.")}
        </p>
      )}

      {!loading && !error && locations.length > 0 && (
        <ul className="mt-3 divide-y divide-border">
          {locations.slice(0, 6).map((location) => (
            <li
              key={location.locationId}
              className="flex items-start justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-text-primary">
                  {location.locationName}
                </p>
                {location.departmentName && (
                  <p className="mt-0.5 truncate text-xs text-text-secondary">
                    {location.departmentName}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                {location.pendingAlerts} {t("En attente")}
              </span>
            </li>
          ))}
        </ul>
      )}

      <Link
        to="/alertes"
        className="group mt-auto inline-flex min-h-11 items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {t("Voir les alertes")}
        <svg
          aria-hidden="true"
          className="h-4 w-4 transition-transform group-hover:translate-x-1"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7 17 17 7" />
          <path d="M7 7h10v10" />
        </svg>
      </Link>
    </aside>
  );
};

export default AnomaliesLocationCard;
