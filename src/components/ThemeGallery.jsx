import { useEffect, useState } from "react";
import { THEMES, resolveTheme } from "../lib/theme.js";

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
      <legend>Thème</legend>
      {THEMES.map(([id, name]) => (
        <label key={id} className="theme-card">
          <input
            type="radio"
            name="theme"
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
