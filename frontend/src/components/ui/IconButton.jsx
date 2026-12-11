import textVariant from "../../constants/textSideBar";
import ExportIcon from "../../assets/icons/exporter.svg?react";
import useLanguage from "../../context/useLanguage";

const IconButton = ({
  variant = "dashboard",
  active = false,
  onClick,
  isButton = false,
  iconSVG = ExportIcon,
  text = "button",
  className = "",
  disabled = false,
  type = "button",
}) => {
  const config = textVariant[variant];
  const { t } = useLanguage();

  if (!config) return null;

  const SelectedIcon = isButton ? iconSVG : config.icon;

  const buttonClassName = isButton
    ? "flex items-center gap-3 rounded-lg bg-primary px-4 py-3 text-surface transition hover:bg-primary/90"
    : `flex w-full items-center gap-3 rounded-lg px-4 py-3 transition ${
        active
          ? "bg-white/10 text-white"
          : " text-white hover:bg-white/10"
      }`;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${buttonClassName} ${className} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      <SelectedIcon className="w-5 h-5 shrink-0" />

      <span className="text-sm font-medium">
        {t(isButton ? text : config.text)}
      </span>
    </button>
  );
};

export default IconButton;
