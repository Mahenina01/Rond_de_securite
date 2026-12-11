import { useCallback, useEffect, useMemo, useState } from "react";
import Delete from "../../assets/icons/delete.svg?react";
import AddIcon from "../../assets/icons/add.svg?react";
import Input from "../../components/ui/Input";
import IconButton from "../../components/ui/IconButton";
import DataTable from "../../components/ui/DataTable";
import PageHeader from "../../components/layout/PageHeader";
import StatusBadge from "../../components/ui/StatusBadge";
import Button from "../../components/ui/Button";
import SignPost from "../../assets/icons/signpost.svg?react";
import Modal from "../../components/ui/Modal";
import locationsService from "../../service/locationsService";
import departementsService from "../../service/departementsService";
import pointageRulesService from "../../service/pointageRulesService";
import toast from "react-hot-toast";
import devicesService from "../../service/devciesService";
import useLanguage from "../../context/useLanguage";
import QRCode from "react-qr-code";

const emptyForm = {
  checkpointCode: "",
  name: "",
  deviceId: "",
  departmentId: "",
  createRule: false,
  requiredCount: "3",
  periodMinutes: "60",
  mode: "GLOBAL",
  toleranceMinutes: "0",
  ruleActive: true,
  isActive: true,
};

const selectClassName =
  "w-full rounded-lg border border-text-muted bg-surface px-4 py-3 text-sm text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60";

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

const isValidRuleConfiguration = (
  requiredCount,
  periodMinutes,
  mode,
  toleranceMinutes,
) =>
  Number.isInteger(requiredCount) &&
  requiredCount >= 1 &&
  requiredCount <= 1000 &&
  Number.isInteger(periodMinutes) &&
  periodMinutes >= 1 &&
  periodMinutes <= 525600 &&
  ["GLOBAL", "DISTRIBUTED"].includes(mode) &&
  (mode !== "DISTRIBUTED" || periodMinutes * 60 >= requiredCount) &&
  Number.isInteger(toleranceMinutes) &&
  toleranceMinutes >= 0 &&
  toleranceMinutes <= 525600;

