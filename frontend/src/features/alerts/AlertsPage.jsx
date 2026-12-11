import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import alertsService from "../../service/alertsService";
import pointageRulesService from "../../service/pointageRulesService";
import { connectAlertsWebSocket } from "../../service/alertsWebSocket";
import tokenService from "../../service/tokenService";
import useLanguage from "../../context/useLanguage";
import toast from "react-hot-toast";

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.detail ||
  error?.message ||
  fallback;

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(date);
};

const APP_TIMEZONE = "Indian/Antananarivo";

const formatClock = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: APP_TIMEZONE,
    }).format(date);
};

const formatRelative = (value) => {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return "—";
  const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
  const diffMin = Math.round((time - Date.now()) / 60_000);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  if (Math.abs(diffMin) < 1440) {
    return rtf.format(Math.round(diffMin / 60), "hour");
  }
  return rtf.format(Math.round(diffMin / 1440), "day");
};

// Champs structurés d'abord, regex sur le message en secours
const getAlertPeriodLabel = (alert) => {
  let start = alert.periodStart;
  let end = alert.periodEnd;
  if (!start || !end) {
    const match = String(alert.message ?? "").match(
      /(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s+et\s+(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/,
    );
    start = match?.[1];
    end = match?.[2];
  }
  const from = start ? formatClock(start) : null;
  const to = end ? formatClock(end) : null;
  return from && to ? `${from} – ${to}` : null;
};

const expectedPointagesSinceCreation = (rule, now = Date.now()) => {
  const start = Date.parse(rule.createdAt);
  const requiredCount = Number(rule.requiredCount);
  const periodMinutes = Number(rule.periodMinutes);
  const toleranceMinutes = Number(rule.toleranceMinutes ?? 0);

  if (
    !Number.isFinite(start) ||
    !Number.isInteger(requiredCount) ||
    requiredCount < 1 ||
    !Number.isInteger(periodMinutes) ||
    periodMinutes < 1 ||
    !Number.isFinite(toleranceMinutes) ||
    toleranceMinutes < 0
  ) {
    return null;
  }

  const periodMs = periodMinutes * 60_000;
  const elapsedMs = Math.max(
    0,
    now - start - toleranceMinutes * 60_000,
  );
  const completedPeriods = Math.floor(elapsedMs / periodMs);
  let expectedCount = completedPeriods * requiredCount;

  if (rule.mode === "DISTRIBUTED") {
    const remainingMs = elapsedMs % periodMs;
    for (let slot = 0; slot < requiredCount; slot += 1) {
      const slotEndMs = Math.floor(((slot + 1) * periodMs) / requiredCount);
      if (slotEndMs <= remainingMs) expectedCount += 1;
    }
  }

  return expectedCount;
};

const statusLabel = (status) => {
  if (status === "OPEN" || status === "PENDING") return "En attente";
  if (status === "ACKNOWLEDGED") return "Prise en compte";
  if (status === "RESOLVED") return "Résolue";
  if (status === "CANCELLED") return "Annulée";
  return status ?? "—";
};

const statusClass = (status) => {
  if (status === "OPEN" || status === "PENDING") {
    return "bg-amber-100 text-amber-800";
  }
  if (status === "ACKNOWLEDGED") return "bg-accent/15 text-secondary";
  if (status === "RESOLVED") return "bg-emerald-100 text-emerald-800";
  return "bg-gray-100 text-gray-700";
};

const alertStatusColors = {
  pending: "#f59e0b",
  acknowledged: "#0C9F8C",
  resolved: "#10b981",
  other: "#94a3b8",
};

const AlertsPage = () => {
  const { language, t } = useLanguage();
  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pointageRules, setPointageRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState("");
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [history, setHistory] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [resolveComment, setResolveComment] = useState("");
  const [selectedAlertIds, setSelectedAlertIds] = useState(() => new Set());
  const [bulkAction, setBulkAction] = useState(null);
  const [bulkComment, setBulkComment] = useState("");
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [alertsResponse, summaryResponse] = await Promise.all([
        alertsService.getAll(),
        alertsService.getSummary(),
      ]);
      if (!Array.isArray(alertsResponse)) {
        throw new Error(t("Le serveur n'a pas renvoyé une liste valide d'alertes."));
      }
      setAlerts(alertsResponse);
      setSummary(summaryResponse);
      setError("");
      return alertsResponse;
    } catch (requestError) {
      console.error("Erreur de chargement des alertes :", requestError);
      const message = getErrorMessage(
        requestError,
        t("Impossible de charger les alertes."),
      );
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [t]);

  const loadPointageRules = useCallback(async () => {
    setRulesLoading(true);
    try {
      const rulesResponse = await pointageRulesService.getAll();
      if (!Array.isArray(rulesResponse)) {
        throw new Error(
          t("Le serveur n'a pas renvoyé une liste valide de règles de pointage."),
        );
      }
      setPointageRules(rulesResponse);
      setRulesError("");
    } catch (requestError) {
      console.error("Erreur de chargement des règles de pointage :", requestError);
      setPointageRules([]);
      setRulesError(
        getErrorMessage(
          requestError,
          t("Impossible de charger les règles de pointage."),
        ),
      );
    } finally {
      setRulesLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    const refreshAlerts = () => {
      if (active) void loadData();
    };
    const refresh = () => {
      if (active) {
        refreshAlerts();
        void loadPointageRules();
      }
    };
    const disconnect = connectAlertsWebSocket({
      onAlertEvent: refreshAlerts,
      onAuthError: () => {
        tokenService.removeToken();
        window.location.replace("/signin");
      },
      onError: (webSocketError) => {
        console.error("Erreur WebSocket des alertes :", webSocketError);
      },
    });
    void Promise.resolve().then(() => {
      if (active) refresh();
    });
    const intervalId = window.setInterval(refresh, 60_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      disconnect();
    };
  }, [loadData, loadPointageRules]);

  const filteredAlerts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return alerts.filter((alert) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "PENDING"
          ? alert.status === "PENDING" || alert.status === "OPEN"
          : alert.status === statusFilter);
      const matchesSearch =
        !query ||
        [
          alert.message,
          alert.location?.name,
          alert.departmentName,
          alert.agent?.name,
        ].some((value) => String(value ?? "").toLowerCase().includes(query));
      const matchesDepartment =
        departmentFilter === "ALL" ||
        (departmentFilter === "NONE"
          ? alert.departmentId == null
          : String(alert.departmentId) === departmentFilter);
      return matchesStatus && matchesSearch && matchesDepartment;
    });
  }, [alerts, departmentFilter, search, statusFilter]);

  const departmentOptions = useMemo(() => {
    const departments = new Map();
    alerts.forEach((alert) => {
      if (alert.departmentId == null) return;
      departments.set(String(alert.departmentId), {
        id: String(alert.departmentId),
        name: alert.departmentName?.trim() || t("Département inconnu"),
      });
    });
    return [...departments.values()].sort((first, second) =>
      first.name.localeCompare(second.name, language === "en" ? "en" : "fr"),
    );
  }, [alerts, language, t]);

  const selectedAlerts = alerts.filter((alert) =>
    selectedAlertIds.has(String(alert.id)),
  );
  const allVisibleAlertsSelected =
    filteredAlerts.length > 0 &&
    filteredAlerts.every((alert) => selectedAlertIds.has(String(alert.id)));
  const someVisibleAlertsSelected = filteredAlerts.some((alert) =>
    selectedAlertIds.has(String(alert.id)),
  );
  const canResolveSelectedAlerts =
    selectedAlerts.length > 0 &&
    selectedAlerts.every(
      (alert) =>
        alert.status !== "CANCELLED" && alert.status !== "RESOLVED",
    );

  const toggleAlertSelection = (alertId) => {
    const id = String(alertId);
    setSelectedAlertIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleVisibleAlertSelection = (checked) => {
    setSelectedAlertIds((current) => {
      const next = new Set(current);
      filteredAlerts.forEach((alert) => {
        const id = String(alert.id);
        if (checked) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  };

  const openDetails = async (alert) => {
    setSelectedAlert(alert);
    setHistory([]);
    setResolveComment("");
    try {
      const entries = await alertsService.getHistory(alert.id);
      setHistory(Array.isArray(entries) ? entries : []);
    } catch (requestError) {
      console.error("Erreur de chargement de l'historique :", requestError);
      toast.error(
        getErrorMessage(
          requestError,
          t("Impossible de charger l'historique de cette alerte."),
        ),
      );
    }
  };

  const runAction = async (action, successMessage) => {
    if (!selectedAlert || actionLoading) return;
    setActionLoading(true);
    try {
      const updatedAlert = await action(selectedAlert.id);
      setSelectedAlert(updatedAlert);
      setAlerts((current) =>
        current.map((item) => (item.id === updatedAlert.id ? updatedAlert : item)),
      );
      setHistory(await alertsService.getHistory(updatedAlert.id));
      await loadData();
      toast.success(t(successMessage));
    } catch (requestError) {
      console.error("Erreur de mise à jour de l'alerte :", requestError);
      toast.error(
        getErrorMessage(requestError, t("Impossible de mettre à jour l'alerte.")),
      );
    } finally {
      setActionLoading(false);
    }
  };

  const acknowledge = () =>
    runAction(
      (id) => alertsService.acknowledge(id),
      "Alerte prise en compte.",
    );

  const resolve = () => {
    if (!resolveComment.trim()) {
      toast.error(t("Un commentaire est obligatoire pour résoudre l'alerte."));
      return;
    }
    runAction(
      (id) => alertsService.resolve(id, resolveComment.trim()),
      "Alerte résolue.",
    );
  };

  const openBulkAction = (action) => {
    setBulkComment("");
    setBulkAction(action);
  };

  const closeBulkAction = () => {
    if (bulkActionLoading) return;
    setBulkAction(null);
    setBulkComment("");
  };

  const confirmBulkAction = async () => {
    if (!bulkAction || selectedAlerts.length === 0 || bulkActionLoading) return;
    if (bulkAction === "resolve" && !bulkComment.trim()) {
      toast.error(t("Un commentaire est obligatoire pour résoudre l'alerte."));
      return;
    }
    if (bulkAction === "resolve" && !canResolveSelectedAlerts) {
      toast.error(
        t("La sélection contient des alertes déjà résolues ou annulées."),
      );
      return;
    }

    setBulkActionLoading(true);
    try {
      const results = await Promise.allSettled(
        selectedAlerts.map((alert) =>
          bulkAction === "delete"
            ? alertsService.delete(alert.id)
            : alertsService.resolve(alert.id, bulkComment.trim()),
        ),
      );
      const succeededIds = new Set(
        results.flatMap((result, index) =>
          result.status === "fulfilled"
            ? [String(selectedAlerts[index].id)]
            : [],
        ),
      );
      const failures = results.filter((result) => result.status === "rejected");

      setSelectedAlertIds(
        (current) =>
          new Set([...current].filter((id) => !succeededIds.has(id))),
      );
      await loadData();

      if (succeededIds.size > 0) {
        toast.success(
          bulkAction === "delete"
            ? t("Alertes annulées.")
            : t("Alertes résolues définitivement."),
        );
      }
      if (failures.length > 0) {
        const firstFailure = failures[0];
        toast.error(
          `${failures.length} ${t(
            failures.length === 1
              ? "alerte n'a pas pu être traitée."
              : "alertes n'ont pas pu être traitées.",
          )} ${getErrorMessage(
            firstFailure.reason,
            t("Une erreur est survenue."),
          )}`,
        );
      }

      setBulkAction(null);
      setBulkComment("");
    } finally {
      setBulkActionLoading(false);
    }
  };

  const closeDetails = () => {
    if (actionLoading) return;
    setSelectedAlert(null);
    setHistory([]);
    setResolveComment("");
  };

  const statusOptions = [
    ["ALL", "Toutes"],
    ["PENDING", "En attente"],
    ["ACKNOWLEDGED", "Prises en compte"],
    ["RESOLVED", "Résolues"],
    ["CANCELLED", "Annulées"],
  ];

  const formatCount = (value) =>
    Number(value ?? 0).toLocaleString(language === "en" ? "en-US" : "fr-FR");
  const summaryTotal = summary?.total;
  const categoryCounts = [
    {
      label: "En attente",
      value: summary?.pending ?? 0,
      color: alertStatusColors.pending,
    },
    {
      label: "Prises en compte",
      value: summary?.acknowledged ?? 0,
      color: alertStatusColors.acknowledged,
    },
    {
      label: "Résolues",
      value: summary?.resolved ?? 0,
      color: alertStatusColors.resolved,
    },
  ];
  const knownCategoryTotal = categoryCounts.reduce(
    (total, category) => total + category.value,
    0,
  );
  const otherCount = Math.max((summaryTotal ?? 0) - knownCategoryTotal, 0);
  const statusBreakdown = [
    ...categoryCounts,
    ...(otherCount > 0
      ? [
        {
          label: "Autres statuts",
          value: otherCount,
          color: alertStatusColors.other,
        },
      ]
      : []),
  ];
  const pieData = statusBreakdown.some((category) => category.value > 0)
    ? statusBreakdown.filter((category) => category.value > 0)
    : [{ label: "Aucune alerte", value: 1, color: "#e2e8f0" }];
  const pieTotal = statusBreakdown.reduce(
    (total, category) => total + category.value,
    0,
  );
  const cumulativeByRule = useMemo(() => {
    const totals = new Map(
      pointageRules.map((rule) => [
        String(rule.id),
        {
          rule,
          createdAt: Date.parse(rule.createdAt),
          expected: expectedPointagesSinceCreation(rule),
          missing: 0,
        },
      ]),
    );

    alerts.forEach((alert) => {
      if (alert.pointageRuleId == null) return;
      const total = totals.get(String(alert.pointageRuleId));
      const periodStart = Date.parse(alert.periodStart ?? alert.receivedAt);
      const missing = Number(alert.missingCount);
      if (
        !total ||
        !Number.isFinite(periodStart) ||
        periodStart < total.createdAt ||
        !Number.isFinite(missing) ||
        missing < 0
      ) {
        return;
      }
      total.missing += missing;
    });

    return totals;
  }, [alerts, pointageRules]);

  const cumulativeLabel = (alert) => {
    if (rulesLoading) return t("Chargement...");
    const total = cumulativeByRule.get(String(alert.pointageRuleId));
    if (!total || total.expected === null) return "—";
    return `${formatCount(total.missing)} / ${formatCount(total.expected)}`;
  };

  const formatRulePeriod = (periodMinutes) => {
    const minutes = Number(periodMinutes);
    if (!Number.isFinite(minutes) || minutes < 1) return "—";
    if (minutes % 1440 === 0) {
      const days = minutes / 1440;
      return `${days} ${t(days === 1 ? "jour" : "jours")}`;
    }
    if (minutes % 60 === 0) {
      const hours = minutes / 60;
      return `${hours} ${t(hours === 1 ? "heure" : "heures")}`;
    }
    return `${minutes} ${t("minutes")}`;
  };

  const ruleFrequencyLabel = (alert) => {
    if (rulesLoading) return t("Chargement...");
    const rule = cumulativeByRule.get(String(alert.pointageRuleId))?.rule;
    if (!rule) return "—";
    return `${formatCount(rule.requiredCount)} / ${formatRulePeriod(rule.periodMinutes)}`;
  };

  return (
    <div className="space-y-6">
      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(17rem,1fr)_minmax(17rem,1fr)]">
        <div className="min-w-0 rounded-xl bg-surface p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Répartition des alertes")}
          </h2>
          <div className="relative mx-auto mt-1 h-[190px] w-full max-w-[260px]">
            <div className="absolute inset-0" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={58}
                    outerRadius={83}
                    paddingAngle={pieTotal > 0 ? 2 : 0}
                    stroke="none"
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
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-text-secondary">
                {t("Total des alertes")}
              </span>
              <strong className="mt-1 text-2xl font-semibold text-text-primary">
                {summary === null ? "—" : formatCount(summaryTotal)}
              </strong>
            </div>
          </div>
          <ul
            className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2"
            aria-label={t("Légende des statuts d'alerte")}
          >
            {statusBreakdown.map((category) => (
              <li
                key={category.label}
                className="flex min-w-0 items-center gap-2 text-text-secondary"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
                <span className="min-w-0 flex-1 truncate">
                  {t(category.label)}
                </span>
                <span className="font-semibold text-text-primary">
                  {summary === null ? "—" : formatCount(category.value)}
                </span>
                <span className="w-9 text-right text-text-muted">
                  {summary === null || pieTotal === 0
                    ? "—"
                    : `${Math.round((category.value / pieTotal) * 100)}%`}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex min-w-0 flex-col rounded-xl bg-surface p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Emplacements avec des anomalies")}
          </h2>
          {summary?.locations?.length ? (
            <ul className="mt-3 max-h-80 divide-y divide-border overflow-y-auto pr-1">
              {summary.locations.map((location) => (
                <li
                  key={location.locationId}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-text-primary">
                      {location.locationName}
                    </p>
                    {location.departmentName && (
                      <p className="truncate text-sm text-text-secondary">
                        {location.departmentName}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                    {location.pendingAlerts} {t("en attente")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-text-secondary">
              {t("Aucun emplacement en anomalie.")}
            </p>
          )}
        </div>
        <div className="flex min-w-0 flex-col rounded-xl bg-surface p-5 shadow-sm">
          <h2 className="text-base font-semibold text-text-primary">
            {t("Dernières alertes générées")}
          </h2>
          {summary?.recentAlerts?.length ? (
            <ul className="mt-2 max-h-80 divide-y divide-border overflow-y-auto pr-1">
              {summary.recentAlerts.slice(0, 5).map((alert) => {
                const periodLabel = getAlertPeriodLabel(alert);
                const isMissedCheckin =
                  alert.source === "CHECKIN_MONITOR" || Boolean(periodLabel);

                return (
                  <li
                    key={alert.id}
                    title={alert.message}
                    className="flex items-center gap-3 py-3"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-red-500"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-text-primary">
                        {alert.location?.name ?? t("Emplacement inconnu")}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-text-secondary">
                        {isMissedCheckin
                          ? `${t("Ronde manquée")}${periodLabel ? ` · ${periodLabel}` : ""}`
                          : alert.message || t("Anomalie détectée")}
                      </p>
                    </div>
                    <time
                      dateTime={alert.receivedAt}
                      title={formatDateTime(alert.receivedAt)}
                      className="shrink-0 text-xs text-text-muted"
                    >
                      {formatRelative(alert.receivedAt)}
                    </time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-text-secondary">
              {t("Aucune alerte enregistrée.")}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-lg bg-surface p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center pb-3">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Gestion des alertes")}
          </h2>

        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <div className="w-full sm:w-72">
            <Input
              variant="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher une alerte..."
              aria-label={t("Rechercher une alerte...")}
              className="text-text-primary"
            />
          </div>
          <div className="w-full sm:w-56">
            <label htmlFor="alerts-department-filter" className="sr-only">
              {t("Filtrer par département")}
            </label>
            <select
              id="alerts-department-filter"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
              className="h-[46px] w-full rounded-lg border border-text-muted bg-surface px-4 py-3 text-sm text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="ALL">{t("Tous les départements")}</option>
              <option value="NONE">{t("Sans département")}</option>
              {departmentOptions.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("Filtrer par statut")}>
          {statusOptions.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              aria-pressed={statusFilter === value}
              className={`rounded-full px-3 py-1.5 text-sm ${statusFilter === value
                  ? "bg-primary text-white"
                  : "bg-gray-100 text-text-secondary hover:bg-gray-200"
                }`}
            >
              {t(label)}
            </button>
          ))}
        </div>
        {selectedAlerts.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-50 p-3">
            <p className="text-sm font-medium text-text-primary">
              {t("Sélection")} : {formatCount(selectedAlerts.length)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => openBulkAction("delete")}
                disabled={bulkActionLoading}
                aria-label={t("Supprimer la sélection")}
                title={t("Supprimer la sélection")}
                className="!border-red-200 !bg-red-50 !p-2.5 !text-red-600 hover:!bg-red-100 disabled:!opacity-50 sm:!px-4 sm:!py-3"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="m19 6-1 14H6L5 6" />
                  <path d="M10 11v5m4-5v5" />
                </svg>
                <span className="hidden sm:inline">
                  {t("Supprimer la sélection")}
                </span>
              </Button>
              <Button
                onClick={() => openBulkAction("resolve")}
                disabled={bulkActionLoading || !canResolveSelectedAlerts}
                aria-label={t("Résoudre définitivement")}
                className="!border-emerald-200 !bg-emerald-50 !p-2.5 !text-emerald-700 hover:!bg-emerald-100 disabled:!opacity-50 sm:!px-4 sm:!py-3"
                title={
                  canResolveSelectedAlerts
                    ? t("Résoudre définitivement")
                    : t("La sélection contient des alertes déjà résolues ou annulées.")
                }
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="m8 12 2.5 2.5L16 9" />
                </svg>
                <span className="hidden sm:inline">
                  {t("Résoudre définitivement")}
                </span>
              </Button>
              <Button
                variant="outline"
                onClick={() => setSelectedAlertIds(new Set())}
                disabled={bulkActionLoading}
                aria-label={t("Désélectionner")}
                title={t("Désélectionner")}
                className="!p-2.5 sm:!px-4 sm:!py-3"
              >
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="m18 6-12 12M6 6l12 12" />
                </svg>
                <span className="hidden sm:inline">{t("Désélectionner")}</span>
              </Button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        {rulesError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {rulesError}
          </p>
        )}
        {loading ? (
          <p className="py-8 text-sm text-text-secondary">{t("Chargement des alertes...")}</p>
        ) : filteredAlerts.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-text-secondary">
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allVisibleAlertsSelected}
                      ref={(checkbox) => {
                        if (checkbox) {
                          checkbox.indeterminate =
                            someVisibleAlertsSelected &&
                            !allVisibleAlertsSelected;
                        }
                      }}
                      onChange={(event) =>
                        toggleVisibleAlertSelection(event.target.checked)
                      }
                      aria-label={t("Sélectionner toutes les alertes affichées")}
                      className="h-4 w-4 cursor-pointer accent-primary"
                    />
                  </th>
                  <th className="px-3 py-3 font-medium">{t("Emplacement")}</th>
                  <th className="px-3 py-3 font-medium">{t("Anomalie")}</th>
                  <th className="px-3 py-3 font-medium">
                    {t("Manquants / attendus")}
                  </th>
                  <th className="px-3 py-3 font-medium">{t("Pointages / période")}</th>
                  <th className="px-3 py-3 font-medium">{t("Date")}</th>
                  <th className="px-3 py-3 font-medium">{t("Statut")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAlerts.map((alert) => (
                  <tr
                    key={alert.id}
                    tabIndex={0}
                    aria-label={`${t("Consulter")} : ${alert.location?.name ?? t("Emplacement inconnu")}`}
                    aria-haspopup="dialog"
                    onClick={() => openDetails(alert)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openDetails(alert);
                      }
                    }}
                    className="cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedAlertIds.has(String(alert.id))}
                        onChange={() => toggleAlertSelection(alert.id)}
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => event.stopPropagation()}
                        aria-label={`${t("Sélectionner l'alerte")} : ${alert.location?.name ?? t("Emplacement inconnu")}`}
                        className="h-4 w-4 cursor-pointer accent-primary"
                      />
                    </td>
                    <td className="px-3 py-3 font-medium text-text-primary">
                      {alert.location?.name ?? t("Emplacement inconnu")}
                    </td>
                    <td className="max-w-sm px-3 py-3 text-text-secondary">
                      <span className="line-clamp-2">
                        {alert.source === "CHECKIN_MONITOR"
                          ? t("Pointage manquant")
                          : alert.message || t("Anomalie détectée")}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-secondary">
                      {cumulativeLabel(alert)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-secondary">
                      {ruleFrequencyLabel(alert)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-secondary">
                      {formatDateTime(alert.receivedAt)}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(alert.status)}`}>
                        {t(statusLabel(alert.status))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-text-secondary">
            {t("Aucune alerte ne correspond à ces critères.")}
          </p>
        )}
      </section>

      <Modal
        isOpen={Boolean(selectedAlert)}
        onClose={closeDetails}
        title={t("Détail de l'alerte")}
        footer={
          <>
            <Button variant="outline" onClick={closeDetails} disabled={actionLoading}>
              {t("Fermer")}
            </Button>
            {selectedAlert &&
              (selectedAlert.status === "PENDING" || selectedAlert.status === "OPEN") && (
                <Button onClick={acknowledge} disabled={actionLoading}>
                  {t("Prendre en compte")}
                </Button>
              )}
          </>
        }
      >
        {selectedAlert && (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 text-sm">
            <p className="font-medium text-text-primary">{selectedAlert.message}</p>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div><dt className="text-text-secondary">{t("Emplacement")}</dt><dd className="font-medium">{selectedAlert.location?.name ?? "—"}</dd></div>
              <div><dt className="text-text-secondary">{t("Département")}</dt><dd className="font-medium">{selectedAlert.departmentName ?? "—"}</dd></div>
              <div><dt className="text-text-secondary">{t("Agent")}</dt><dd className="font-medium">{selectedAlert.agent?.name ?? "—"}</dd></div>
              <div><dt className="text-text-secondary">{t("Statut")}</dt><dd className="font-medium">{t(statusLabel(selectedAlert.status))}</dd></div>
              <div><dt className="text-text-secondary">{t("Pointages attendus")}</dt><dd className="font-medium">{selectedAlert.expectedCount ?? "—"}</dd></div>
              <div><dt className="text-text-secondary">{t("Pointages réalisés")}</dt><dd className="font-medium">{selectedAlert.actualCount ?? "—"}</dd></div>
              <div><dt className="text-text-secondary">{t("Pointages manquants")}</dt><dd className="font-medium">{selectedAlert.missingCount ?? "—"}</dd></div>
              <div><dt className="text-text-secondary">{t("Période")}</dt><dd className="font-medium">{formatDateTime(selectedAlert.periodStart)} – {formatDateTime(selectedAlert.periodEnd)}</dd></div>
              <div><dt className="text-text-secondary">{t("Générée le")}</dt><dd className="font-medium">{formatDateTime(selectedAlert.receivedAt)}</dd></div>
            </dl>

            {selectedAlert.status !== "RESOLVED" && selectedAlert.status !== "CANCELLED" && (
              <div className="space-y-2 border-t border-gray-100 pt-4">
                <label htmlFor="alert-resolution-comment" className="font-medium text-text-primary">
                  {t("Commentaire de résolution")}
                </label>
                <textarea
                  id="alert-resolution-comment"
                  value={resolveComment}
                  onChange={(event) => setResolveComment(event.target.value)}
                  maxLength={2000}
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-text-primary outline-none focus:border-primary"
                />
                <Button onClick={resolve} disabled={actionLoading}>
                  {actionLoading ? t("Enregistrement...") : t("Résoudre l'alerte")}
                </Button>
              </div>
            )}

            <div className="border-t border-gray-100 pt-4">
              <h3 className="font-semibold text-text-primary">{t("Historique")}</h3>
              {history.length ? (
                <ol className="mt-2 space-y-3">
                  {history.map((entry) => (
                    <li key={entry.id} className="border-l-2 border-primary pl-3">
                      <p className="font-medium">
                        {entry.previousStatus
                          ? `${t(statusLabel(entry.previousStatus))} → `
                          : ""}
                        {t(statusLabel(entry.newStatus))}
                      </p>
                      {entry.comment && <p className="text-text-secondary">{entry.comment}</p>}
                      <p className="text-xs text-text-muted">
                        {entry.changedBy ?? "SYSTEM"} · {formatDateTime(entry.changedAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-text-secondary">{t("Aucun historique disponible.")}</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(bulkAction)}
        onClose={closeBulkAction}
        title={
          bulkAction === "delete"
            ? t("Confirmer la suppression")
            : t("Confirmer la résolution définitive")
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={closeBulkAction}
              disabled={bulkActionLoading}
            >
              {t("Fermer")}
            </Button>
            <Button
              onClick={confirmBulkAction}
              disabled={
                bulkActionLoading ||
                selectedAlerts.length === 0 ||
                (bulkAction === "resolve" &&
                  (!bulkComment.trim() || !canResolveSelectedAlerts))
              }
            >
              {bulkActionLoading
                ? t("Enregistrement...")
                : bulkAction === "delete"
                  ? t("Supprimer la sélection")
                  : t("Résoudre définitivement")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>
            {formatCount(selectedAlerts.length)}{" "}
            {bulkAction === "delete"
              ? t(
                selectedAlerts.length === 1
                  ? "alerte sera annulée."
                  : "alertes seront annulées.",
              )
              : t(
                selectedAlerts.length === 1
                  ? "alerte sera résolue définitivement."
                  : "alertes seront résolues définitivement.",
              )}
          </p>
          {bulkAction === "delete" ? (
            <p className="text-sm text-text-secondary">
              {t("Elles resteront visibles dans l'historique avec le statut annulé.")}
            </p>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="bulk-alert-resolution-comment"
                className="font-medium text-text-primary"
              >
                {t("Commentaire de résolution")}
              </label>
              <textarea
                id="bulk-alert-resolution-comment"
                value={bulkComment}
                onChange={(event) => setBulkComment(event.target.value)}
                maxLength={2000}
                rows={3}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-text-primary outline-none focus:border-primary"
              />
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default AlertsPage;