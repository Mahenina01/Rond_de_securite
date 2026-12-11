import { useEffect, useState } from "react";
import Card from "../../../components/ui/Card";
import dashboardStatsService from "../../../service/dashboardStatsService";
import { connectDashboardStatsWebSocket } from "../../../service/dashboardStatsWebSocket";
import alertsService from "../../../service/alertsService";
import departementsService from "../../../service/departementsService";
import tokenService from "../../../service/tokenService";
import useLanguage from "../../../context/useLanguage";

const StatCard = () => {
  const { language, t } = useLanguage();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [alertTotal, setAlertTotal] = useState(null);
  const [alertError, setAlertError] = useState("");
  const [departmentTotal, setDepartmentTotal] = useState(null);
  const [departmentError, setDepartmentError] = useState("");

  useEffect(() => {
    let active = true;
    let receivedRealtimeStats = false;

    const disconnect = connectDashboardStatsWebSocket({
      onStatsReceived: (nextStats) => {
        if (active) {
          receivedRealtimeStats = true;
          setStats(nextStats);
          setError("");
        }
      },
      onAuthError: () => {
        tokenService.removeToken();
        window.location.replace("/signin");
      },
      onError: (webSocketError) => {
        console.error("Erreur WebSocket des statistiques :", webSocketError);
      },
    });

    dashboardStatsService
      .get()
      .then((response) => {
        if (active && !receivedRealtimeStats) {
          setStats(response);
          setError("");
        }
      })
      .catch((requestError) => {
        console.error("Impossible de charger les statistiques :", requestError);
        if (active && !receivedRealtimeStats) {
          setError("Impossible de charger les statistiques du tableau de bord.");
        }
      });

    return () => {
      active = false;
      disconnect();
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadAlertTotal = async () => {
      try {
        const summary = await alertsService.getSummary();
        if (
          !summary ||
          typeof summary.total !== "number" ||
          !Number.isFinite(summary.total) ||
          summary.total < 0
        ) {
          throw new Error(t("Le serveur n'a pas renvoyé un total d'alertes valide."));
        }

        if (active) {
          setAlertTotal(summary.total);
          setAlertError("");
        }
      } catch (requestError) {
        console.error("Impossible de charger le total des alertes :", requestError);
        if (active) {
          setAlertError(
            requestError?.response?.data?.message ||
              t("Impossible de charger le total des alertes."),
          );
        }
      }
    };

    void Promise.resolve().then(() => {
      if (active) void loadAlertTotal();
    });
    const intervalId = window.setInterval(() => {
      void loadAlertTotal();
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [t]);

  useEffect(() => {
    let active = true;

    const loadDepartmentTotal = async () => {
      try {
        const departments = await departementsService.getAll();
        if (!Array.isArray(departments)) {
          throw new Error(
            t("Le serveur n'a pas renvoyé un total de départements valide."),
          );
        }

        if (active) {
          setDepartmentTotal(departments.length);
          setDepartmentError("");
        }
      } catch (requestError) {
        console.error(
          "Impossible de charger le total des départements :",
          requestError,
        );
        if (active) {
          setDepartmentError(
            requestError?.response?.data?.message ||
              t("Impossible de charger le nombre total de départements."),
          );
        }
      }
    };

    void Promise.resolve().then(() => {
      if (active) void loadDepartmentTotal();
    });
    const intervalId = window.setInterval(() => {
      void loadDepartmentTotal();
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [t]);

  const value = (count) =>
    typeof count === "number"
      ? count.toLocaleString(language === "en" ? "en-US" : "fr-FR")
      : "—";

  return (
    <>
      {error && <p className="text-sm text-red-600">{t(error)}</p>}
      {alertError && <p role="alert" className="text-sm text-red-600">{t(alertError)}</p>}
      {departmentError && (
        <p role="alert" className="text-sm text-red-600">
          {t(departmentError)}
        </p>
      )}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          variant="alert_total"
          valueCount={value(alertTotal)}
        />
        <Card
          variant="ronde_confirm"
          valueCount={value(stats?.confirmedRoundsToday)}
          evolution={stats?.roundsChangePercent}
        />
        <Card
          variant="device_actif_count"
          valueCount={value(stats?.activeDevices)}
          evolution={stats?.activeDevicesChangePercent}
        />
        <Card
          variant="departement_total"
          valueCount={value(departmentTotal)}
        />

      </div>
    </>
  );
};

export default StatCard;
