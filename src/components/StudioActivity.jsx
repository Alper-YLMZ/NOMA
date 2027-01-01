import { tr, locale } from "../lib/i18n.js";
import { useEffect, useState } from "react";
import {
  CheckCircle,
  Clock,
  Stop,
  Stack,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { api } from "../lib/api.js";
import {
  evidenceLocation,
  findingText,
  reviewReason,
  studioLabel,
} from "../lib/studioMessages.js";
import { Markdown } from "./Markdown.jsx";

const number = (value) => value.toLocaleString(locale());
export function ComponentsChoice({ checked, onChange, disabled }) {
  return (
    <label className="studio-composition">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        {tr(
          "Utiliser les composants locaux compatibles",
          "Use compatible local components",
        )}
        <small>
          {checked
            ? tr(
                "Le modèle peut assembler des modules prêts à l’emploi et en rédiger les contenus. Les sources restent modifiables.",
                "The model can combine ready-made modules and write their content. You can edit the source files.",
              )
            : tr(
                "Le modèle rédigera chaque fichier. Cette option peut prendre plus de temps.",
                "The model will write each file from scratch. This can take longer.",
              )}
        </small>
      </span>
    </label>
  );
}

function elapsed(start) {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - start));
  return (
    Math.floor(seconds / 60) +
    " min " +
    String(seconds % 60).padStart(2, "0") +
    " s"
  );
}

