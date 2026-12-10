import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import AddIcon from "../../assets/icons/add.svg?react";
import Delete from "../../assets/icons/delete.svg?react";
import SignPost from "../../assets/icons/signpost.svg?react";
import Button from "../../components/ui/Button";
import DataTable from "../../components/ui/DataTable";
import IconButton from "../../components/ui/IconButton";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/layout/PageHeader";
import departementsService from "../../service/departementsService";
import locationsService from "../../service/locationsService";
import useLanguage from "../../context/useLanguage";
import toast from "react-hot-toast";

const emptyForm = {
  nom: "",
  description: "",
  lieu: "",
  isActive: true,
};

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

const Departements = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [departements, setDepartements] = useState([]);
  const [locations, setLocations] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [locationSearch, setLocationSearch] = useState("");
  const [selectedLocationIds, setSelectedLocationIds] = useState(new Set());
  const [formData, setFormData] = useState(emptyForm);
  const [editingDepartement, setEditingDepartement] = useState(null);
  const [selectedDepartement, setSelectedDepartement] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingForm, setLoadingForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [formError, setFormError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [departementsResponse, locationsResponse] = await Promise.all([
        departementsService.getAll(),
        locationsService.getAll(),
      ]);
      const departementsList = getResponseList(departementsResponse);
      const locationsList = getResponseList(locationsResponse);

      if (!departementsList || !locationsList) {
        throw new Error(t("Le serveur n'a pas renvoyé une liste valide."));
      }

      setDepartements(departementsList);
      setLocations(locationsList);
    } catch (error) {
      console.error(t("Erreur de chargement des départements :"), error);
      toast.error(
        getErrorMessage(error, t("Impossible de charger les départements.")),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) loadData();
    });

    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const filteredDepartements = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return departements.filter((departement) =>
      [departement.nom, departement.lieu, departement.description].some(
        (value) => String(value ?? "").toLowerCase().includes(query),
      ),
    );
  }, [departements, searchQuery]);

  const filteredLocations = useMemo(() => {
    const query = locationSearch.trim().toLowerCase();
    return locations.filter((location) =>
      [location.checkpointCode, location.name, location.agent?.name].some(
        (value) => String(value ?? "").toLowerCase().includes(query),
      ),
    );
  }, [locations, locationSearch]);

  const resetForm = () => {
    setFormData(emptyForm);
    setSelectedLocationIds(new Set());
    setLocationSearch("");
    setEditingDepartement(null);
    setFormError("");
  };

  const openCreateForm = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const openEditForm = async (departement) => {
    setLoadingForm(true);
    setFormError("");

    try {
      const details = await departementsService.getById(departement.id);
      setEditingDepartement(departement);
      setFormData({
        nom: details.nom ?? "",
        description: details.description ?? "",
        lieu: details.lieu ?? "",
        isActive: details.isActive ?? true,
      });
      setSelectedLocationIds(
        new Set((details.locations ?? []).map((location) => location.id)),
      );
      setIsFormOpen(true);
    } catch (error) {
      console.error(t("Erreur de chargement du département :"), error);
      toast.error(
        getErrorMessage(error, t("Impossible de charger ce département.")),
      );
    } finally {
      setLoadingForm(false);
    }
  };

  const closeForm = () => {
    if (saving) return;
    setIsFormOpen(false);
    resetForm();
  };

  const toggleLocation = (locationId) => {
    setSelectedLocationIds((current) => {
      const next = new Set(current);
      if (next.has(locationId)) {
        next.delete(locationId);
      } else {
        next.add(locationId);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (saving) return;

    const nom = formData.nom.trim();
    const lieu = formData.lieu.trim();
    if (!nom || !lieu) {
      setFormError(t("Le nom et le lieu sont obligatoires."));
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const payload = {
        nom,
        description: formData.description.trim() || null,
        lieu,
        isActive: formData.isActive,
        locationIds: [...selectedLocationIds],
      };

      if (editingDepartement) {
        await departementsService.update(editingDepartement.id, payload);
        toast.success(t("Département modifié avec succès."));
      } else {
        await departementsService.create(payload);
        toast.success(t("Département créé avec succès."));
      }

      setIsFormOpen(false);
      resetForm();
      setLoading(true);
      await loadData();
    } catch (error) {
      console.error(t("Erreur d'enregistrement du département :"), error);
      const message = getErrorMessage(
        error,
        t("Impossible d'enregistrer ce département."),
      );
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedDepartement || deleting) return;

    setDeleting(true);
    try {
      await departementsService.delete(selectedDepartement.id);
      setDepartements((current) =>
        current.filter((item) => item.id !== selectedDepartement.id),
      );
      setIsDeleteOpen(false);
      setSelectedDepartement(null);
      toast.success(t("Département supprimé avec succès."));
    } catch (error) {
      console.error(t("Erreur de suppression du département :"), error);
      toast.error(
        getErrorMessage(error, t("Impossible de supprimer ce département.")),
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (departement) => {
    if (updatingStatusId !== null) return;
    setUpdatingStatusId(departement.id);

    try {
      const updated = await departementsService.updateStatus(
        departement.id,
        !departement.isActive,
      );
      setDepartements((current) =>
        current.map((item) =>
          item.id === departement.id ? { ...item, ...updated } : item,
        ),
      );
      toast.success(t("Statut du département mis à jour."));
    } catch (error) {
      console.error(t("Erreur de modification du statut du département :"), error);
      toast.error(
        getErrorMessage(
          error,
          t("Impossible de modifier le statut du département."),
        ),
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const columns = [
    { header: t("Nom"), accessor: "nom" },
    { header: t("Lieu"), accessor: "lieu" },
    {
      header: t("Nombre de points de contrôle"),
      accessor: "locationCount",
    },
    {
      header: t("Statut"),
      render: (row) => (
        <button
          type="button"
          onClick={() => handleStatusChange(row)}
          disabled={updatingStatusId === row.id}
          aria-label={
            row.isActive
              ? t("Désactiver le département")
              : t("Activer le département")
          }
          className={`rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-50 ${
            row.isActive
              ? "bg-green-100 text-green-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {row.isActive ? t("Actif") : t("Inactif")}
        </button>
      ),
    },
    {
      header: t("Actions"),
      align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate(`/departements/${row.id}`)}
            className="text-sm font-medium text-primary hover:underline"
            aria-label={`${t("Consulter")} ${row.nom}`}
          >
            {t("Consulter")}
          </button>
          <button
            type="button"
            onClick={() => openEditForm(row)}
            disabled={loadingForm}
            className="text-sm font-medium text-blue-600 hover:underline disabled:opacity-50"
            aria-label={`${t("Modifier")} ${row.nom}`}
          >
            {t("Modifier")}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedDepartement(row);
              setIsDeleteOpen(true);
            }}
            className="text-danger hover:text-red-700"
            title={t("Supprimer")}
            aria-label={`${t("Supprimer")} ${row.nom}`}
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-5 shadow-sm">
      <PageHeader
        title="Gestion des départements"
        description="Regroupez les points de contrôle et gérez leur affectation."
        actions={
          <IconButton
            isButton
            iconSVG={AddIcon}
            text={t("Nouveau département")}
            onClick={openCreateForm}
          />
        }
      />

      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <Input
            variant="search"
            name="departementSearch"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t("Rechercher un département...")}
            aria-label={t("Rechercher un département...")}
          />
        </div>
        <p className="text-sm font-medium text-text-secondary" aria-live="polite">
          {t("Résultats")} ({filteredDepartements.length})
        </p>
      </div>

      {loading ? (
        <p className="py-6 text-sm text-text-secondary">
          {t("Chargement des départements...")}
        </p>
      ) : filteredDepartements.length ? (
        <DataTable columns={columns} data={filteredDepartements} />
      ) : (
        <p className="py-8 text-center text-sm text-text-secondary">
          {searchQuery.trim()
            ? t("Aucun département ne correspond à votre recherche.")
            : t("Aucun département enregistré.")}
        </p>
      )}

      <Modal
        isOpen={isFormOpen}
        onClose={closeForm}
        title={
          editingDepartement
            ? t("Modifier un département")
            : t("Créer un département")
        }
        IconTitle={SignPost}
        footer={
          <>
            <Button
              variant="outline"
              onClick={closeForm}
              disabled={saving}
            >
              {t("Annuler")}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? t("Enregistrement du département...") : t("Enregistrer")}
            </Button>
          </>
        }
      >
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          <label className="block space-y-1">
            <span className="text-sm font-medium text-text-primary">
              {t("Nom")}
            </span>
            <input
              value={formData.nom}
              onChange={(event) =>
                setFormData((current) => ({ ...current, nom: event.target.value }))
              }
              maxLength={100}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-text-primary">
              {t("Lieu")}
            </span>
            <input
              value={formData.lieu}
              onChange={(event) =>
                setFormData((current) => ({ ...current, lieu: event.target.value }))
              }
              maxLength={150}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-text-primary">
              {t("Description")}
            </span>
            <textarea
              value={formData.description}
              onChange={(event) =>
                setFormData((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              maxLength={2000}
              rows={3}
              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
          </label>

          <div className="space-y-2">
            <label
              htmlFor="departement-location-search"
              className="block text-sm font-medium text-text-primary"
            >
              {t("Sélectionner des points de contrôle")}
            </label>
            <input
              id="departement-location-search"
              type="search"
              value={locationSearch}
              onChange={(event) => setLocationSearch(event.target.value)}
              placeholder={t("Rechercher un point de contrôle...")}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
            />
            <p className="text-xs text-text-secondary">
              {t("Les points sélectionnés seront déplacés de leur département actuel.")}
            </p>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
              {filteredLocations.length ? (
                filteredLocations.map((location) => (
                  <label
                    key={location.id}
                    className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-gray-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedLocationIds.has(location.id)}
                      onChange={() => toggleLocation(location.id)}
                      className="mt-1 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-text-primary">
                        {location.name}
                      </span>
                      <span className="block text-xs text-text-secondary">
                        {location.checkpointCode}
                        {location.agent?.name
                          ? ` · ${location.agent.name}`
                          : ""}
                      </span>
                    </span>
                  </label>
                ))
              ) : (
                <p className="p-3 text-sm text-text-secondary">
                  {t("Aucun point de contrôle disponible.")}
                </p>
              )}
            </div>
            <p className="text-xs text-text-secondary">
              {selectedLocationIds.size} {t("Points de contrôle sélectionnés")}
            </p>
          </div>

          {formError && (
            <p role="alert" className="text-sm text-danger">
              {formError}
            </p>
          )}
        </div>
      </Modal>

      <Modal
        isOpen={isDeleteOpen}
        onClose={() => {
          if (deleting) return;
          setIsDeleteOpen(false);
          setSelectedDepartement(null);
        }}
        title={t("Supprimer le département")}
        IconTitle={Delete}
        footer={
          <>
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => {
                setIsDeleteOpen(false);
                setSelectedDepartement(null);
              }}
            >
              {t("Annuler")}
            </Button>
            <Button onClick={handleDelete} disabled={deleting}>
              {deleting ? t("Suppression...") : t("Supprimer")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">
          {t(
            "Voulez-vous supprimer ce département ? Les points de contrôle seront conservés et détachés.",
          )}
        </p>
      </Modal>
    </div>
  );
};

export default Departements;
