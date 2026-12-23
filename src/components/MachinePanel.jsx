import {
  ArrowsClockwise,
  DownloadSimple,
  CheckCircle,
} from "@phosphor-icons/react";
import { api } from "../lib/api";
import { ResourceReadings } from "./PerformancePanel";
import { useEffect, useState } from "react";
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
  const [depth, setDepth] = useState("quick");
  const [plan, setPlan] = useState(null);
  const [planError, setPlanError] = useState("");
  useEffect(() => {
    if (depth !== "full" || job.active) return;
    let active = true;
    setPlan(null);
    setPlanError("");
    api("calibration-plan")
      .then((value) => {
        if (active) setPlan(value);
      })
      .catch((error) => {
        if (active) setPlanError(error.message);
      });
    return () => {
      active = false;
    };
  }, [depth, job.active]);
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
          {status.profile.levels && (
            <dl className="calibrated-modes">
              {Object.entries(status.profile.levels).map(([level, row]) => (
                <div key={level}>
                  <dt>{status.modes[level]?.label ?? level}</dt>
                  <dd>
                    {status.alternatives.find(
                      (item) => item.id === row.model_id,
                    )?.name ?? row.model_id}
                    {" · "}
                    {row.backend.toUpperCase()}
                    {row.tokens_per_second != null &&
                      ` · ${row.tokens_per_second.toLocaleString("fr-FR")} t/s`}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <small>
            Studio compare aussi le débit sur un projet et le temps de
            chargement.
          </small>
        </div>
      )}
      {!job.active && (!ready || !initial) && (
        <fieldset className="calibration-selector">
          <legend>Protocole de calibrage</legend>
          <label>
            <input
              type="radio"
              name="calibration"
              checked={depth === "quick"}
              onChange={() => setDepth("quick")}
            />{" "}
            Rapide · préparer la discussion
          </label>
          <label>
            <input
              type="radio"
              name="calibration"
              checked={depth === "full"}
              onChange={() => setDepth("full")}
            />{" "}
            Complet · comparer les modèles admissibles
          </label>
          {depth === "full" && (
            <div role="status">
              {planError ||
                (plan ? (
                  <>
                    <strong>
                      {plan.models.length} modèles · {plan.backends.join(" / ")}{" "}
                      · {plan.exercises} exercices par couple modèle/moteur
                    </strong>
                    <p>
                      Téléchargements estimés {gib(plan.download_bytes)}. Espace
                      libre {gib(plan.disk_free_bytes)} sur{" "}
                      {gib(plan.disk_budget_bytes)} requis avec la réserve de
                      décompression.
                    </p>
                    <p>
                      {plan.estimated_seconds != null
                        ? `Environ ${Math.ceil(plan.estimated_seconds / 60)} min de génération, estimation fondée sur les essais de ce PC.`
                        : `Première mesure sur cette configuration. Budget maximal de calcul : ${Math.ceil(plan.max_test_seconds / 60)} min.`}{" "}
                      Téléchargement et refroidissement en supplément.{" "}
                      {plan.cached_protocols || 0} protocoles réutilisables.
                      Relancer reprend les couples modèle et moteur déjà mesurés
                      dans les mêmes conditions.
                    </p>
                  </>
                ) : (
                  "Lecture du catalogue et de l’espace disponible…"
                ))}
            </div>
          )}
        </fieldset>
      )}
      {!ready && primary && depth === "quick" && (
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
            Les fichiers vérifiés sont réutilisés. NOMA chronomètre les réponses
            courtes puis compare les modèles sur trois problèmes de
            raisonnement.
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
          {job.overall != null && (
            <div className="calibration-progress">
              <strong>
                Étape {job.step} sur {job.steps} · {job.step_label}
              </strong>
              <progress
                aria-label="Progression globale"
                value={job.overall}
                max={100}
              />
              <small>
                Ensemble du protocole · {job.overall.toLocaleString("fr-FR")} %
              </small>
            </div>
          )}
          {job.phase === "download" ? (
            <>
              {job.model_file && (
                <small className="transfer-name">{job.model_file}</small>
              )}
              <progress
                aria-label="Fichier en cours"
                value={job.progress}
                max={100}
              />
              <small>
                {job.downloaded
                  ? `${gib(job.downloaded)} / ${gib(job.total)} · `
                  : ""}
                {job.progress.toLocaleString("fr-FR")} %
                {job.remaining_seconds != null && (
                  <>
                    {" "}
                    · environ{" "}
                    {job.remaining_seconds > 60
                      ? Math.ceil(job.remaining_seconds / 60) + " min"
                      : job.remaining_seconds + " s"}{" "}
                    pour ce fichier
                  </>
                )}
              </small>
            </>
          ) : job.exercise ? (
            <progress
              aria-label="Avancement du protocole en cours"
              value={job.progress}
              max={100}
            />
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
                disabled={
                  !primary ||
                  busy ||
                  (depth === "full" &&
                    (!plan ||
                      !plan.pairs ||
                      plan.disk_free_bytes < plan.disk_budget_bytes))
                }
                onClick={() => setup(false, depth)}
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