function DraftFiles({ draft }) {
  const [picked, setPicked] = useState(null);
  const items = Object.keys(draft.files);
  const current = items.includes(picked) ? picked : items[0];
  return (
    <details>
      <summary>
        {tr(
          "Consulter la demande et les fichiers enregistrés",
          "View the request and saved files",
        )}
      </summary>
      <p>{draft.task}</p>
      {items.length > 0 && (
        <>
          <select
            aria-label={tr(
              "Fichier enregistré dans le brouillon",
              "File saved in draft",
            )}
            value={current}
            onChange={(event) => setPicked(event.target.value)}
          >
            {items.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <pre>{draft.files[current]}</pre>
        </>
      )}
      {draft.partial && (
        <>
          <p>
            {tr("Copie incomplète ·", "Incomplete copy ·")} {draft.partial.path}
          </p>
          <pre>{draft.partial.text}</pre>
        </>
      )}
      {draft.errors?.slice(-3).map((error, i) => (
        <p key={i}>
          {error.stage} · {error.message}
        </p>
      ))}
    </details>
  );
}

export function StudioActivity({
  project,
  pending,
  onStop,
  onResume,
  onDiscard,
  canResume,
  onRefresh,
}) {
  const [progress, setProgress] = useState(null);
  const [offline, setOffline] = useState(false);
  const id = project.id;
  const draft = project.draft;
  const tracking = ["propose", "develop", "review"].includes(pending);
  useEffect(() => {
    let timer,
      cancelled = false,
      wasActive = false;
    const poll = async () => {
      try {
        const { activity } = await api("studio", { action: "progress", id });
        if (cancelled) return;
        setOffline(false);
        setProgress(activity);
        if (!activity && wasActive && !tracking) onRefresh(id);
        wasActive = Boolean(activity);
      } catch {
        if (!cancelled) setOffline(true);
      }
      if (!cancelled && (tracking || wasActive)) timer = setTimeout(poll, 750);
    };
    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, tracking, onRefresh]);
  if (progress || tracking) {
    const current = progress?.path;
    const step = progress?.step;
    const total = progress?.total;
    return (
      <section
        className="studio-activity"
        aria-label={tr("Travail en cours", "Work in progress")}
      >
        <div className="batch-heading">
          <div className="batch-copy">
            <strong role="status">
              {progress?.phase || tr("Préparation locale", "Preparing locally")}
              {step > 0 && total
                ? " · " + step + tr(" sur ", " of ") + total
                : ""}
            </strong>
            <span>
              {[progress?.model, progress?.backend?.toUpperCase(), current]
                .filter(Boolean)
                .join(" · ") ||
                tr(
                  "Ouverture de la copie de travail",
                  "Opening the working copy",
                )}
            </span>
          </div>
          {progress && (
            <span className="batch-time">
              <Clock size={16} /> {elapsed(progress.started)}
            </span>
          )}
          <button
            type="button"
            className="secondary"
            disabled={
              progress?.stopping ||
              progress?.committed ||
              (!progress && pending !== "develop")
            }
            onClick={() => onStop(progress?.id)}
          >
            <Stop weight="fill" size={14} />{" "}
            {progress?.stopping
              ? tr("Arrêt en cours", "Stopping")
              : tr("Arrêter la tâche", "Stop task")}
          </button>
        </div>
        {total > 0 && step > 0 ? (
          <progress
            aria-label={tr("Étapes terminées", "Completed steps")}
            max={total}
            value={step - 1}
          />
        ) : (
          <progress aria-label={tr("Traitement en cours", "Processing")} />
        )}
        <small>
          {offline
            ? tr(
                "Suivi temporairement indisponible.",
                "Progress temporarily unavailable.",
              )
            : [
                progress?.message,
                progress?.attempt > 1 &&
                  tr("essai ", "attempt ") + progress.attempt,
                progress?.characters > 0 &&
                  number(progress.characters) +
                    tr(" caractères reçus", " characters received"),
              ]
                .filter(Boolean)
                .join(" · ")}
        </small>
        {!!progress?.files?.length && (
          <details>
            <summary>
              {progress.files.length}{" "}
              {tr(
                "fichier(s) · Détails",
                progress.files.length === 1
                  ? "file · Details"
                  : "files · Details",
              )}
            </summary>
            <p>{progress.files.join(" · ")}</p>
            {progress.reason && <small>{progress.reason}</small>}
          </details>
        )}
      </section>
    );
  }
  if (!draft) return null;
  const fresh =
    draft.revision === project.revision &&
    (project.proposal?.id ?? null) === draft.previous;
  const n = Object.keys(draft.files).length;
  return (
    <section
      className="studio-activity"
      aria-label={tr("Brouillon de création", "Project draft")}
    >
      <div className="batch-heading">
        <div className="batch-copy">
          <strong>{tr("Brouillon enregistré", "Draft saved")}</strong>
          <span>
            {n}{" "}
            {tr("fichier(s) prêt(s)", n === 1 ? "file ready" : "files ready")}
            {draft.partial &&
              " · " + draft.partial.path + tr(" à reprendre", " to resume")}
          </span>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={!!pending}
          onClick={onDiscard}
        >
          {tr("Écarter", "Discard")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!canResume || !fresh || !!pending}
          onClick={onResume}
        >
          <ArrowClockwise size={16} />{" "}
          {tr("Reprendre la création", "Resume creation")}
        </button>
      </div>
      {!fresh && (
        <p>
          {tr(
            "La copie a changé depuis ce brouillon. Ses fichiers restent consultables.",
            "The working copy has changed since this draft was saved. You can still view the draft files.",
          )}
        </p>
      )}
      <DraftFiles draft={draft} />
    </section>
  );
}

export function ProposalStatus({ proposal }) {
  const labelFor = {
    accept: tr("Avis favorable", "Approved"),
    revise: tr("Révision demandée", "Changes requested"),
    inconclusive: tr("Avis indéterminé", "Inconclusive"),
  };
  const blockNames = {
    gallery: tr("Galerie", "Gallery"),
    inquiry: "Contact",
    records: tr("Registre", "Records"),
    tasks: tr("Échéances", "Deadlines"),
    time: tr("Interventions", "Work logs"),
    backup: tr("Sauvegarde", "Backup"),
    levels: tr("Stock", "Inventory"),
    delimited: "CSV",
    formulas: tr("Calculs", "Calculations"),
    pathfinder: tr("Jeu de grille", "Grid game"),
    slots: tr("Réservations", "Bookings"),
  };

  const { checks, review } = proposal;
  const findings = checks?.findings || [];
  const blocker = findings.find((item) => item.severity === "error");
  const reason =
    blocker &&
    review?.reason ===
      "Contrôle du projet · " + blocker.path + " · " + blocker.message
      ? tr("Contrôle du projet · ", "Project check · ") +
        blocker.path +
        " · " +
        findingText(blocker)
      : reviewReason(review);
  return (
    <>
      <div className="batch-heading">
        <h3>{tr("Vérification croisée", "Cross-check")}</h3>
        <small>
          {tr("Auteur ·", "Author ·")}{" "}
          {proposal.author || tr("Ancienne proposition", "Earlier proposal")}
          {checks?.engine && " · " + checks.engine.toUpperCase()}
        </small>
      </div>
      {checks?.blocks?.length > 0 && (
        <div className="batch-modules">
          <Stack size={17} />{" "}
          {checks.blocks.map((name) => blockNames[name] || name).join(" · ")}
        </div>
      )}
      {checks && (
        <div className="batch-checks">
          <strong>
            {tr(
              "Contrôle statique · aucun programme exécuté",
              "Static checks · no code executed",
            )}
          </strong>
          {Object.entries(checks.sources_separated || {}).map(
            ([file, items]) => (
              <small key={file}>
                {file}{" "}
                {tr(
                  "· page assemblée à partir des fichiers séparés. Éléments intégrés écartés :",
                  "· page assembled from separate files. Skipped inline elements:",
                )}{" "}
                {items.map(studioLabel).join(", ")}.
              </small>
            ),
          )}
          {findings.length ? (
            findings.map((f, i) => (
              <p key={i} className={f.severity === "error" ? "error" : ""}>
                {f.severity === "error"
                  ? tr("Erreur", "Error")
                  : tr("À vérifier", "Needs review")}{" "}
                · {f.path}
                {f.line > 0 && " (" + f.line + ")"} · {findingText(f)}
              </p>
            ))
          ) : (
            <small>
              {tr(
                "Aucune incohérence repérée par les règles disponibles. Lancez les tests avant utilisation.",
                "The available checks found no issues. Run the tests before using the project.",
              )}
            </small>
          )}
          {checks.outstanding?.length > 0 && (
            <details>
              <summary>
                {tr(
                  "À traiter dans les autres fichiers ·",
                  "Issues in other files ·",
                )}{" "}
                {checks.outstanding.length}
              </summary>
              {checks.outstanding.map((f, i) => (
                <p key={i}>
                  {f.path}
                  {f.line > 0 && " (" + f.line + ")"} · {findingText(f)}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      {review && (
        <div className="batch-verdict" role="status">
          <strong>
            {review.verdict === "accept" && <CheckCircle size={18} />}{" "}
            {labelFor[review.verdict]} · {review.name} · {review.seconds} s
          </strong>
          <Markdown text={reason} />
          {(review.votes || [review]).map((v) => (
            <details key={v.model}>
              <summary>
                {v.name} · {labelFor[v.verdict]}
                {v.batches?.length &&
                  " · " +
                    v.batches.length +
                    tr(
                      " lot(s)",
                      v.batches.length === 1 ? " batch" : " batches",
                    )}
              </summary>
              {(v.batches || [v]).map((batch, i) => (
                <div key={i} className="batch-evidence">
                  <strong>
                    {batch.files?.join(" · ")} {labelFor[batch.verdict]}
                  </strong>
                  <Markdown
                    text={batch === review ? reason : reviewReason(batch)}
                  />
                  {batch.check && <code>{evidenceLocation(batch.check)}</code>}
                </div>
              ))}
            </details>
          ))}
        </div>
      )}
    </>
  );
}
