import Profile from "./layout/Profile";
import System from "./layout/System";
import { useOutletContext } from "react-router";
import PageHeader from "../../components/layout/PageHeader";

const Settings = () => {
  const { onProfilePhotoUpdated } = useOutletContext();

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="Paramètres"
        description="Gérez votre profil, vos préférences d'affichage et la langue."
      />
      <div className="flex min-w-0 flex-col items-stretch gap-4 xl:flex-row xl:gap-6">
        <Profile onProfilePhotoUpdated={onProfilePhotoUpdated} />
        <System />
      </div>
    </div>
  );
};

export default Settings;
