import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import Delete from "../../assets/icons/delete.svg?react";
import Button from "../../components/ui/Button";
import DataTable from "../../components/ui/DataTable";
import PageHeader from "../../components/layout/PageHeader";
import departementsService from "../../service/departementsService";
import locationsService from "../../service/locationsService";
import useLanguage from "../../context/useLanguage";
import toast from "react-hot-toast";

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.detail ||
  error?.message ||
  fallback;

const getResponseList = (response) => {
  const data = response?.data ?? response;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.content)) return data.content;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.content)) return data.data.content;

  return null;
};

const DepartementDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [departement, setDepartement] = useState(null);
  const [locations, setLocations] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLocationIds, setSelectedLocationIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [removingLocationId, setRemovingLocationId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const [departmentResponse, locationsResponse] = await Promise.all([
          departementsService.getById(id),
          locationsService.getAll(),
        ]);
        const locationsList = getResponseList(locationsResponse);

        if (!departmentResponse || !locationsList) {
          throw new Error(t("Le serveur n'a pas renvoyé une liste valide."));
        }

        if (!cancelled) {
          setDepartement(departmentResponse);
          setLocations(locationsList);
        }
      } catch (error) {
        if (!cancelled) {
          console.error(t("Erreur de chargement du département :"), error);
          toast.error(
            getErrorMessage(error, t("Impossible de charger ce département.")),
          );
          setDepartement(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  const assignedLocationIds = useMemo(
    () => new Set((departement?.locations ?? []).map((location) => location.id)),
    [departement],
  );

  const filteredLocations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return locations.filter(
      (location) =>
        !assignedLocationIds.has(location.id) &&
        [location.checkpointCode, location.name, location.deviceCode].some(
          (value) => String(value ?? "").toLowerCase().includes(query),
        ),
    );
  }, [assignedLocationIds, locations, searchQuery]);

  const handleAddLocations = async () => {
    if (!selectedLocationIds.size || loadingLocations) return;
    setLoadingLocations(true);

    try {
      const updated = await departementsService.addLocations(id, [
        ...selectedLocationIds,
      ]);
      setDepartement(updated);
      setSelectedLocationIds(new Set());
      toast.success(t("Points de contrôle ajoutés avec succès."));
    } catch (error) {
      console.error(t("Erreur d'ajout des points de contrôle :"), error);
      toast.error(
        getErrorMessage(error, t("Impossible d'ajouter les points de contrôle.")),
      );
    } finally {
      setLoadingLocations(false);
    }
  };

  const handleRemoveLocation = async (location) => {
    if (removingLocationId !== null) return;
    setRemovingLocationId(location.id);

    try {
      const updated = await departementsService.removeLocation(id, location.id);
      setDepartement(updated);
      toast.success(t("Point de contrôle retiré du département."));
    } catch (error) {
      console.error(t("Erreur de retrait du point de contrôle :"), error);
      toast.error(
        getErrorMessage(error, t("Impossible de retirer ce point de contrôle.")),
      );
    } finally {
      setRemovingLocationId(null);
    }
  };

  const columns = [
    { header: t("Code du point"), accessor: "checkpointCode" },
    { header: t("Nom du point de contrôle"), accessor: "name" },
    {
      header: t("Appareil associé"),
      render: (row) => row.deviceCode || t("Non attribué"),
    },
    {
      header: t("Statut"),
      render: (row) => (
        <span
          className={
            row.isActive
              ? "text-sm font-medium text-success"
              : "text-sm font-medium text-danger"
          }
        >
          {row.isActive ? t("Actif") : t("Inactif")}
        </span>
      ),
    },
    {
      header: t("Actions"),
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => handleRemoveLocation(row)}
          disabled={removingLocationId !== null}
          className="inline-flex items-center gap-2 text-sm font-medium text-danger hover:text-red-700 disabled:opacity-50"
          aria-label={`${t("Retirer du département")} ${row.name}`}
        >
          <Delete className="h-4 w-4" />
          {t("Retirer du département")}
        </button>
      ),
    },
  ];

  if (loading) {
    return (
      <p className="rounded-lg bg-surface p-6 text-sm text-text-secondary">
        {t("Chargement des détails...")}
      </p>
    );
  }

  if (!departement) {
    return (
      <div className="space-y-4 rounded-lg bg-surface p-6">
        <p className="text-sm text-text-secondary">
          {t("Département introuvable.")}
        </p>
        <Button variant="outline" onClick={() => navigate("/departements")}>
          {t("Retour aux départements")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-5 shadow-sm">
      <PageHeader
        title={departement.nom}
        description={departement.lieu}
        actions={
          <Button variant="outline" onClick={() => navigate("/departements")}>
            {t("Retour aux départements")}
          </Button>
        }
      />

      <section className="grid gap-4 rounded-lg border border-gray-200 p-4 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold uppercase text-text-secondary">
            {t("Statut")}
          </h2>
          <p className="mt-1 text-sm font-medium text-text-primary">
            {departement.isActive ? t("Actif") : t("Inactif")}
          </p>
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase text-text-secondary">
            {t("Nombre de points de contrôle")}
          </h2>
          <p className="mt-1 text-sm font-medium text-text-primary">
            {departement.locationCount ?? departement.locations.length}
          </p>
        </div>
        <div className="sm:col-span-2">
          <h2 className="text-xs font-semibold uppercase text-text-secondary">
            {t("Description")}
          </h2>
          <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">
            {departement.description || "—"}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text-primary">
          {t("Points de contrôle associés")} (
          {departement.locationCount ?? departement.locations.length})
        </h2>
        {departement.locations.length ? (
          <DataTable columns={columns} data={departement.locations} />
        ) : (
          <p className="py-4 text-sm text-text-secondary">
            {t("Aucun point de contrôle associé.")}
          </p>
        )}
      </section>

      <section className="space-y-4 rounded-lg border border-gray-200 p-4">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">
            {t("Ajouter des points de contrôle")}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("Les points sélectionnés seront déplacés de leur département actuel.")}
          </p>
        </div>
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder={t("Rechercher un point de contrôle...")}
          aria-label={t("Rechercher un point de contrôle...")}
          className="w-full rounded-lg border border-text-muted bg-surface px-3 py-2 text-sm text-text-primary outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:max-w-md"
        />
        {filteredLocations.length ? (
          <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
            {filteredLocations.map((location) => (
              <label
                key={location.id}
                className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={selectedLocationIds.has(location.id)}
                  onChange={() =>
                    setSelectedLocationIds((current) => {
                      const next = new Set(current);
                      if (next.has(location.id)) {
                        next.delete(location.id);
                      } else {
                        next.add(location.id);
                      }
                      return next;
                    })
                  }
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-text-primary">
                    {location.name}
                  </span>
                  <span className="block text-xs text-text-secondary">
                    {location.checkpointCode}
                    {location.deviceCode ? ` · ${location.deviceCode}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="py-3 text-sm text-text-secondary">
            {t("Aucun point de contrôle disponible.")}
          </p>
        )}
        <Button
          onClick={handleAddLocations}
          disabled={!selectedLocationIds.size || loadingLocations}
        >
          {loadingLocations
            ? t("Ajout des points...")
            : t("Ajouter les points sélectionnés")}
        </Button>
      </section>
    </div>
  );
};

export default DepartementDetails;
