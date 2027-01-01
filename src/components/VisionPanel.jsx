import { tr, locale } from "../lib/i18n.js";
import { api } from "../lib/api.js";
const size = (value) =>
  `${(value / 1024 ** 2).toLocaleString(locale(), { maximumFractionDigits: 0 })} ${tr("Mo", "MB")}`;

export function VisionPanel({ status, act, busy }) {
  const storage = status.vision_storage;
  const job = status.job;
  return (
    <section className="vision-panel">
      <p className="dialog-intro">
        {tr(
          "Décrivez une photo, lisez un schéma ou posez une question sur une image. L’analyse se fait sur cet ordinateur, sans envoi à un service d’IA.",
          "Describe a photo, read a diagram or ask about an image. Analysis runs on this computer without sending the image to an AI service.",
        )}
      </p>
      <div className="capability-state">
        <span className={`status-dot ${status.vision_ready ? "online" : ""}`} />
        <strong>
          {status.vision_ready
            ? tr("Analyse d’images prête", "Image analysis ready")
            : tr("Complément visuel à préparer", "Vision add-on required")}
        </strong>
      </div>
      {storage ? (
        <>
          <dl className="settings-facts">
            <div>
              <dt>{tr("Modèle adapté", "Compatible model")}</dt>
              <dd>{storage.model}</dd>
            </div>
            <div>
              <dt>
                {tr(
                  "Complément visuel à télécharger",
                  "Vision add-on download",
                )}
              </dt>
              <dd>{size(storage.projector_bytes)}</dd>
            </div>
            <div>
              <dt>{tr("Modèle texte à télécharger", "Text model download")}</dt>
              <dd>{size(storage.model_bytes)}</dd>
            </div>
            <div>
              <dt>{tr("Total restant à télécharger", "Remaining download")}</dt>
              <dd>{size(storage.total_bytes)}</dd>
            </div>
            <div>
              <dt>{tr("Stockage disponible", "Available storage")}</dt>
              <dd>{size(storage.free_bytes)}</dd>
            </div>
          </dl>
          <small className="path">{storage.directory}</small>
          {job.active ? (
            <div className="capability-progress" role="status">
              <p>{job.message}</p>
              <progress max="100" value={job.progress || 0} />
              <button
                className="text-button"
                onClick={() => act(() => api("cancel", {}))}
              >
                {tr("Interrompre la préparation", "Stop setup")}
              </button>
            </div>
          ) : (
            job.phase === "error" && (
              <p className="error" role="alert">
                {job.message}
              </p>
            )
          )}
          {!status.vision_ready && (
            <button
              className="primary"
              disabled={
                busy ||
                job.active ||
                storage.free_bytes < storage.total_bytes + 512 * 1024 ** 2
              }
              onClick={() => act(() => api("vision", {}))}
            >
              {job.phase === "error"
                ? tr("Réessayer la préparation", "Retry setup")
                : tr("Préparer l’analyse d’images", "Set up image analysis")}
            </button>
          )}
          {storage.free_bytes < storage.total_bytes + 512 * 1024 ** 2 && (
            <p role="alert">
              {tr(
                "Libérez de l’espace pour le téléchargement et sa marge de préparation de 512 Mo.",
                "Free up enough space for the download and a 512 MB setup buffer.",
              )}
            </p>
          )}
          {status.vision_ready && (
            <details>
              <summary>
                {tr("Retirer cette capacité", "Remove image analysis")}
              </summary>
              <p>
                {tr(
                  "Le complément visuel sera supprimé. Les modèles texte partagés et les conversations seront conservés.",
                  "The vision add-on will be removed. Shared text models and chats will be kept.",
                )}
              </p>
              <button
                className="text-button danger"
                disabled={busy || job.active}
                onClick={() => act(() => api("vision", { remove: true }))}
              >
                {tr("Retirer le complément visuel (", "Remove vision add-on (")}
                {size(storage.installed_projector_bytes)})
              </button>
            </details>
          )}
        </>
      ) : (
        <p className="notice">
          {tr(
            "Cette capacité demande un calibrage terminé, au moins 8 Go de RAM et une marge de mémoire disponible. Elle reste facultative.",
            "This optional feature needs a completed calibration, at least 8 GB of RAM and enough memory available.",
          )}
        </p>
      )}
      <p className="safety-note">
        {tr(
          "PNG, JPEG et WebP · une image par message, réduite à 768 pixels. Seule la plus récente est relue. L’analyse peut être lente ou erronée ; les diagrammes complexes et le petit texte restent difficiles pour les modèles compacts.",
          "PNG, JPEG and WebP · one image per message, resized to 768 pixels. Only the latest image is read again. Analysis can be slow or inaccurate. Small text and complex diagrams are difficult for compact models.",
        )}
      </p>
    </section>
  );
}
