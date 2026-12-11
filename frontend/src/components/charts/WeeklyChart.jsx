import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import weeklyPassagesService from "../../service/weeklyPassagesService";
import { connectWeeklyPassagesWebSocket } from "../../service/weeklyPassagesWebSocket";
import tokenService from "../../service/tokenService";
import useLanguage from "../../context/useLanguage";

const BAR_PATTERN_ID = "weekly-passage-bar-pattern";
const PRIMARY_COLOR = "#0C9F8C";
const SECONDARY_COLOR = "rgb(var(--color-text-secondary))";

export default function WeeklyChart() {
  const { language, t } = useLanguage();
  const [data, setData] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let receivedRealtimeData = false;

    const disconnect = connectWeeklyPassagesWebSocket({
      onWeeklyPassagesReceived: (passages) => {
        if (active && Array.isArray(passages)) {
          receivedRealtimeData = true;
          setData(passages);
          setError("");
          setLoading(false);
        }
      },
      onAuthError: () => {
        tokenService.removeToken();
        window.location.replace("/signin");
      },
      onError: (webSocketError) => {
        console.error(
          "Erreur WebSocket des passages hebdomadaires :",
          webSocketError,
        );
      },
    });

    weeklyPassagesService
      .getAll()
      .then((passages) => {
        if (!active || receivedRealtimeData) return;
        if (!Array.isArray(passages)) {
          throw new Error(t("Le serveur n'a pas renvoyé les statistiques hebdomadaires."));
        }
        setData(passages);
        setError("");
      })
      .catch((requestError) => {
        console.error(
          "Impossible de charger les passages hebdomadaires :",
          requestError,
        );
        if (active && !receivedRealtimeData) {
          setError(
            requestError?.message ||
              t("Impossible de charger les passages confirmés."),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      disconnect();
    };
  }, [t]);

  const chartData = useMemo(
    () =>
      data.map((item) => ({
        ...item,
        value: Number(item.value) || 0,
      })),
    [data],
  );
  const latest = chartData.at(-1);
  const previous = chartData.at(-2);
  const latestValue = latest?.value ?? 0;
  const previousValue = previous?.value ?? 0;
  const changePercent =
    previousValue > 0
      ? ((latestValue - previousValue) / previousValue) * 100
      : null;
  const formattedChange =
    changePercent === null
      ? null
      : `${changePercent > 0 ? "+" : ""}${changePercent.toLocaleString(
          language === "en" ? "en-US" : "fr-FR",
          { maximumFractionDigits: 1, minimumFractionDigits: 1 },
        )}%`;

  const locale = language === "en" ? "en-US" : "fr-FR";
  const formatDay = (day) => {
    if (/^Aujourd'hui$/i.test(String(day ?? ""))) {
      return t("Aujourd'hui").toLocaleUpperCase(locale);
    }

    const point = chartData.find((item) => item.day === day);
    if (point?.date) {
      return new Intl.DateTimeFormat(locale, {
        weekday: "short",
        timeZone: "UTC",
      })
        .format(new Date(`${point.date}T12:00:00Z`))
        .replace(/\.$/, "")
        .toLocaleUpperCase(locale);
    }

    return String(day ?? "").toLocaleUpperCase(locale);
  };

  return (
    <div className="w-full">
      <div className="mb-2 flex min-h-7 items-center justify-between gap-3">
        <p className="text-xs font-medium text-secondary">
          {latest
            ? `${t("Aujourd'hui")} : ${latestValue.toLocaleString(locale)} ${t("Passages")}`
            : t("7 derniers jours")}
        </p>
        {formattedChange !== null && (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              changePercent >= 0
                ? "bg-primary/10 text-primary"
                : "bg-secondary/10 text-secondary"
            }`}
          >
            {formattedChange} {t("vs hier")}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {t(error)}
        </p>
      )}

      {loading ? (
        <div
          className="h-64 animate-pulse rounded-lg bg-background"
          role="status"
          aria-label={t("Chargement des statistiques hebdomadaires")}
        />
      ) : chartData.length === 0 ? (
        <p className="flex h-64 items-center justify-center text-sm text-text-secondary">
          {t("Aucune statistique disponible pour cette période.")}
        </p>
      ) : (
        <div
          className="h-64 w-full"
          role="img"
          aria-label={t("Évolution sur les 7 derniers jours")}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 14, right: 8, left: -20, bottom: 0 }}
              barCategoryGap="35%"
            >
              <defs>
                <pattern
                  id={BAR_PATTERN_ID}
                  width="7"
                  height="7"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect
                    width="7"
                    height="7"
                    fill={SECONDARY_COLOR}
                    fillOpacity="0.14"
                  />
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="7"
                    stroke={SECONDARY_COLOR}
                    strokeOpacity="0.55"
                    strokeWidth="2"
                  />
                </pattern>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke={SECONDARY_COLOR}
                strokeOpacity={0.2}
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: SECONDARY_COLOR,
                  fontSize: 11,
                  fontWeight: 600,
                }}
                tickFormatter={formatDay}
                dy={8}
              />
              <YAxis
                domain={[0, "auto"]}
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: SECONDARY_COLOR,
                  fontSize: 11,
                }}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: SECONDARY_COLOR, fillOpacity: 0.08 }}
                formatter={(value) => [
                  Number(value).toLocaleString(
                    locale,
                  ),
                  t("Passages"),
                ]}
                labelFormatter={(label) => formatDay(label)}
                contentStyle={{
                  borderRadius: 8,
                  border: "1px solid rgb(var(--color-border))",
                  backgroundColor: "rgb(var(--color-surface))",
                  color: "rgb(var(--color-text-primary))",
                }}
              />
              <Bar
                dataKey="value"
                radius={[14, 14, 14, 14]}
                maxBarSize={44}
                isAnimationActive={false}
              >
                {chartData.map((item, index) => (
                  <Cell
                    key={item.date ?? item.day ?? index}
                    fill={
                      index === chartData.length - 1
                        ? PRIMARY_COLOR
                        : `url(#${BAR_PATTERN_ID})`
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
