import { NavLink, useNavigate } from "react-router";
import LogOutButton from "../ui/LogOutButton";
import logo from "../../assets/images/logo.jpg";
import authService from "../../service/authService";
import toast from "react-hot-toast";
import useLanguage from "../../context/useLanguage";
import textVariant from "../../constants/textSideBar";

const navigationItems = [
  { variant: "dashboard", label: "Tableau de bord", to: "/dashboard" },
  { variant: "departements", label: "Départements", to: "/departements" },
  { variant: "alerts", label: "Gestion des alertes", to: "/alertes" },
  { variant: "pointageRules", label: "Règles de pointage", to: "/regles-pointage" },
  { variant: "agents", label: "Agents", to: "/agents" },
  { variant: "device", label: "Appareils", to: "/devices" },
  { variant: "location", label: "Points de contrôle", to: "/locations" },
  { variant: "logs", label: "Rapports", to: "/reports" },
  { variant: "setting", label: "Paramètres", to: "/settings" },
];

const SideBar = ({ onNavigate }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const handleLogout = async () => {
    try {
      await authService.logout();
      toast.success(t("Déconnexion réussie."));
    } catch (error) {
      console.error("Erreur lors de la déconnexion :", error);

      toast.error(
        error.response?.data?.message || t("Erreur lors de la déconnexion."),
      );
    } finally {
      navigate("/signin", { replace: true });
    }
  };

  return (
    <aside className="flex flex-col w-64 h-full min-h-0 p-4 border-r shrink-0 border-text-muted bg-[#1A2B4C]">
      <nav
        className="flex flex-col flex-1 gap-2 overflow-y-auto"
        aria-label={t("Navigation principale")}
      >
        <div className="flex flex-row items-center gap-2 pb-4">
          <img src={logo} alt="" className="h-8 w-8" />
          <span className="font-['Salsa',_sans-serif] text-3xl font-bold text-white">
            Rond<span className="font-mono text-primary">ix</span>
          </span>
        </div>
        {navigationItems.map((item) => {
          const Icon = textVariant[item.variant]?.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isActive
                    ? "bg-white/10 text-white ring-1 ring-inset ring-white/10"
                    : "text-white/80 hover:bg-white/10 hover:text-white"
                }`
              }
              onClick={onNavigate}
            >
              {Icon && <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />}
              <span>{t(item.label)}</span>
            </NavLink>
          );
        })}
      </nav>

      <LogOutButton onClick={handleLogout} />
    </aside>
  );
};

export default SideBar;
