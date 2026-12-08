import {
  ArrowsClockwise,
  DownloadSimple,
  CheckCircle,
} from "@phosphor-icons/react";
import { api } from "../lib/api";
import { ResourceReadings } from "./PerformancePanel";
const gib = (value) =>
  `${(value / 1024 ** 3).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go`;

export function MachinePanel({
  status,
  busy,
  setup,
  act,
  initial = false,
  onContinue,
}) {
  const ready = !!status.profile;
  const job = status.job;
  const hw = status.hardware;
  const primary = status.recommended;
  return (
    <>
      <div className="machine-heading">
        {ready ? (
          <CheckCircle size={31} weight="light" />
        ) : (
          <ArrowsClockwise size={31} weight="light" />
        )}
        <div>
          <h2>{ready ? "Votre ordinateur est prêt" : "Trouvons son rythme"}</h2>
          <p>
            {ready
              ? "Le calibrage est terminé. Votre profil est enregistré."
              : "Un court essai réel pour choisir le bon équilibre."}
          </p>
        </div>
      </div>
      <dl className="hardware">
        <div>
          <dt>Processeur</dt>
          <dd>{hw.cpu}</dd>
        </div>
        <div>
          <dt>Mémoire vive</dt>
          <dd>
            {gib(hw.ram)}
            <span> · {gib(hw.available)} disponibles</span>
          </dd>
        </div>
        <div>
          <dt>Carte graphique</dt>
          <dd>
            {hw.gpu.length
              ? hw.gpu
                  .map((g) => `${g.name}${g.vram ? ` · ${gib(g.vram)}` : ""}`)
                  .join(", ")
              : "Profil processeur"}
          </dd>
        </div>
        {hw.battery && (
          <div>
            <dt>Alimentation</dt>
            <dd>Sur batterie · profil prudent</dd>
          </div>
        )}
      </dl>
      <ResourceReadings status={status} />
      {ready && (
        <div className="profile-summary">
          <span className="eyebrow">
            Profil validé le{" "}
            {new Date(status.profile.calibrated_at * 1000).toLocaleDateString(
              "fr-FR",
            )}
          </span>
          <strong>
            {initial
              ? "Un profil adapté à cet ordinateur"
              : status.profile.model.name}
          </strong>
          <p>
            {status.profile.backend !== "cpu"
              ? "Accélération graphique"
              : "Processeur"}{" "}
            · {status.profile.tokens_per_second.toLocaleString("fr-FR")}{" "}
            tokens/s sur le court essai
          </p>
          <small>
            Les détails des modèles sont consultables dans Réglages.
          </small>
        </div>
      )}
      {!ready && primary && (
        <div className="install-plan">
          <span className="eyebrow">Préparation automatique</span>
          <strong>
            {status.companion
              ? "Deux profils complémentaires"
              : "Un profil pour commencer"}
          </strong>
          <p>
            {gib(primary.size + (status.companion?.size || 0))} de fichiers au
            maximum, plus le moteur.
          </p>
          <small>
            Les fichiers déjà vérifiés sont réutilisés. Aucun catalogue à
            parcourir : NOMA choisit selon cet ordinateur, puis mesure sa
            sélection.
          </small>
        </div>
      )}
      {!primary && (
        <div className="error">
          Il manque de la mémoire disponible. Fermez quelques applications puis
          réessayez.
        </div>
      )}
      {job.active ? (
        <div className="job" role="status">
          <div className="job-label">
            <span className="pulse" />
            <strong>{job.message}</strong>
          </div>
          {job.phase === "download" ? (
            <>
              <progress value={job.progress} max={100} />
              <small>
                {job.downloaded
                  ? `${gib(job.downloaded)} / ${gib(job.total)} · `
                  : ""}
                {job.progress.toLocaleString("fr-FR")} %
              </small>
            </>
          ) : (
            <div className="indeterminate-progress" />
          )}
          <button
            className="secondary"
            onClick={() => act(() => api("cancel", {}))}
          >
            Interrompre
          </button>
        </div>
      ) : (
        <>
          {["error", "cancelled"].includes(job.phase) && (
            <div
              className={job.phase === "error" ? "error" : "notice"}
              role="alert"
            >
              {job.message}
            </div>
          )}
          <div className="dialog-actions">
            {ready && onContinue && (
              <button className="primary" onClick={onContinue}>
                Commencer à discuter
              </button>
            )}
            {(!ready || !initial) && (
              <button
                className={ready ? "secondary" : "primary"}
                disabled={!primary || busy}
                onClick={() => setup(false)}
              >
                {ready ? (
                  <ArrowsClockwise size={18} />
                ) : (
                  <DownloadSimple size={18} />
                )}{" "}
                {ready ? "Recalibrer" : "Lancer le benchmark"}
              </button>
            )}
          </div>
        </>
      )}
      <p className="safety-note">
        Aucun pilote ni réglage système modifié. Les essais sont courts et vous
        pouvez les arrêter. Une connexion sert au téléchargement initial ; les
        réponses fonctionnent ensuite hors ligne.
      </p>
    </>
  );
}
