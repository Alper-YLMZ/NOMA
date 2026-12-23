import { useState } from "react";
import { HardDrives, ArrowClockwise } from "@phosphor-icons/react";
import { api } from "../lib/api.js";

const labels = {
  models: "Modèles de discussion et de vision",
  images: "Générateur et galerie d’images",
  studio: "Studio et environnements isolés",
  runtime: "Moteurs de calcul",
  logs: "Diagnostics et rapports",
  downloads: "Téléchargements",
  local: "Autres données locales",
};
function format(bytes) {
  const step = Math.min(
    4,
    Math.max(0, Math.floor(Math.log(bytes || 1) / Math.log(1024))),
  );
  return (
    (bytes / 1024 ** step).toLocaleString("fr-FR", {
      maximumFractionDigits: 2,
    }) +
    " " +
    ["o", "Kio", "Mio", "Gio", "Tio"][step]
  );
}

export function DiskUsage() {
  const [values, setValues] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function inspect(clean = false) {
    if (working) return;
    if (
      clean &&
      !window.confirm(
        "Effacer les archives de moteurs vérifiées et les téléchargements incomplets de plus de sept jours ? Ces téléchargements devront repartir de zéro.",
      )
    )
      return;
    setWorking(true);
    setError("");
    try {
      const data = await api(
        "disk-usage",
        clean
          ? { action: "clean", confirmed: true, version: values.version }
          : { action: "inspect" },
      );
      setValues(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="settings-section storage-audit">
      <div className="batch-heading">
        <h3>
          <HardDrives size={20} /> Espace utilisé par NOMA
        </h3>
        <button
          type="button"
          className="secondary"
          disabled={working}
          onClick={() => inspect()}
        >
          <ArrowClockwise size={16} />{" "}
          {working
            ? "Analyse…"
            : values
              ? "Actualiser"
              : "Analyser le stockage"}
        </button>
      </div>
      <p>
        Le bilan se limite aux données de cette installation. Les fichiers
        partagés par plusieurs liens sont comptés une seule fois.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {values && (
        <>
          <div className="batch-heading">
            <strong>
              {format(values.distinct_bytes)} de fichiers distincts
            </strong>
            <span>{format(values.free_bytes)} libres sur le disque</span>
          </div>
          {values.partial && (
            <small>
              Mesure partielle. Des entrées inaccessibles ou des liens ont été
              ignorés.
            </small>
          )}
          {values.logical_bytes > values.distinct_bytes && (
            <small>
              Somme des tailles affichées dans les dossiers ·{" "}
              {format(values.logical_bytes)}
            </small>
          )}
          <dl className="storage-list">
            {Object.entries(values.groups)
              .sort((a, b) => b[1] - a[1])
              .map(([key, value]) => (
                <div key={key}>
                  <dt>{labels[key]}</dt>
                  <dd>{format(value)}</dd>
                  <progress
                    aria-label={labels[key]}
                    value={value}
                    max={Math.max(1, values.distinct_bytes)}
                  />
                </div>
              ))}
          </dl>
          <p>
            Le nettoyage conserve les modèles installés, vos projets, les images
            et les discussions. Il cible uniquement les archives de moteurs
            vérifiées et les téléchargements interrompus depuis au moins sept
            jours.
          </p>
          {values.cleanable_count > 0 ? (
            <button
              type="button"
              className="secondary"
              disabled={working}
              onClick={() => inspect(true)}
            >
              Nettoyer {values.cleanable_count} fichier(s) · jusqu’à{" "}
              {format(values.cleanable_bytes)}
            </button>
          ) : (
            <small>Aucun fichier à nettoyer.</small>
          )}
          {(values.removed_bytes > 0 || values.untouched > 0) && (
            <p role="status">
              {format(values.removed_bytes)} de fichiers supprimés.
              {values.untouched > 0 &&
                " " +
                  values.untouched +
                  " fichier(s) conservé(s) par précaution."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
