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
  const fits =
    matches.length > 0 && matches.length <= fileSlots && bytes <= freeBytes;
  return (
    <section className="studio-import-scope" aria-labelledby="scope-heading">
      <h3 id="scope-heading">Choisir les sources à importer</h3>
      <p>
        {entries.length} fichiers compatibles dans la sélection. Cette copie
        peut encore accueillir {fileSlots} fichiers et{" "}
        {(freeBytes / 1000000).toFixed(2)} Mo.
      </p>
      <label>
        Filtrer les chemins à importer
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="src/calcul ou test_puissance.py"
        />
      </label>
      <p role="status">
        {matches.length} fichiers retenus · {(bytes / 1000000).toFixed(2)} Mo
      </p>
      <details>
        <summary>Voir les chemins retenus</summary>
        <ul>
          {matches.slice(0, 40).map(({ path }) => (
            <li key={path}>{path}</li>
          ))}
        </ul>
        {matches.length > 40 && <p>Les 40 premiers chemins sont affichés.</p>}
      </details>
      <div className="workbench-actions">
        <button
          className="primary"
          disabled={disabled || !fits}
          onClick={() => onAccept(matches)}
        >
          Importer cette sélection
        </button>
        <button className="secondary" disabled={disabled} onClick={onCancel}>
          Annuler
        </button>
      </div>
    </section>
  );
}
