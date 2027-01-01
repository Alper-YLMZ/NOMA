import { tr } from "../lib/i18n.js";
import { useEffect, useState } from "react";
import { themeOptions, resolveTheme } from "../lib/theme.js";

export function ThemeGallery({ value, onChange }) {
  const [dark, setDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <fieldset className="theme-gallery">
      <legend>{tr("Thème", "Theme")}</legend>
      {themeOptions().map(([id, name]) => (
        <label key={id} className="theme-card">
          <input
            type="radio"
            name="theme"
            value={id}
            checked={id === value}
            onChange={() => onChange(id)}
          />
          <span
            className="theme-mini"
            data-palette={resolveTheme(id, dark)}
            aria-hidden="true"
          >
            <i />
            <b />
            <em />
          </span>
          <span>{name}</span>
        </label>
      ))}
    </fieldset>
  );
}
