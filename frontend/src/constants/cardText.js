import checkIcon from "../assets/icons/verify.svg?react";
import airdropIcon from "../assets/icons/airdrop.svg?react";
import departmentsIcon from "../assets/icons/users-outlined.svg?react";
import alertIcon from "../assets/icons/alert-outlined.svg?react";

const cardTextVariant = {
  ronde_confirm: {
    icon: checkIcon,
    text: "Rondes confirmées aujourd'hui",
    color: "text-success",
  },

  device_actif_count: {
    icon: airdropIcon,
    text: "Dispositifs actifs",
    color: "text-primary",
  },

  departement_total: {
    icon: departmentsIcon,
    text: "Total des départements",
    color: "text-primary",
    subtitle: "Actifs et inactifs",
  },

  alert_total: {
    icon: alertIcon,
    text: "Total des alertes",
    color: "text-primary",
  },
};

export default cardTextVariant;
