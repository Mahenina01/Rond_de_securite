import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/layout/PageHeader";
import locationsService from "../../service/locationsService";
import pointageRulesService from "../../service/pointageRulesService";
import useLanguage from "../../context/useLanguage";
import toast from "react-hot-toast";

const emptyForm = {
  locationId: "",
  requiredCount: "3",
  periodMinutes: "60",
  mode: "GLOBAL",
  toleranceMinutes: "0",
  active: true,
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
  return null;
};

const PointageRulesPage = () => {
  const { t } = useLanguage();
  const [rules, setRules] = useState([]);
  const [locations, setLocations] = useState([]);
  const [search, setSearch] = useState("");
  const [locationSearch, setLocationSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingRule, setEditingRule] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [rulesResponse, locationsResponse] = await Promise.all([
        pointageRulesService.getAll(),
        locationsService.getAll(),
      ]);
      const rulesList = getResponseList(rulesResponse);
      const locationsList = getResponseList(locationsResponse);
      if (!rulesList || !locationsList) {
        throw new Error(t("Le serveur n'a pas renvoyé une liste valide."));
      }
      setRules(rulesList);
      setLocations(locationsList);
    } catch (error) {
      console.error("Erreur de chargement des règles :", error);
      toast.error(
        getErrorMessage(error, t("Impossible de charger les règles de pointage.")),
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const filteredRules = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rules.filter((rule) =>
      [rule.locationName, rule.checkpointCode, rule.mode].some((value) =>
        String(value ?? "").toLowerCase().includes(query),
      ),
    );
  }, [rules, search]);

  const availableLocations = useMemo(() => {
    const query = locationSearch.trim().toLowerCase();
    return locations.filter((location) => {
      const isAvailable =
        !rules.some(
          (rule) =>
            rule.locationId === location.id &&
            rule.id !== editingRule?.id,
        );
      return (
        isAvailable &&
        [location.name, location.checkpointCode].some((value) =>
          String(value ?? "").toLowerCase().includes(query),
        )
      );
    });
  }, [editingRule, locationSearch, locations, rules]);

  const openCreate = () => {
    setEditingRule(null);
    setForm(emptyForm);
    setLocationSearch("");
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (rule) => {
    setEditingRule(rule);
    setForm({
      locationId: String(rule.locationId),
      requiredCount: String(rule.requiredCount),
      periodMinutes: String(rule.periodMinutes),
      mode: rule.mode,
      toleranceMinutes: String(rule.toleranceMinutes),
      active: Boolean(rule.active),
    });
    setLocationSearch("");
    setFormError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingRule(null);
    setFormError("");
  };

  const saveRule = async () => {
    if (saving) return;
    const requiredCount = Number(form.requiredCount);
    const periodMinutes = Number(form.periodMinutes);
    const toleranceMinutes = Number(form.toleranceMinutes);
    if (
      !form.locationId ||
      !Number.isInteger(requiredCount) ||
      requiredCount < 1 ||
      !Number.isInteger(periodMinutes) ||
      periodMinutes < 1 ||
      !Number.isInteger(toleranceMinutes) ||
      toleranceMinutes < 0
    ) {
      setFormError(t("Vérifiez les valeurs saisies."));
      return;
    }

    setSaving(true);
    setFormError("");
    const payload = {
      locationId: Number(form.locationId),
      requiredCount,
      periodMinutes,
      mode: form.mode,
      toleranceMinutes,
      active: form.active,
    };
    try {
      if (editingRule) {
        await pointageRulesService.update(editingRule.id, payload);
        toast.success(t("Règle de pointage modifiée."));
      } else {
        await pointageRulesService.create(payload);
        toast.success(t("Règle de pointage créée."));
      }
      setFormOpen(false);
      setEditingRule(null);
      await loadData();
    } catch (error) {
      console.error("Erreur d'enregistrement de la règle :", error);
      const message = getErrorMessage(error, t("Impossible d'enregistrer la règle."));
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (rule) => {
    try {
      const updated = await pointageRulesService.updateStatus(
        rule.id,
        !rule.active,
      );
      setRules((current) =>
        current.map((item) => (item.id === rule.id ? updated : item)),
      );
    } catch (error) {
      console.error("Erreur de modification du statut de la règle :", error);
      toast.error(getErrorMessage(error, t("Impossible de modifier le statut.")));
    }
  };

  const deleteRule = async () => {
    if (!deleteTarget) return;
    try {
      await pointageRulesService.delete(deleteTarget.id);
      setRules((current) =>
        current.filter((rule) => rule.id !== deleteTarget.id),
      );
      toast.success(t("Règle supprimée."));
    } catch (error) {
      console.error("Erreur de suppression de la règle :", error);
      toast.error(getErrorMessage(error, t("Impossible de supprimer la règle.")));
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6 rounded-xl border border-border bg-surface p-5 shadow-sm">
      <PageHeader
        title="Règles de pointage"
        description="Définissez la fréquence attendue pour chaque point de contrôle."
        actions={<Button onClick={openCreate}>{t("Créer une règle")}</Button>}
      />

      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <Input
            variant="search"
            name="ruleSearch"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("Rechercher une règle...")}
            aria-label={t("Rechercher une règle...")}
          />
        </div>
        <p className="text-sm font-medium text-text-secondary" aria-live="polite">
          {t("Résultats")} ({filteredRules.length})
        </p>
      </div>

      {loading ? (
        <p className="py-8 text-sm text-text-secondary">{t("Chargement des règles...")}</p>
      ) : filteredRules.length ? (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[750px] border-collapse text-left text-sm">
            <thead className="bg-gray-50">
              <tr className="border-b border-gray-200 text-text-secondary">
                <th scope="col" className="px-3 py-3 font-medium">{t("Emplacement")}</th>
                <th scope="col" className="px-3 py-3 font-medium">{t("Pointages requis")}</th>
                <th scope="col" className="px-3 py-3 font-medium">{t("Période")}</th>
                <th scope="col" className="px-3 py-3 font-medium">{t("Mode")}</th>
                <th scope="col" className="px-3 py-3 font-medium">{t("Tolérance")}</th>
                <th scope="col" className="px-3 py-3 font-medium">{t("Statut")}</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredRules.map((rule) => (
                <tr key={rule.id} className="border-b border-gray-100 transition-colors last:border-0 hover:bg-primary/5">
                  <td className="px-3 py-3">
                    <p className="font-medium text-text-primary">{rule.locationName}</p>
                    <p className="text-xs text-text-muted">{rule.checkpointCode}</p>
                  </td>
                  <td className="px-3 py-3 text-text-primary">{rule.requiredCount}</td>
                  <td className="px-3 py-3 text-text-primary">
                    {rule.periodMinutes} {t("minutes")}
                  </td>
                  <td className="px-3 py-3 text-text-primary">{rule.mode}</td>
                  <td className="px-3 py-3 text-text-primary">
                    {rule.toleranceMinutes} {t("minutes")}
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleStatus(rule)}
                      aria-label={rule.active ? t("Désactiver la règle") : t("Activer la règle")}
                      aria-pressed={rule.active}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        rule.active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {rule.active ? t("Active") : t("Inactive")}
                    </button>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(rule)}
                        className="font-medium text-primary hover:underline"
                      >
                        {t("Modifier")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rule)}
                        className="font-medium text-danger hover:underline"
                      >
                        {t("Supprimer")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-text-secondary">
          {t("Aucune règle de pointage enregistrée.")}
        </p>
      )}

      <Modal
        isOpen={formOpen}
        onClose={closeForm}
        title={editingRule ? t("Modifier la règle") : t("Créer une règle")}
        footer={
          <>
            <Button variant="outline" onClick={closeForm} disabled={saving}>
              {t("Annuler")}
            </Button>
            <Button onClick={saveRule} disabled={saving}>
              {saving ? t("Enregistrement...") : t("Enregistrer")}
            </Button>
          </>
        }
      >
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          <label className="block space-y-1">
            <span className="text-sm font-medium text-text-primary">{t("Emplacement")}</span>
            <input
              type="search"
              value={locationSearch}
              onChange={(event) => setLocationSearch(event.target.value)}
              placeholder={t("Rechercher un point de contrôle...")}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary"
            />
            <select
              value={form.locationId}
              onChange={(event) =>
                setForm((current) => ({ ...current, locationId: event.target.value }))
              }
              disabled={Boolean(editingRule)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary disabled:bg-gray-100"
            >
              <option value="">{t("Sélectionner un emplacement")}</option>
              {availableLocations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name} — {location.checkpointCode}
                </option>
              ))}
              {editingRule &&
                !availableLocations.some(
                  (location) => location.id === editingRule.locationId,
                ) && (
                  <option value={editingRule.locationId}>
                    {editingRule.locationName} — {editingRule.checkpointCode}
                  </option>
                )}
            </select>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-sm font-medium text-text-primary">{t("Pointages requis")}</span>
              <input
                type="number"
                min="1"
                max="1000"
                value={form.requiredCount}
                onChange={(event) =>
                  setForm((current) => ({ ...current, requiredCount: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-medium text-text-primary">{t("Période (minutes)")}</span>
              <input
                type="number"
                min="1"
                max="525600"
                value={form.periodMinutes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, periodMinutes: event.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-text-primary">{t("Mode de contrôle")}</span>
            <select
              value={form.mode}
              onChange={(event) =>
                setForm((current) => ({ ...current, mode: event.target.value }))
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary"
            >
              <option value="GLOBAL">{t("GLOBAL — total sur la période")}</option>
              <option value="DISTRIBUTED">{t("DISTRIBUTED — un pointage par créneau")}</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-text-primary">{t("Tolérance (minutes)")}</span>
            <input
              type="number"
              min="0"
              max="525600"
              value={form.toleranceMinutes}
              onChange={(event) =>
                setForm((current) => ({ ...current, toleranceMinutes: event.target.value }))
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-text-primary"
            />
          </label>

          <label className="flex items-center gap-2 text-sm text-text-primary">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) =>
                setForm((current) => ({ ...current, active: event.target.checked }))
              }
            />
            {t("Règle active")}
          </label>
          {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t("Supprimer la règle")}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              {t("Annuler")}
            </Button>
            <Button onClick={deleteRule}>{t("Supprimer")}</Button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">
          {t("Supprimer la règle de pointage de cet emplacement ? Les alertes déjà générées seront conservées.")}
        </p>
      </Modal>
    </div>
  );
};

export default PointageRulesPage;
