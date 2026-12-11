import { useEffect, useState } from "react";
import { Link } from "react-router";
import Sun from "../../../assets/icons/sun.svg?react";
import Languages from "../../../assets/icons/langue.svg?react";
import ShieldUser from "../../../assets/icons/security.svg?react";
import Bell from "../../../assets/icons/alert-outlined.svg?react";
import ChevronRight from "../../../assets/icons/chevron-right.svg?react";
import Modal from "../../../components/ui/Modal";
import Button from "../../../components/ui/Button";
import useLanguage from "../../../context/useLanguage";

const System = () => {
  const { language, setLanguage, t } = useLanguage();
  const [darkMode, setDarkMode] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );
  const [isLanguageDialogOpen, setIsLanguageDialogOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    window.localStorage.setItem(
      "rond-security-theme",
      darkMode ? "dark" : "light",
    );
  }, [darkMode]);

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 xl:w-[40%] xl:shrink-0">
      {/* Paramètres système */}
      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h2 className="mb-6 font-sans text-xl font-semibold text-text-primary">
          {t("Paramètres systèmes")}
        </h2>

        <div className="flex flex-col gap-6">
          {/* Mode sombre */}
          <div className="flex items-center gap-3">
            <Sun className="w-6 h-6 shrink-0 text-text-primary" />

            <span className="flex-1 font-sans text-base font-normal text-text-primary">
              {t("Mode sombre")}
            </span>

            <span className="hidden text-xs text-text-secondary sm:block">
              {darkMode ? t("Activé") : t("Désactivé")}
            </span>

            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              aria-label={
                darkMode
                  ? t("Désactiver le mode sombre")
                  : t("Activer le mode sombre")
              }
              onClick={() => setDarkMode((value) => !value)}
              className={`relative h-6 w-12 shrink-0 rounded-full transition-colors ${
                darkMode ? "bg-primary" : "bg-gray-200"
              }`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${
                  darkMode ? "left-7" : "left-1"
                }`}
              />
            </button>
          </div>

          {/* Langue */}
          <div className="flex items-center gap-3">
            <Languages className="w-6 h-6 shrink-0 text-text-primary" />

            <span className="flex-1 font-sans text-base font-normal text-text-primary">
              {t("Langue")}
            </span>

            <button
              type="button"
              onClick={() => setIsLanguageDialogOpen(true)}
              aria-label={t("Choisir la langue")}
              className="text-sm bg-transparent cursor-pointer text-text-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {language === "fr" ? "Français" : "English"}
            </button>

            <ChevronRight className="w-5 h-5 text-gray-500 shrink-0" />
          </div>

          {/* Notifications */}
          <div className="flex items-center gap-3">
            <Bell className="w-6 h-6 shrink-0 text-text-primary" />

            <div className="min-w-0 flex-1">
              <p className="font-sans text-base font-normal text-text-primary">
                {t("Notifications")}
              </p>
              <p className="text-xs text-text-secondary">
                {t("Les nouvelles alertes sont actualisées automatiquement.")}
              </p>
            </div>
            <Link
              to="/alertes"
              className="shrink-0 rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("Consulter")}
            </Link>
          </div>

          {/* Sécurité */}
          <div className="flex items-center gap-3">
            <ShieldUser className="w-6 h-6 shrink-0 text-text-primary" />

            <div className="min-w-0 flex-1">
              <p className="font-sans text-base font-normal text-text-primary">
                {t("Sécurité")}
              </p>
              <p className="text-xs text-text-secondary">
                {t("Votre compte est protégé par l'authentification de l'application.")}
              </p>
            </div>
          </div>
        </div>

      </section>

      {/* À propos */}
      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h2 className="mb-3 font-sans text-xl font-semibold text-text-primary">
          {t("À propos")}
        </h2>

        <p className="font-sans text-sm leading-6 text-text-secondary">
          {t(
            "Cette application web est conçue pour administrer et superviser les rondes de sécurité. Elle centralise les journaux d’activité (logs), assure le suivi des scans RFID aux points de contrôle et permet de consulter l’historique des passages. Elle facilite la détection des scans manquants, le suivi des agents et la traçabilité des opérations afin d’assurer une gestion fiable et efficace des rondes de surveillance.",
          )}
        </p>
      </section>

      <Modal
        isOpen={isLanguageDialogOpen}
        onClose={() => setIsLanguageDialogOpen(false)}
        title={t("Choisir la langue")}
        IconTitle={Languages}
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsLanguageDialogOpen(false)}
          >
            {t("Fermer")}
          </Button>
        }
      >
        <p className="mb-4 text-sm text-text-secondary">
          {t("Sélectionnez la langue de l’interface.")}
        </p>
        <div className="flex flex-col gap-2">
          {[
            { code: "fr", label: "Français" },
            { code: "en", label: "English" },
          ].map((option) => (
            <button
              key={option.code}
              type="button"
              aria-pressed={language === option.code}
              onClick={() => {
                setLanguage(option.code);
                setIsLanguageDialogOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition ${
                language === option.code
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-gray-200 text-text-primary hover:bg-gray-50"
              }`}
            >
              <span>{option.label}</span>
              {language === option.code && (
                <span aria-hidden="true" className="text-sm font-semibold">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
};

export default System;
