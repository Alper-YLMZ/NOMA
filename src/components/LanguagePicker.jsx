import { Translate } from "@phosphor-icons/react";
import { tr } from "../lib/i18n.js";

export function LanguagePicker({ value, onChange, saving }) {
  return (
    <label className="language-picker">
      <Translate size={18} aria-hidden="true" />
      <select
        aria-label={tr("Langue de l’interface", "Interface language")}
        value={value}
        disabled={saving}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="system">
          {tr("Suivre Windows", "Use Windows language")}
        </option>
        <option lang="en" value="en">
          English
        </option>
        <option lang="fr" value="fr">
          Français
        </option>
      </select>
    </label>
  );
}
