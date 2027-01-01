import { tr, locale } from "../lib/i18n.js";
import { useState } from "react";
import { HardDrives, ArrowClockwise } from "@phosphor-icons/react";
import { api } from "../lib/api.js";

function format(bytes) {
  const step = Math.min(
    4,
    Math.max(0, Math.floor(Math.log(bytes || 1) / Math.log(1024))),
  );
  return (
    (bytes / 1024 ** step).toLocaleString(locale(), {
      maximumFractionDigits: 2,
    }) +
    " " +
    tr(["o", "Kio", "Mio", "Gio", "Tio"], ["B", "KiB", "MiB", "GiB", "TiB"])[
      step
    ]
  );
}

export function DiskUsage() {
  const labels = {
    models: tr("Modèles de discussion et de vision", "Chat and vision models"),
    images: tr("Générateur et galerie d’images", "Image generator and gallery"),
    studio: tr(
      "Studio et environnements isolés",
      "Studio and isolated environments",
    ),
    runtime: tr("Moteurs de calcul", "Inference engines"),
    logs: tr("Diagnostics et rapports", "Diagnostics and reports"),
    downloads: tr("Téléchargements", "Downloads"),
    local: tr("Autres données locales", "Other local data"),
  };

  const [values, setValues] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function inspect(clean = false) {
    if (working) return;
    if (
      clean &&
      !window.confirm(
        tr(
          "Effacer les archives de moteurs vérifiées et les téléchargements incomplets de plus de sept jours ? Ces téléchargements devront repartir de zéro.",
          "Remove verified engine archives and incomplete downloads more than seven days old? You’ll need to restart those downloads from scratch.",
        ),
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
          <HardDrives size={20} />
          {tr(" Espace utilisé par NOMA", " Storage used by NOMA")}
        </h3>
        <button
          type="button"
          className="secondary"
          disabled={working}
          onClick={() => inspect()}
        >
          <ArrowClockwise size={16} />{" "}
          {working
            ? tr("Analyse…", "Scanning…")
            : values
              ? tr("Actualiser", "Refresh")
              : tr("Analyser le stockage", "Analyze storage")}
        </button>
      </div>
      <p>
        {tr(
          "Le bilan se limite aux données de cette installation. Les fichiers partagés par plusieurs liens sont comptés une seule fois.",
          "Only data from this installation is included. Files with multiple hard links are counted once.",
        )}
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
              {format(values.distinct_bytes)}
              {tr(" de fichiers distincts", " in unique files")}
            </strong>
            <span>
              {format(values.free_bytes)}
              {tr(" libres sur le disque", " free on disk")}
            </span>
          </div>
          {values.partial && (
            <small>
              {tr(
                "Mesure partielle. Des entrées inaccessibles ou des liens ont été ignorés.",
                "Partial result. Some links or inaccessible items were skipped.",
              )}
            </small>
          )}
          {values.logical_bytes > values.distinct_bytes && (
            <small>
              {tr(
                "Somme des tailles affichées dans les dossiers ·",
                "Sum of file sizes shown in folders ·",
              )}{" "}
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
            {tr(
              "Le nettoyage conserve les modèles installés, vos projets, les images et les discussions. Il cible uniquement les archives de moteurs vérifiées et les téléchargements interrompus depuis au moins sept jours.",
              "Cleanup keeps your installed models, projects, images and chats. It only removes verified engine archives and downloads interrupted at least seven days ago.",
            )}
          </p>
          {values.cleanable_count > 0 ? (
            <button
              type="button"
              className="secondary"
              disabled={working}
              onClick={() => inspect(true)}
            >
              {tr("Nettoyer ", "Clean up ")}
              {values.cleanable_count}
              {tr(" fichier(s) · jusqu’à", " file(s) · up to")}{" "}
              {format(values.cleanable_bytes)}
            </button>
          ) : (
            <small>
              {tr("Aucun fichier à nettoyer.", "Nothing to clean up.")}
            </small>
          )}
          {(values.removed_bytes > 0 || values.untouched > 0) && (
            <p role="status">
              {format(values.removed_bytes)}
              {tr(" de fichiers supprimés.", " of files removed.")}
              {values.untouched > 0 &&
                " " +
                  values.untouched +
                  tr(
                    " fichier(s) conservé(s) par précaution.",
                    " file(s) kept as a precaution.",
                  )}
            </p>
          )}
        </>
      )}
    </section>
  );
}
