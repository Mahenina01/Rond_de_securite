import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/layout/PageHeader";
import alertsService from "../../service/alertsService";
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
  if (status === "ACKNOWLEDGED") return "bg-blue-100 text-blue-800";
  if (status === "RESOLVED") return "bg-emerald-100 text-emerald-800";
  return "bg-gray-100 text-gray-700";
};

const alertStatusColors = {
  pending: "#f59e0b",
  acknowledged: "#3b82f6",
  resolved: "#10b981",
  other: "#94a3b8",
};

const AlertsPage = () => {
  const { language, t } = useLanguage();
  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [history, setHistory] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [resolveComment, setResolveComment] = useState("");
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

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) void loadData();
    };
    const disconnect = connectAlertsWebSocket({
      onAlertEvent: refresh,
      onAuthError: () => {
        tokenService.removeToken();
        window.location.replace("/signin");
      },
      onError: (webSocketError) => {
        console.error("Erreur WebSocket des alertes :", webSocketError);
      },
    });
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    const intervalId = window.setInterval(refresh, 60_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      disconnect();
    };
  }, [loadData]);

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
      return matchesStatus && matchesSearch;
    });
  }, [alerts, search, statusFilter]);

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
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord des alertes"
        description="Suivez les anomalies de pointage et leur état de traitement."
      />
      <section className="grid gap-5 rounded-xl border border-border bg-surface p-5 shadow-sm xl:grid-cols-[minmax(0,1.7fr)_minmax(19rem,1fr)]">
        <div className="flex min-h-[220px] flex-col">
          <h2 className="mb-4 text-lg font-semibold text-text-primary">
            {t("Synthèse des alertes")}
          </h2>
          <article className="flex flex-1 flex-col justify-center rounded-lg border border-border bg-slate-50 p-5 dark:bg-slate-800">
            <p className="text-sm font-medium text-text-secondary">
              {t("Total des alertes")}
            </p>
            <p
              className="mt-2 text-4xl font-semibold tracking-tight text-text-primary"
              aria-live="polite"
            >
              {summary === null ? "—" : formatCount(summaryTotal)}
            </p>
          </article>
        </div>

        <div className="min-w-0 rounded-lg border border-border p-4">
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
            className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs"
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
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Emplacements avec des anomalies")}
          </h2>
          {summary?.locations?.length ? (
            <ul className="mt-3 divide-y divide-gray-100">
              {summary.locations.map((location) => (
                <li
                  key={location.locationId}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-text-primary">
                      {location.locationName}
                    </p>
                    {location.departmentName && (
                      <p className="text-sm text-text-secondary">
                        {location.departmentName}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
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

        <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Dernières alertes générées")}
          </h2>
          {summary?.recentAlerts?.length ? (
            <ul className="mt-3 space-y-3">
              {summary.recentAlerts.slice(0, 5).map((alert) => (
                <li key={alert.id} className="border-b border-gray-100 pb-3 last:border-0">
                  <p className="text-sm font-medium text-text-primary">
                    {alert.location?.name ?? t("Emplacement inconnu")}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-text-secondary">
                    {alert.message}
                  </p>
                  <time className="mt-1 block text-xs text-text-muted">
                    {formatDateTime(alert.receivedAt)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-text-secondary">
              {t("Aucune alerte enregistrée.")}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-lg bg-surface p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Gestion des alertes")}
          </h2>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Rechercher une alerte...")}
            aria-label={t("Rechercher une alerte...")}
            className="rounded-lg border border-text-muted bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-primary sm:w-72"
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("Filtrer par statut")}>
          {statusOptions.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              aria-pressed={statusFilter === value}
              className={`rounded-full px-3 py-1.5 text-sm ${
                statusFilter === value
                  ? "bg-primary text-white"
                  : "bg-gray-100 text-text-secondary hover:bg-gray-200"
              }`}
            >
              {t(label)}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        {loading ? (
          <p className="py-8 text-sm text-text-secondary">{t("Chargement des alertes...")}</p>
        ) : filteredAlerts.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-text-secondary">
                  <th className="px-3 py-3 font-medium">{t("Emplacement")}</th>
                  <th className="px-3 py-3 font-medium">{t("Anomalie")}</th>
                  <th className="px-3 py-3 font-medium">{t("Date")}</th>
                  <th className="px-3 py-3 font-medium">{t("Statut")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAlerts.map((alert) => (
                  <tr key={alert.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-3 py-3 font-medium text-text-primary">
                      {alert.location?.name ?? t("Emplacement inconnu")}
                    </td>
                    <td className="max-w-sm px-3 py-3 text-text-secondary">
                      <span className="line-clamp-2">{alert.message}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-secondary">
                      {formatDateTime(alert.receivedAt)}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(alert.status)}`}>
                        {t(statusLabel(alert.status))}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(alert)}
                        className="font-medium text-primary hover:underline"
                      >
                        {t("Consulter")}
                      </button>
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
    </div>
  );
};

export default AlertsPage;
