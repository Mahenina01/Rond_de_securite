import { Link } from "react-router";
import ResetPasswordIcon from "../../assets/icons/secure-password.svg?react";
import useLanguage from "../../context/useLanguage";

export default function ResetPasswordPage() {
  const { t } = useLanguage();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <section className="flex w-full max-w-[522px] flex-col gap-6 rounded-3xl bg-surface px-6 py-10 shadow-xl sm:px-8">
        <div className="flex items-center justify-center">
          <ResetPasswordIcon
            aria-hidden="true"
            className="h-36 w-44 object-contain text-primary"
          />
        </div>
        <div className="flex flex-col gap-2 text-center">
          <h1 className="text-xl font-black tracking-tight text-text-primary">
            {t("RÉINITIALISATION DU MOT DE PASSE")}
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            {t(
              "La réinitialisation autonome n'est pas encore prise en charge. Contactez un administrateur pour modifier votre mot de passe.",
            )}
          </p>
        </div>
        <Link
          to="/signin"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("Retour à la connexion")}
        </Link>
      </section>
    </main>
  );
}
