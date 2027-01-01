import { tr, locale } from "../lib/i18n.js";
import { useState } from "react";

export function StudioImportScope({
  entries,
  fileSlots,
  freeBytes,
  disabled,
  onAccept,
  onCancel,
}) {
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = entries.filter(({ path }) =>
    terms.every((term) => path.toLowerCase().includes(term)),
  );
  const bytes = matches.reduce((size, item) => size + item.file.size, 0);
  const megabytes = new Intl.NumberFormat(locale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const fits =
    matches.length > 0 && matches.length <= fileSlots && bytes <= freeBytes;
  return (
    <section className="studio-import-scope" aria-labelledby="scope-heading">
      <h3 id="scope-heading">
        {tr("Choisir les sources à importer", "Choose source files to import")}
      </h3>
      <p>
        {entries.length}{" "}
        {tr(
          "fichiers compatibles dans la sélection. Cette copie peut encore accueillir",
          entries.length === 1
            ? "compatible file selected. This copy can still hold"
            : "compatible files selected. This copy can still hold",
        )}{" "}
        {fileSlots}{" "}
        {tr("fichiers et", fileSlots === 1 ? "file and" : "files and")}{" "}
        {megabytes.format(freeBytes / 1000000)} {tr("Mo.", "MB.")}
      </p>
      <label>
        {tr("Filtrer les chemins à importer", "Filter paths to import")}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr(
            "src/calcul ou test_puissance.py",
            "src/calculation or test_power.py",
          )}
        />
      </label>
      <p role="status">
        {matches.length}{" "}
        {tr(
          "fichiers retenus ·",
          matches.length === 1 ? "file selected ·" : "files selected ·",
        )}{" "}
        {megabytes.format(bytes / 1000000)} {tr("Mo", "MB")}
      </p>
      <details>
        <summary>
          {tr("Voir les chemins retenus", "View selected paths")}
        </summary>
        <ul>
          {matches.slice(0, 40).map(({ path }) => (
            <li key={path}>{path}</li>
          ))}
        </ul>
        {matches.length > 40 && (
          <p>
            {tr(
              "Les 40 premiers chemins sont affichés.",
              "Showing the first 40 paths.",
            )}
          </p>
        )}
      </details>
      <div className="workbench-actions">
        <button
          className="primary"
          disabled={disabled || !fits}
          onClick={() => onAccept(matches)}
        >
          {tr("Importer cette sélection", "Import selection")}
        </button>
        <button className="secondary" disabled={disabled} onClick={onCancel}>
          {tr("Annuler", "Cancel")}
        </button>
      </div>
    </section>
  );
}
