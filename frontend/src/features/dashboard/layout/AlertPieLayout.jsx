import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import alertsService from "../../../service/alertsService";
import { connectAlertsWebSocket } from "../../../service/alertsWebSocket";
import tokenService from "../../../service/tokenService";
import useLanguage from "../../../context/useLanguage";

const alertStatusColors = {
  pending: "#f59e0b",
  acknowledged: "#0C9F8C",
  resolved: "#10b981",
  other: "#94a3b8",
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.detail ||
  error?.message ||
  fallback;

const toCount = (value) => {
  const count = Number(value);
  return Number.isFinite(count) && count >= 0 ? count : 0;
};

const AlertLayout = () => {
  const { language, t } = useLanguage();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(false);
  const requestSequenceRef = useRef(0);

  const formatCount = useCallback(
    (value) =>
      toCount(value).toLocaleString(language === "en" ? "en-US" : "fr-FR"),
    [language],
  );
  const formatPercentage = useCallback(
    (value) =>
      `${value.toLocaleString(language === "en" ? "en-US" : "fr-FR", {
        maximumFractionDigits: 1,
      })}%`,
    [language],
  );

  const loadSummary = useCallback(async () => {
    const requestId = ++requestSequenceRef.current;

    try {
      const response = await alertsService.getSummary();
      const requiredCounts = ["total", "pending", "acknowledged", "resolved"];
      if (
        !response ||
        requiredCounts.some(
          (key) =>
            typeof response[key] !== "number" ||
            !Number.isFinite(response[key]) ||
            response[key] < 0,
        )
      ) {
        throw new Error(t("Le serveur n'a pas renvoyé une synthèse valide des alertes."));
      }

      if (mountedRef.current && requestId === requestSequenceRef.current) {
        setSummary(response);
        setError("");
      }
    } catch (requestError) {
      console.error("Erreur de chargement des statistiques des alertes :", requestError);
      if (mountedRef.current && requestId === requestSequenceRef.current) {
        setError(
          getErrorMessage(
            requestError,
            t("Impossible de charger la synthèse des alertes."),
          ),
        );
      }
    } finally {
      if (mountedRef.current && requestId === requestSequenceRef.current) {
        setLoading(false);
      }
    }
  }, [t]);

  useEffect(() => {
    mountedRef.current = true;
    const disconnect = connectAlertsWebSocket({
      onAlertEvent: () => {
        void Promise.resolve().then(() => {
          if (mountedRef.current) void loadSummary();
        });
      },
      onAuthError: () => {
        tokenService.removeToken();
        window.location.replace("/signin");
      },
      onError: (webSocketError) => {
        console.error("Erreur WebSocket des alertes :", webSocketError);
      },
    });
    const intervalId = window.setInterval(() => {
      void Promise.resolve().then(() => {
        if (mountedRef.current) void loadSummary();
      });
    }, 60_000);

    void Promise.resolve().then(() => {
      if (mountedRef.current) void loadSummary();
    });

    return () => {
      mountedRef.current = false;
      window.clearInterval(intervalId);
      disconnect();
    };
  }, [loadSummary]);

  const statusBreakdown = useMemo(() => {
    const total = toCount(summary?.total);
    const categories = [
      {
        label: "En attente",
        value: toCount(summary?.pending),
        color: alertStatusColors.pending,
      },
      {
        label: "Prises en compte",
        value: toCount(summary?.acknowledged),
        color: alertStatusColors.acknowledged,
      },
      {
        label: "Résolues",
        value: toCount(summary?.resolved),
        color: alertStatusColors.resolved,
      },
    ];
    const knownTotal = categories.reduce(
      (count, category) => count + category.value,
      0,
    );
    const otherCount = Math.max(total - knownTotal, 0);

    if (otherCount > 0) {
      categories.push({
        label: "Autres statuts",
        value: otherCount,
        color: alertStatusColors.other,
      });
    }

    return categories;
  }, [summary]);

  const pieData = statusBreakdown.some((category) => category.value > 0)
    ? statusBreakdown.filter((category) => category.value > 0)
    : [{ label: "Aucune alerte", value: 1, color: "#e2e8f0" }];
  const pieTotal = statusBreakdown.reduce(
    (count, category) => count + category.value,
    0,
  );
  const renderPieLabel = ({
    cx,
    cy,
    midAngle,
    innerRadius,
    outerRadius,
    percent,
    payload,
  }) => {
    if (pieTotal === 0 || percent === 0) return null;

    const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
    const angle = (-midAngle * Math.PI) / 180;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);

    return (
      <text
        x={x}
        y={y}
        fill={
          payload.label === "En attente"
            ? "rgb(var(--color-text-primary))"
            : "#ffffff"
        }
        textAnchor="middle"
        dominantBaseline="central"
        className="text-[10px] font-semibold"
      >
        {formatPercentage(percent * 100)}
      </text>
    );
  };

  return (
    <section
      className="flex min-h-[320px] w-full min-w-0 flex-1 flex-col gap-3 rounded-xl bg-surface p-4 shadow-sm"
      aria-busy={loading}
      aria-labelledby="dashboard-alert-summary-title"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2
            id="dashboard-alert-summary-title"
            className="text-lg font-semibold text-text-primary"
          >
            {t("Répartition des alertes")}
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {t("Statistiques actualisées automatiquement.")}
          </p>
        </div>
        {loading && (
          <span role="status" className="shrink-0 text-xs text-text-secondary">
            {t("Chargement...")}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}

      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] items-center gap-2">
        <div className="h-[220px] min-w-0" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                dataKey="value"
                nameKey="label"
                innerRadius="56%"
                outerRadius="88%"
                paddingAngle={pieTotal > 0 ? 2 : 0}
                stroke="none"
                label={renderPieLabel}
                isAnimationActive={false}
              >
                {pieData.map((item) => (
                  <Cell key={item.label} fill={item.color} />
                ))}
              </Pie>
              {pieTotal > 0 && (
                <Tooltip
                  formatter={(value, name) => [
                    formatCount(value),
                    t(String(name)),
                  ]}
                  contentStyle={{
                    borderRadius: 8,
                    border: "1px solid rgb(var(--color-border))",
                    backgroundColor: "rgb(var(--color-surface))",
                    color: "rgb(var(--color-text-primary))",
                  }}
                />
              )}
            </PieChart>
          </ResponsiveContainer>
        </div>

        <ul
          className="grid min-w-0 gap-y-3 text-xs"
          aria-label={t("Légende des statuts d'alerte")}
        >
          {statusBreakdown.map((category) => (
            <li key={category.label} className="flex min-w-0 items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-0.5 h-3 w-3 shrink-0 rounded-sm"
                style={{ backgroundColor: category.color }}
              />
              <span className="min-w-0">
                <span className="block truncate text-text-secondary">
                  {t(category.label)}
                </span>
                <span className="mt-0.5 block font-semibold text-text-primary">
                  {summary === null
                    ? "—"
                    : `${formatCount(category.value)} (${pieTotal === 0 ? "—" : formatPercentage((category.value / pieTotal) * 100)})`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default AlertLayout;
