import StatCard from "./layout/StatCard";
import WeeklyChart from "../../components/charts/WeeklyChart";
import AlertLayout from "./layout/AlertPieLayout";
import AnomaliesLocationCard from "./layout/AnomaliesLocationCard";
import TableLayout from "./layout/TableLayout";
import agentCheckpoints from "./data/agentCheckPoint";
import PageHeader from "../../components/layout/PageHeader";
import useLanguage from "../../context/useLanguage";
import { Link } from "react-router";

const Dashboard = () => {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de l'activité et des alertes de sécurité."
      />
      <StatCard />

      <div className="flex flex-col gap-6 xl:flex-row">
        <div className="flex w-full min-w-0 flex-col gap-4 rounded-xl bg-surface p-5 shadow-sm xl:flex-1">
          <h2 className="font-sans text-xl text-text-primary">
            {t("Passages confirmés")}
          </h2>
          <p className="font-sans text-sm text-text-secondary">
            {t("Évolution sur les 7 derniers jours")}
          </p>
          <WeeklyChart />
        </div>

        <div className="flex min-h-[320px] w-full min-w-0 flex-col xl:w-[450px] xl:shrink-0">
          <AlertLayout />
        </div>
      </div>
      <div className="flex flex-col gap-6 xl:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl bg-surface p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-col flex-1 gap-4">
              <h2 className="font-sans text-xl text-text-primary">
                {t("Logs récents")}
              </h2>
              <p className="font-sans text-sm text-text-secondary">
                {t("Derniers événements enregistrés par les dispositifs")}
              </p>
            </div>
            <Link
              to="/reports"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("Accéder aux rapports")}
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7 17 17 7" />
                <path d="M7 7h10v10" />
              </svg>
            </Link>
          </div>
          <TableLayout data={agentCheckpoints} />
        </div>
        <div className="flex min-h-[320px] w-full min-w-0 flex-col xl:w-[360px] xl:shrink-0">
          <AnomaliesLocationCard />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
