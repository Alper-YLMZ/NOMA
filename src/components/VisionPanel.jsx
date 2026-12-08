import { api } from "../lib/api.js";
const size = (value) =>
  `${(value / 1024 ** 2).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} Mo`;

export function VisionPanel({ status, act, busy }) {
  const storage = status.vision_storage;
  const job = status.job;
  return (
    <section className="vision-panel">
      <p className="dialog-intro">
        Décrivez une photo, lisez un schéma ou posez une question sur une image.
        L’analyse se fait sur cet ordinateur, sans envoi à un service d’IA.
      </p>
      <div className="capability-state">
        <span className={`status-dot ${status.vision_ready ? "online" : ""}`} />
        <strong>
          {status.vision_ready
            ? "Analyse d’images prête"
            : "Complément visuel à préparer"}
        </strong>
      </div>
      {storage ? (
        <>
          <dl className="settings-facts">
            <div>
              <dt>Modèle adapté</dt>
              <dd>{storage.model}</dd>
            </div>
            <div>
              <dt>Complément visuel à télécharger</dt>
              <dd>{size(storage.projector_bytes)}</dd>
            </div>
            <div>
              <dt>Modèle texte à télécharger</dt>
              <dd>{size(storage.model_bytes)}</dd>
            </div>
            <div>
              <dt>Total restant à télécharger</dt>
              <dd>{size(storage.total_bytes)}</dd>
            </div>
            <div>
              <dt>Stockage disponible</dt>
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
                Interrompre la préparation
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
                ? "Réessayer la préparation"
                : "Préparer l’analyse d’images"}
            </button>
          )}
          {storage.free_bytes < storage.total_bytes + 512 * 1024 ** 2 && (
            <p role="alert">
              Libérez de l’espace pour le téléchargement et sa marge de
              préparation de 512 Mo.
            </p>
          )}
          {status.vision_ready && (
            <details>
              <summary>Retirer cette capacité</summary>
              <p>
                Le complément visuel sera supprimé. Les modèles texte partagés
                et les conversations seront conservés.
              </p>
              <button
                className="text-button danger"
                disabled={busy || job.active}
                onClick={() => act(() => api("vision", { remove: true }))}
              >
                Retirer le complément visuel (
                {size(storage.installed_projector_bytes)})
              </button>
            </details>
          )}
        </>
      ) : (
        <p className="notice">
          Cette capacité demande un calibrage terminé, au moins 8 Go de RAM et
          une marge de mémoire disponible. Elle reste facultative.
        </p>
      )}
      <p className="safety-note">
        PNG, JPEG et WebP · une image par message, réduite à 768 pixels. Seule
        la plus récente est relue. L’analyse peut être lente ou erronée ; les
        diagrammes complexes et le petit texte restent difficiles pour les
        modèles compacts.
      </p>
    </section>
  );
}