const Locations = () => {
  const { t } = useLanguage();
  const [checkpoints, setCheckpoints] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [pointageRules, setPointageRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesLoadError, setRulesLoadError] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [qrCheckpoint, setQrCheckpoint] = useState(null);

  const [formData, setFormData] = useState(emptyForm);
  const [formError, setFormError] = useState("");

  const [editingCheckpoint, setEditingCheckpoint] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null);

  const [devices, setDevices] = useState([]);
  const [departements, setDepartements] = useState([]);

  // Charger les appareils enregistrés depuis le backend.
  const loadDevices = useCallback(async () => {
    try {
      const response = await devicesService.getAll();
      const list = getResponseList(response);

      if (!list) {
        throw new Error(
          t("Le serveur n'a pas renvoyé une liste valide d'appareils."),
        );
      }

      setDevices(list);
    } catch (error) {
      console.error(t("Erreur de chargement des appareils :"), error);

      toast.error(
        getErrorMessage(error, t("Impossible de charger la liste des appareils.")),
      );
    }
  }, [t]);

  const loadDepartements = useCallback(async () => {
    try {
      const response = await departementsService.getAll();
      const list = getResponseList(response);

      if (!list) {
        throw new Error(
          t("Le serveur n'a pas renvoyé une liste valide de départements."),
        );
      }

      setDepartements(list);
    } catch (error) {
      console.error(t("Erreur de chargement des départements :"), error);
      toast.error(
        getErrorMessage(error, t("Impossible de charger les départements.")),
      );
    }
  }, [t]);

  const loadPointageRules = useCallback(async () => {
    setRulesLoading(true);

    try {
      const response = await pointageRulesService.getAll();
      const list = getResponseList(response);

      if (!list) {
        throw new Error(
          t("Le serveur n'a pas renvoyé une liste valide de règles de pointage."),
        );
      }

      setPointageRules(list);
      setRulesLoadError(false);
    } catch (error) {
      console.error(t("Erreur de chargement des règles de pointage :"), error);
      setRulesLoadError(true);
      toast.error(
        getErrorMessage(error, t("Impossible de charger les règles de pointage.")),
      );
    } finally {
      setRulesLoading(false);
    }
  }, [t]);

  // Charger les points de contrôle depuis le backend.
  const loadCheckpoints = useCallback(async () => {
    try {
      const response = await locationsService.getAll();
      const list = getResponseList(response);

      if (!list) {
        throw new Error(
          t(
            "Le serveur n'a pas renvoyé une liste valide de points de contrôle.",
          ),
        );
      }

      setCheckpoints(list);
    } catch (error) {
      console.error(t("Erreur de chargement des points de contrôle :"), error);

      toast.error(
        getErrorMessage(
          error,
          t("Impossible de charger les points de contrôle."),
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      loadCheckpoints();
      loadDevices();
      loadDepartements();
      loadPointageRules();
    });

    return () => {
      cancelled = true;
    };
  }, [loadCheckpoints, loadDevices, loadDepartements, loadPointageRules]);

  // Gérer les champs du formulaire.
  const handleChangeFor = (name) => (valueOrEvent) => {
    const value =
      typeof valueOrEvent === "string"
        ? valueOrEvent
        : (valueOrEvent?.target?.value ?? "");

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };

  // Réinitialiser le formulaire.
  const resetForm = () => {
    setFormData(emptyForm);
    setFormError("");
    setEditingCheckpoint(null);
    setEditingRule(null);
  };

  // Fermer le formulaire.
  const handleCloseModal = () => {
    if (submitting) return;

    setIsModalOpen(false);
    resetForm();
  };

  // Ouvrir le formulaire de création.
  const handleOpenCreate = () => {
    resetForm();
    setIsModalOpen(true);
  };

  // Ouvrir le formulaire de modification.
  const handleEdit = async (checkpoint) => {
    let availableRules = pointageRules;

    if (rulesLoading || rulesLoadError) {
      try {
        const response = await pointageRulesService.getAll();
        availableRules = getResponseList(response);

        if (!availableRules) {
          throw new Error(
            t("Le serveur n'a pas renvoyé une liste valide de règles de pointage."),
          );
        }

        setPointageRules(availableRules);
        setRulesLoadError(false);
      } catch (error) {
        console.error(t("Erreur de chargement des règles de pointage :"), error);
        setRulesLoadError(true);
        toast.error(
          getErrorMessage(error, t("Impossible de charger les règles de pointage.")),
        );
        availableRules = [];
      }
    }

    const rule =
      availableRules.find(
        (item) => String(item.locationId) === String(checkpoint.id),
      ) ?? null;

    setEditingCheckpoint(checkpoint);
    setEditingRule(rule);

    setFormData({
      ...emptyForm,
      checkpointCode: checkpoint.checkpointCode ?? "",
      name: checkpoint.name ?? "",
      deviceId: checkpoint.deviceId == null ? "" : String(checkpoint.deviceId),
      departmentId:
        checkpoint.departmentId == null ? "" : String(checkpoint.departmentId),
      createRule: Boolean(rule),
      requiredCount: rule ? String(rule.requiredCount) : emptyForm.requiredCount,
      periodMinutes: rule ? String(rule.periodMinutes) : emptyForm.periodMinutes,
      mode: rule?.mode ?? emptyForm.mode,
      toleranceMinutes: rule
        ? String(rule.toleranceMinutes ?? 0)
        : emptyForm.toleranceMinutes,
      ruleActive: rule?.active ?? true,
      isActive: checkpoint.isActive ?? true,
    });

    setFormError("");
    setIsModalOpen(true);
  };

  // Créer ou modifier un point de contrôle.
  const handleConfirm = async () => {
    if (submitting) return;

    const checkpointCode = formData.checkpointCode.trim().toUpperCase();
    const name = formData.name.trim();
    const deviceId = Number(formData.deviceId);
    const departmentId = Number(formData.departmentId);
    const requiredCount = Number(formData.requiredCount);
    const periodMinutes = Number(formData.periodMinutes);
    const toleranceMinutes = Number(formData.toleranceMinutes);

    if (!checkpointCode || !name || !formData.deviceId || !formData.departmentId) {
      setFormError(
        t("Le code, le nom, l'appareil et le département sont obligatoires."),
      );
      return;
    }

    if (
      formData.createRule &&
      !isValidRuleConfiguration(
        requiredCount,
        periodMinutes,
        formData.mode,
        toleranceMinutes,
      )
    ) {
      setFormError(t("Vérifiez les paramètres de la règle de pointage."));
      return;
    }

    const duplicateCode = checkpoints.some(
      (checkpoint) =>
        checkpoint.checkpointCode?.toLowerCase() ===
          checkpointCode.toLowerCase() &&
        checkpoint.id !== editingCheckpoint?.id,
    );

    if (duplicateCode) {
      setFormError(t("Ce code de point de contrôle existe déjà."));
      return;
    }

    const duplicateName = checkpoints.some(
      (checkpoint) =>
        checkpoint.id !== editingCheckpoint?.id &&
        String(checkpoint.departmentId) === String(departmentId) &&
        String(checkpoint.name ?? "").trim().toLowerCase() ===
          name.toLowerCase(),
    );

    if (duplicateName) {
      setFormError(
        t("Un point de contrôle portant ce nom existe déjà dans ce département."),
      );
      return;
    }

    // Format attendu par l'API
    const payload = {
      checkpointCode,
      name,
      deviceId,
      departmentId,
    };

    setSubmitting(true);
    setFormError("");
    let updatingStatus = false;
    let updatingRule = false;
    let newlyCreatedLocation = null;
    const postCreateErrors = [];

    try {
      if (editingCheckpoint) {
        await locationsService.update(editingCheckpoint.id, payload);

        if (formData.isActive !== (editingCheckpoint.isActive ?? true)) {
          updatingStatus = true;
          await locationsService.updateStatus(
            editingCheckpoint.id,
            formData.isActive,
          );
          updatingStatus = false;
        }

        if (formData.createRule) {
          const rulePayload = {
            locationId: editingCheckpoint.id,
            requiredCount,
            periodMinutes,
            mode: formData.mode,
            toleranceMinutes,
            active: formData.ruleActive,
          };

          updatingRule = true;

          if (editingRule) {
            const configurationChanged =
              Number(editingRule.requiredCount) !== requiredCount ||
              Number(editingRule.periodMinutes) !== periodMinutes ||
              editingRule.mode !== formData.mode ||
              Number(editingRule.toleranceMinutes ?? 0) !== toleranceMinutes;

            if (configurationChanged) {
              await pointageRulesService.update(editingRule.id, rulePayload);
            } else if (Boolean(editingRule.active) !== formData.ruleActive) {
              await pointageRulesService.updateStatus(
                editingRule.id,
                formData.ruleActive,
              );
            }
          } else {
            await pointageRulesService.create(rulePayload);
          }

          updatingRule = false;
        }

        toast.success(t("Point de contrôle modifié avec succès."));
      } else {
        newlyCreatedLocation = await locationsService.create(payload);

        if (newlyCreatedLocation?.id) {
          if (formData.createRule) {
            try {
              await pointageRulesService.create({
                locationId: newlyCreatedLocation.id,
                requiredCount,
                periodMinutes,
                mode: formData.mode,
                toleranceMinutes,
                active: formData.ruleActive,
              });
            } catch (error) {
              console.error(
                t("Erreur de création de la règle de pointage :"),
                error,
              );
              postCreateErrors.push(
                getErrorMessage(
                  error,
                  t("Impossible de créer la règle de pointage."),
                ),
              );
            }
          }
        } else {
          postCreateErrors.push(
            t("Le serveur n'a pas renvoyé l'identifiant du point de contrôle."),
          );
        }

        if (postCreateErrors.length) {
          toast.error(
            `${t("Point de contrôle créé, mais certaines étapes ont échoué :")} ${postCreateErrors.join("; ")}`,
          );
        } else {
          toast.success(t("Point de contrôle créé avec succès."));
        }
      }

      setIsModalOpen(false);
      resetForm();
      if (newlyCreatedLocation) {
        setQrCheckpoint(newlyCreatedLocation);
      }

      setLoading(true);
      await Promise.all([loadCheckpoints(), loadPointageRules()]);
    } catch (error) {
      console.error(t("Erreur d'enregistrement du point de contrôle :"), error);

      const fallbackMessage = updatingStatus
        ? t("Impossible de modifier le statut de ce point de contrôle.")
        : updatingRule
          ? t("Impossible de modifier la règle de pointage.")
          : editingCheckpoint
            ? t("Impossible de modifier ce point de contrôle.")
            : t("Impossible de créer ce point de contrôle.");
      const message = getErrorMessage(error, fallbackMessage);

      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  // Ouvrir la confirmation de suppression.
  const openDeleteModal = (checkpoint) => {
    setSelectedCheckpoint(checkpoint);
    setIsDeleteModalOpen(true);
  };

  // Fermer la confirmation de suppression.
  const closeDeleteModal = () => {
    if (deleting) return;

    setIsDeleteModalOpen(false);
    setSelectedCheckpoint(null);
  };

  // Supprimer un point de contrôle.
  const handleDelete = async () => {
    if (!selectedCheckpoint || deleting) return;

    setDeleting(true);

    try {
      await locationsService.delete(selectedCheckpoint.id);

      setCheckpoints((previous) =>
        previous.filter(
          (checkpoint) => checkpoint.id !== selectedCheckpoint.id,
        ),
      );

      toast.success(t("Point de contrôle supprimé avec succès."));

      setIsDeleteModalOpen(false);
      setSelectedCheckpoint(null);
    } catch (error) {
      console.error(t("Erreur de suppression du point de contrôle :"), error);

      toast.error(
        getErrorMessage(
          error,
          t("Impossible de supprimer ce point de contrôle."),
        ),
      );
    } finally {
      setDeleting(false);
    }
  };

  // Recherche par code, nom ou identifiant d'agent.
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCheckpoints = checkpoints.filter((checkpoint) => {
    const matchesSearch = [
      checkpoint.checkpointCode,
      checkpoint.name,
      checkpoint.deviceCode,
      checkpoint.departmentName,
      checkpoint.isActive ? "actif" : "inactif",
    ].some((field) =>
      String(field ?? "")
        .toLowerCase()
        .includes(normalizedQuery),
    );
    const matchesDepartment =
      selectedDepartmentId === "" ||
      (selectedDepartmentId === "unassigned"
        ? !checkpoint.departmentId
        : String(checkpoint.departmentId) === selectedDepartmentId);

    return matchesSearch && matchesDepartment;
  });

  const availableDevices = devices.filter((device) => {
    const isCurrentDevice =
      editingCheckpoint &&
      String(device.id) === String(formData.deviceId);
    const isAssignedToAnotherCheckpoint = checkpoints.some(
      (checkpoint) =>
        String(checkpoint.deviceId) === String(device.id) &&
        String(checkpoint.id) !== String(editingCheckpoint?.id),
    );

    return (
      isCurrentDevice ||
      (!device.isActive && !isAssignedToAnotherCheckpoint)
    );
  });

  const formattedCount = String(filteredCheckpoints.length).padStart(2, "0");
  const rulesByLocationId = useMemo(
    () => new Map(pointageRules.map((rule) => [String(rule.locationId), rule])),
    [pointageRules],
  );

  const formatDuration = (minutes) => {
    if (minutes % 60 === 0) {
      return `${minutes / 60} h`;
    }

    if (minutes > 60) {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes - hours * 60;
      return `${hours} h ${Number(remainingMinutes.toFixed(1)).toLocaleString("fr-FR")} min`;
    }

    return `${Number(minutes.toFixed(1)).toLocaleString("fr-FR")} min`;
  };

  const isFormValid =
    formData.checkpointCode.trim() !== "" &&
    formData.name.trim() !== "" &&
    Boolean(formData.deviceId) &&
    Boolean(formData.departmentId) &&
    (!formData.createRule ||
      isValidRuleConfiguration(
        Number(formData.requiredCount),
        Number(formData.periodMinutes),
        formData.mode,
        Number(formData.toleranceMinutes),
      ));

  const ruleFields = (
    <div className="grid gap-3 sm:grid-cols-2">
      <Input
        variant="default"
        type="number"
        label={t("Pointages requis")}
        name="requiredCount"
        placeholder={t("Ex. : 3")}
        min="1"
        max="1000"
        value={formData.requiredCount}
        onChange={handleChangeFor("requiredCount")}
        required
      />
      <Input
        variant="default"
        type="number"
        label={t("Période (minutes)")}
        name="periodMinutes"
        placeholder={t("Ex. : 60")}
        min="1"
        max="525600"
        value={formData.periodMinutes}
        onChange={handleChangeFor("periodMinutes")}
        required
      />
    </div>
  );

  // Colonnes du tableau.
  const checkpointColumns = [
    {
      header: t("Code du point"),
      accessor: "checkpointCode",
    },
    {
      header: t("Nom du point de contrôle"),
      accessor: "name",
    },
    {
      header: t("Département"),
      render: (row) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
            row.departmentName
              ? "bg-accent/10 text-secondary ring-1 ring-inset ring-accent/30"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {row.departmentName ?? t("Sans département")}
        </span>
      ),
    },
    {
      header: t("Pointages requis"),
      render: (row) => {
        const rule = rulesByLocationId.get(String(row.id));

        if (rulesLoading) {
          return (
            <span className="text-xs text-text-secondary">
              {t("Chargement...")}
            </span>
          );
        }

        if (rulesLoadError) {
          return <span className="text-xs text-danger">{t("Indisponible")}</span>;
        }

        if (!rule) {
          return (
            <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
              {t("Aucune règle")}
            </span>
          );
        }

        return (
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-text-primary">
              {rule.requiredCount}{" "}
              {rule.requiredCount === 1 ? t("pointage") : t("pointages")}
            </span>
            <span className="text-xs text-text-secondary">
              {t("par")} {formatDuration(rule.periodMinutes)}
            </span>
          </div>
        );
      },
    },
    {
      header: t("Intervalle"),
      render: (row) => {
        const rule = rulesByLocationId.get(String(row.id));

        if (rulesLoading) {
          return (
            <span className="text-xs text-text-secondary">
              {t("Chargement...")}
            </span>
          );
        }

        if (rulesLoadError) {
          return <span className="text-xs text-danger">{t("Indisponible")}</span>;
        }

        if (!rule) {
          return <span className="text-xs text-text-secondary">—</span>;
        }

        if (rule.mode === "DISTRIBUTED") {
          return (
            <div className="flex flex-col gap-1">
              <span className="font-medium text-text-primary">
                {formatDuration(rule.periodMinutes / rule.requiredCount)}
              </span>
              <span className="text-xs text-text-secondary">
                {t("entre chaque pointage")}
              </span>
            </div>
          );
        }

        return (
          <div className="flex flex-col gap-1">
            <span className="font-medium text-text-primary">
              {formatDuration(rule.periodMinutes)}
            </span>
            <span className="text-xs text-text-secondary">
              {t("fenêtre de contrôle")}
            </span>
          </div>
        );
      },
    },
    {
      header: t("Appareil associé"),
      render: (row) => row.deviceCode ?? t("Non attribué"),
    },
    {
      header: t("Statut"),
      render: (row) => (
        <StatusBadge tone={row.isActive ? "success" : "neutral"}>
          {row.isActive ? t("Actif") : t("Inactif")}
        </StatusBadge>
      ),
    },
    {
      header: t("Actions"),
      align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => setQrCheckpoint(row)}
            className="text-gray-500 transition-colors hover:text-primary"
            title={t("Afficher le QR code")}
            aria-label={`${t("Afficher le QR code")} ${row.name}`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v2m-3 3h2m2 0v2m-6-4v3"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => handleEdit(row)}
            className="text-gray-500 transition-colors hover:text-primary"
            title={t("Modifier")}
            aria-label={`${t("Modifier")} ${row.name}`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
              />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => openDeleteModal(row)}
            className="text-red-500 transition-colors hover:text-red-700"
            title={t("Supprimer")}
            aria-label={`${t("Supprimer")} ${row.name}`}
          >
            <Delete className="w-4 h-4 text-danger" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-5 shadow-sm">
      <PageHeader
        title="Gestion des points de contrôle"
        description="Recherchez et gérez les emplacements de ronde existants."
        actions={
          <IconButton
            isButton={true}
            iconSVG={AddIcon}
            text={t("Nouveau point de contrôle")}
            onClick={handleOpenCreate}
          />
        }
      />

      {/* Recherche */}
      <div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full sm:max-w-sm">
            <Input
              variant="search"
              placeholder={t("Rechercher un point de contrôle...")}
              aria-label={t("Rechercher un point de contrôle")}
              name="searchQuery"
              value={searchQuery}
              onChange={(valueOrEvent) => {
                const value =
                  typeof valueOrEvent === "string"
                    ? valueOrEvent
                    : (valueOrEvent?.target?.value ?? "");

                setSearchQuery(value);
              }}
            />
          </div>
          <label className="flex w-full flex-col gap-2 text-sm font-medium text-gray-700 sm:max-w-xs">
            <span>{t("Filtrer par département")}</span>
            <select
              value={selectedDepartmentId}
              onChange={(event) => setSelectedDepartmentId(event.target.value)}
              className={selectClassName}
            >
              <option value="">{t("Tous les départements")}</option>
              <option value="unassigned">{t("Sans département")}</option>
              {departements.map((departement) => (
                <option key={departement.id} value={String(departement.id)}>
                  {departement.nom}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm font-medium text-text-secondary" aria-live="polite">
          {t("Résultats")} ({formattedCount})
        </p>
      </div>

      {/* Tableau */}
      {loading ? (
        <p className="py-6 text-sm text-text-secondary">
          {t("Chargement des points de contrôle...")}
        </p>
      ) : filteredCheckpoints.length > 0 ? (
        <DataTable columns={checkpointColumns} data={filteredCheckpoints} />
      ) : (
        <p className="py-8 text-sm text-center text-text-secondary">
          {searchQuery.trim()
            ? t("Aucun point de contrôle ne correspond à votre recherche.")
            : t("Aucun point de contrôle enregistré.")}
        </p>
      )}

      {/* Modal de création et de modification */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={
          editingCheckpoint
            ? t("Modifier un point de contrôle")
            : t("Création d'un point de contrôle")
        }
        IconTitle={SignPost}
        footer={
          <>
            <Button
              type="button"
              onClick={handleCloseModal}
              variant="outline"
              disabled={submitting}
            >
              {t("Annuler")}
            </Button>

            <Button
              type="button"
              onClick={handleConfirm}
              variant="primary"
              disabled={!isFormValid || submitting}
            >
              {submitting
                ? t("Enregistrement...")
                : editingCheckpoint
                  ? t("Enregistrer")
                  : t("Créer")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="font-sans text-sm text-text-secondary">
            {t(
              "Enregistrez un point de contrôle et associez-le à un appareil et à un département.",
            )}
          </p>

          <Input
            variant="default"
            label={t("Code du point de contrôle")}
            placeholder={t("Ex. : CP-011")}
            name="checkpointCode"
            value={formData.checkpointCode}
            onChange={handleChangeFor("checkpointCode")}
            required
          />

          <Input
            variant="default"
            label={t("Nom du point de contrôle")}
            placeholder={t("Ex. : Parking")}
            name="name"
            value={formData.name}
            onChange={handleChangeFor("name")}
            required
          />

          <label className="block space-y-2">
            <span className="text-sm font-medium text-text-primary">
              {t("Département")}
            </span>
            <select
              value={formData.departmentId}
              onChange={handleChangeFor("departmentId")}
              required
              disabled={!departements.length}
              className={selectClassName}
            >
              <option value="">
                {departements.length
                  ? t("Sélectionner un département")
                  : t("Aucun département disponible")}
              </option>
              {departements.map((departement) => (
                <option key={departement.id} value={departement.id}>
                  {departement.nom}
                </option>
              ))}
            </select>
            {!departements.length && (
              <span className="block text-xs text-text-secondary">
                {t("Créez d'abord un département avant d'ajouter un point de contrôle.")}
              </span>
            )}
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-text-primary">
              {t("Appareil associé")}
            </span>
            <select
              value={formData.deviceId}
              onChange={handleChangeFor("deviceId")}
              required
              disabled={!availableDevices.length}
              className={selectClassName}
            >
              <option value="">
                {availableDevices.length
                  ? t("Sélectionner un appareil")
                  : t("Aucun appareil inactif disponible")}
              </option>
              {availableDevices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.deviceCode}
                </option>
              ))}
            </select>
            {!availableDevices.length && (
              <span className="block text-xs text-text-secondary">
                {devices.length
                  ? t("Aucun appareil inactif disponible pour ce point de contrôle.")
                  : t("Créez d'abord un appareil avant d'ajouter un point de contrôle.")}
              </span>
            )}
          </label>

          {!editingCheckpoint && (
            <section className="space-y-3 rounded-lg border border-gray-200 p-3">
              <label className="flex items-start gap-2 text-sm text-text-primary">
                <input
                  type="checkbox"
                  checked={formData.createRule}
                  onChange={(event) =>
                    setFormData((previous) => ({
                      ...previous,
                      createRule: event.target.checked,
                    }))
                  }
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block font-medium">
                    {t("Créer une règle de pointage")}
                  </span>
                  <span className="text-xs text-text-secondary">
                    {t("Définissez le nombre de pointages attendu et la période de contrôle.")}
                  </span>
                </span>
              </label>

              {formData.createRule && ruleFields}
            </section>
          )}

          {editingCheckpoint && (
            <section className="space-y-3 rounded-lg border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-text-primary">
                {t("Règle de pointage")}
              </h3>

              {rulesLoadError ? (
                <p className="text-sm text-danger" role="alert">
                  {t("Impossible de charger les règles de pointage.")}
                </p>
              ) : editingRule ? (
                <label className="flex items-center gap-2 text-sm text-text-primary">
                  <input
                    type="checkbox"
                    checked={formData.ruleActive}
                    onChange={(event) =>
                      setFormData((previous) => ({
                        ...previous,
                        ruleActive: event.target.checked,
                      }))
                    }
                    className="accent-primary"
                  />
                  {t("Règle active")}
                </label>
              ) : (
                <label className="flex items-start gap-2 text-sm text-text-primary">
                  <input
                    type="checkbox"
                    checked={formData.createRule}
                    onChange={(event) =>
                      setFormData((previous) => ({
                        ...previous,
                        createRule: event.target.checked,
                      }))
                    }
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block font-medium">
                      {t("Créer une règle de pointage")}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {t("Définissez le nombre de pointages attendu et la période de contrôle.")}
                    </span>
                  </span>
                </label>
              )}

              {formData.createRule && !rulesLoadError && (
                <>
                  {ruleFields}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-2">
                      <span className="text-sm font-medium text-text-primary">
                        {t("Mode de contrôle")}
                      </span>
                      <select
                        value={formData.mode}
                        onChange={handleChangeFor("mode")}
                        required
                        className={selectClassName}
                      >
                        <option value="GLOBAL">
                          {t("GLOBAL — total sur la période")}
                        </option>
                        <option value="DISTRIBUTED">
                          {t("DISTRIBUTED — un pointage par créneau")}
                        </option>
                      </select>
                    </label>
                    <Input
                      variant="default"
                      type="number"
                      label={t("Tolérance (minutes)")}
                      name="toleranceMinutes"
                      min="0"
                      max="525600"
                      value={formData.toleranceMinutes}
                      onChange={handleChangeFor("toleranceMinutes")}
                      required
                    />
                  </div>
                </>
              )}
            </section>
          )}

          {editingCheckpoint && (
            <div className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="text-sm font-medium text-text-primary">
                  {t("Statut du point de contrôle")}
                </p>
                <p className="text-sm text-text-secondary">
                  {formData.isActive ? t("Actif") : t("Inactif")}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={formData.isActive}
                aria-label={
                  formData.isActive
                    ? t("Désactiver le point de contrôle")
                    : t("Activer le point de contrôle")
                }
                disabled={submitting}
                onClick={() =>
                  setFormData((previous) => ({
                    ...previous,
                    isActive: !previous.isActive,
                  }))
                }
                className={`relative h-6 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 ${
                  formData.isActive ? "bg-primary" : "bg-gray-300"
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${
                    formData.isActive ? "left-7" : "left-1"
                  }`}
                />
              </button>
            </div>
          )}

          {formError && (
            <p className="text-sm text-danger" role="alert">
              {formError}
            </p>
          )}
        </div>
      </Modal>

      {/* Modal de confirmation de suppression */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={closeDeleteModal}
        title={t("Confirmer la suppression")}
        IconTitle={SignPost}
        footer={
          <>
            <Button
              type="button"
              onClick={closeDeleteModal}
              variant="outline"
              disabled={deleting}
            >
              {t("Annuler")}
            </Button>

            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="px-4 py-2 text-sm text-white rounded-lg bg-danger hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deleting ? t("Suppression...") : t("Supprimer")}
            </button>
          </>
        }
      >
        <p className="py-4 text-sm text-text-secondary">
          {t("Êtes-vous sûr de vouloir supprimer le point de contrôle")}{" "}
          <strong>{selectedCheckpoint?.name ?? ""}</strong> (
          {selectedCheckpoint?.checkpointCode ?? ""})?{" "}
          {t("Cette action est irréversible.")}
        </p>
      </Modal>

      <Modal
        isOpen={Boolean(qrCheckpoint)}
        onClose={() => setQrCheckpoint(null)}
        title={t("QR code du point de contrôle")}
        IconTitle={SignPost}
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => setQrCheckpoint(null)}
          >
            {t("Fermer")}
          </Button>
        }
      >
        {qrCheckpoint && (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="text-sm text-text-secondary">
              {t(
                "Scannez ce QR code pour lire les données du point de contrôle.",
              )}
            </p>

            <div className="p-4 bg-white border border-gray-200 rounded-lg">
              <QRCode
                value={JSON.stringify(qrCheckpoint)}
                size={220}
                level="M"
                title={t("QR code du point de contrôle")}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Locations;
