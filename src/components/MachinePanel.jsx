import { tr, locale } from "../lib/i18n.js";
import {
  ArrowsClockwise,
  DownloadSimple,
  CheckCircle,
} from "@phosphor-icons/react";
import { api } from "../lib/api";
import { ResourceReadings } from "./PerformancePanel";
import { useEffect, useState } from "react";
const gib = (value) =>
  `${(value / 1024 ** 3).toLocaleString(locale(), { maximumFractionDigits: 1 })} ${tr("Go", "GB")}`;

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
          <h2>
            {ready
              ? tr("Votre ordinateur est prêt", "Your computer is ready")
              : tr("Trouvons son rythme", "Find the right balance")}
          </h2>
          <p>
            {ready
              ? tr(
                  "Le calibrage est terminé. Votre profil est enregistré.",
                  "Calibration is complete. Your profile has been saved.",
                )
              : tr(
                  "Un court essai réel pour choisir le bon équilibre.",
                  "A quick test with real prompts finds the right settings.",
                )}
          </p>
        </div>
      </div>
      <dl className="hardware">
        <div>
          <dt>{tr("Processeur", "Processor")}</dt>
          <dd>{hw.cpu}</dd>
        </div>
        <div>
          <dt>{tr("Mémoire vive", "Memory")}</dt>
          <dd>
            {gib(hw.ram)}
            <span>
              {" "}
              · {gib(hw.available)}
              {tr(" disponibles", " available")}
            </span>
          </dd>
        </div>
        <div>
          <dt>{tr("Carte graphique", "Graphics card")}</dt>
          <dd>
            {hw.gpu.length
              ? hw.gpu
                  .map((g) => `${g.name}${g.vram ? ` · ${gib(g.vram)}` : ""}`)
                  .join(", ")
              : tr("Profil processeur", "CPU profile")}
          </dd>
        </div>
        {hw.battery && (
          <div>
            <dt>{tr("Alimentation", "Power source")}</dt>
            <dd>
              {tr(
                "Sur batterie · profil prudent",
                "On battery · conservative settings",
              )}
            </dd>
          </div>
        )}
      </dl>
      <ResourceReadings status={status} />
      {ready && (
        <div className="profile-summary">
          <span className="eyebrow">
            {tr("Profil validé le", "Profile verified on")}{" "}
            {new Date(status.profile.calibrated_at * 1000).toLocaleDateString(
              locale(),
            )}
          </span>
          <strong>
            {initial
              ? tr(
                  "Un profil adapté à cet ordinateur",
                  "A profile for this computer",
                )
              : status.profile.model.name}
          </strong>
          <p>
            {status.profile.backend !== "cpu"
              ? tr("Accélération graphique", "GPU acceleration")
              : tr("Processeur", "Processor")}{" "}
            · {status.profile.tokens_per_second.toLocaleString(locale())}{" "}
            {tr("tokens/s sur le court essai", "tokens/s in the short test")}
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
                      ` · ${row.tokens_per_second.toLocaleString(locale())} t/s`}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <small>
            {tr(
              "Studio compare aussi le débit sur un projet et le temps de chargement.",
              "Studio also compares throughput on a project and model load times.",
            )}
          </small>
        </div>
      )}
      {!job.active && (!ready || !initial) && (
        <fieldset className="calibration-selector">
          <legend>{tr("Protocole de calibrage", "Calibration method")}</legend>
          <label>
            <input
              type="radio"
              name="calibration"
              checked={depth === "quick"}
              onChange={() => setDepth("quick")}
            />{" "}
            {tr("Rapide · préparer la discussion", "Quick · get ready to chat")}
          </label>
          <label>
            <input
              type="radio"
              name="calibration"
              checked={depth === "full"}
              onChange={() => setDepth("full")}
            />{" "}
            {tr(
              "Complet · comparer les modèles admissibles",
              "Full · compare compatible models",
            )}
          </label>
          {depth === "full" && (
            <div role="status">
              {planError ||
                (plan ? (
                  <>
                    <strong>
                      {plan.models.length}
                      {tr(" modèles · ", " models · ")}
                      {plan.backends.join(" / ")} · {plan.exercises}
                      {tr(
                        " exercices par couple modèle/moteur",
                        " tasks per model and engine pair",
                      )}
                    </strong>
                    <p>
                      {tr("Téléchargements estimés ", "Estimated download ")}
                      {gib(plan.download_bytes)}
                      {tr(". Espace libre ", ". Free space ")}
                      {gib(plan.disk_free_bytes)}
                      {tr(" sur", " of")} {gib(plan.disk_budget_bytes)}
                      {tr(
                        " requis avec la réserve de décompression.",
                        " required, including space for extraction.",
                      )}
                    </p>
                    <p>
                      {plan.estimated_seconds != null
                        ? tr(
                            `Environ ${Math.ceil(plan.estimated_seconds / 60)} min de génération, estimation fondée sur les essais de ce PC.`,
                            `About ${Math.ceil(plan.estimated_seconds / 60)} min of generation, based on tests on this computer.`,
                          )
                        : tr(
                            `Première mesure sur cette configuration. Budget maximal de calcul : ${Math.ceil(plan.max_test_seconds / 60)} min.`,
                            `First test on this configuration. Allow up to ${Math.ceil(plan.max_test_seconds / 60)} min of processing time.`,
                          )}{" "}
                      {tr(
                        "Téléchargement et refroidissement en supplément.",
                        "Downloads and cooling take extra time.",
                      )}{" "}
                      {plan.cached_protocols || 0}
                      {tr(
                        " protocoles réutilisables. Relancer reprend les couples modèle et moteur déjà mesurés dans les mêmes conditions.",
                        " test results can be reused. Restarting keeps results measured under the same conditions for each model and engine pair.",
                      )}
                    </p>
                  </>
                ) : (
                  tr(
                    "Lecture du catalogue et de l’espace disponible…",
                    "Checking the catalog and free disk space…",
                  )
                ))}
            </div>
          )}
        </fieldset>
      )}
      {!ready && primary && depth === "quick" && (
        <div className="install-plan">
          <span className="eyebrow">
            {tr("Préparation automatique", "Automatic setup")}
          </span>
          <strong>
            {status.companion
              ? tr("Deux profils complémentaires", "Two complementary profiles")
              : tr("Un profil pour commencer", "One profile to get started")}
          </strong>
          <p>
            {gib(primary.size + (status.companion?.size || 0))}
            {tr(
              " de fichiers au maximum, plus le moteur.",
              " maximum download, plus the engine.",
            )}
          </p>
          <small>
            {tr(
              "Les fichiers vérifiés sont réutilisés. NOMA chronomètre les réponses courtes puis compare les modèles sur trois problèmes de raisonnement.",
              "Verified files are reused. NOMA times short responses, then compares models on three reasoning tasks.",
            )}
          </small>
        </div>
      )}
      {!primary && (
        <div className="error">
          {tr(
            "Il manque de la mémoire disponible. Fermez quelques applications puis réessayez.",
            "There isn’t enough free memory. Close some apps and try again.",
          )}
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
                {tr("Étape ", "Step ")}
                {job.step}
                {tr(" sur ", " of ")}
                {job.steps} · {job.step_label}
              </strong>
              <progress
                aria-label={tr("Progression globale", "Overall progress")}
                value={job.overall}
                max={100}
              />
              <small>
                {tr("Ensemble du protocole · ", "Full test · ")}
                {job.overall.toLocaleString(locale())} %
              </small>
            </div>
          )}
          {job.phase === "download" ? (
            <>
              {job.model_file && (
                <small className="transfer-name">{job.model_file}</small>
              )}
              <progress
                aria-label={tr("Fichier en cours", "Current file")}
                value={job.progress}
                max={100}
              />
              <small>
                {job.downloaded
                  ? `${gib(job.downloaded)} / ${gib(job.total)} · `
                  : ""}
                {job.progress.toLocaleString(locale())} %
                {job.remaining_seconds != null && (
                  <>
                    {" "}
                    {tr("· environ", "· about")}{" "}
                    {job.remaining_seconds > 60
                      ? Math.ceil(job.remaining_seconds / 60) + " min"
                      : job.remaining_seconds + " s"}{" "}
                    {tr("pour ce fichier", "for this file")}
                  </>
                )}
              </small>
            </>
          ) : job.exercise ? (
            <progress
              aria-label={tr(
                "Avancement du protocole en cours",
                "Current test progress",
              )}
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
            {tr("Interrompre", "Stop")}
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
                {tr("Commencer à discuter", "Start chatting")}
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
                {ready
                  ? tr("Recalibrer", "Recalibrate")
                  : tr("Lancer le benchmark", "Run benchmark")}
              </button>
            )}
          </div>
        </>
      )}
      <p className="safety-note">
        {tr(
          "Aucun pilote ni réglage système modifié. Les essais sont courts et vous pouvez les arrêter. Une connexion sert au téléchargement initial ; les réponses fonctionnent ensuite hors ligne.",
          "No drivers or system settings are changed. You can stop the tests at any time. The initial download requires internet. After that, you can chat offline.",
        )}
      </p>
    </>
  );
}
