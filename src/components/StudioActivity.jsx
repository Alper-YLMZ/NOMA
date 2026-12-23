import { useEffect, useState } from "react";
import {
  CheckCircle,
  Clock,
  Stop,
  Stack,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { api } from "../lib/api.js";
import { Markdown } from "./Markdown.jsx";

const number = (value) => value.toLocaleString("fr-FR");
const labelFor = {
  accept: "Avis favorable",
  revise: "Révision demandée",
  inconclusive: "Avis indéterminé",
};
const blockNames = {
  gallery: "Galerie",
  inquiry: "Contact",
  records: "Registre",
  tasks: "Échéances",
  time: "Interventions",
  backup: "Sauvegarde",
  levels: "Stock",
  delimited: "CSV",
  formulas: "Calculs",
  pathfinder: "Jeu de grille",
  slots: "Réservations",
};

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
        Utiliser les composants locaux compatibles
        <small>
          {checked
            ? "Le modèle peut assembler des modules prêts à l’emploi et en rédiger les contenus. Les sources restent modifiables."
            : "Le modèle rédigera chaque fichier. Cette option peut prendre plus de temps."}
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
      <summary>Consulter la demande et les fichiers enregistrés</summary>
      <p>{draft.task}</p>
      {items.length > 0 && (
        <>
          <select
            aria-label="Fichier enregistré dans le brouillon"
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
          <p>Copie incomplète · {draft.partial.path}</p>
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
      <section className="studio-activity" aria-label="Travail en cours">
        <div className="batch-heading">
          <div className="batch-copy">
            <strong role="status">
              {progress?.phase || "Préparation locale"}
              {step > 0 && total ? " · " + step + " sur " + total : ""}
            </strong>
            <span>
              {[progress?.model, progress?.backend?.toUpperCase(), current]
                .filter(Boolean)
                .join(" · ") || "Ouverture de la copie de travail"}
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
            {progress?.stopping ? "Arrêt en cours" : "Arrêter la tâche"}
          </button>
        </div>
        {total > 0 && step > 0 ? (
          <progress
            aria-label="Étapes terminées"
            max={total}
            value={step - 1}
          />
        ) : (
          <progress aria-label="Traitement en cours" />
        )}
        <small>
          {offline
            ? "Suivi temporairement indisponible."
            : [
                progress?.message,
                progress?.attempt > 1 && "essai " + progress.attempt,
                progress?.characters > 0 &&
                  number(progress.characters) + " caractères reçus",
              ]
                .filter(Boolean)
                .join(" · ")}
        </small>
        {!!progress?.files?.length && (
          <details>
            <summary>{progress.files.length} fichier(s) · Détails</summary>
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
    <section className="studio-activity" aria-label="Brouillon de création">
      <div className="batch-heading">
        <div className="batch-copy">
          <strong>Brouillon enregistré</strong>
          <span>
            {n} fichier(s) prêt(s)
            {draft.partial && " · " + draft.partial.path + " à reprendre"}
          </span>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={!!pending}
          onClick={onDiscard}
        >
          Écarter
        </button>
        <button
          type="button"
          className="primary"
          disabled={!canResume || !fresh || !!pending}
          onClick={onResume}
        >
          <ArrowClockwise size={16} /> Reprendre la création
        </button>
      </div>
      {!fresh && (
        <p>
          La copie a changé depuis ce brouillon. Ses fichiers restent
          consultables.
        </p>
      )}
      <DraftFiles draft={draft} />
    </section>
  );
}

export function ProposalStatus({ proposal }) {
  const { checks, review } = proposal;
  const findings = checks?.findings || [];
  return (
    <>
      <div className="batch-heading">
        <h3>Vérification croisée</h3>
        <small>
          Auteur · {proposal.author || "Ancienne proposition"}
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
          <strong>Contrôle statique · aucun programme exécuté</strong>
          {Object.entries(checks.sources_separated || {}).map(
            ([file, items]) => (
              <small key={file}>
                {file} · page assemblée à partir des fichiers séparés. Éléments
                intégrés écartés : {items.join(", ")}.
              </small>
            ),
          )}
          {findings.length ? (
            findings.map((f, i) => (
              <p key={i} className={f.severity === "error" ? "error" : ""}>
                {f.severity === "error" ? "Erreur" : "À vérifier"} · {f.path}
                {f.line > 0 && " (" + f.line + ")"} · {f.message}
              </p>
            ))
          ) : (
            <small>
              Aucune incohérence repérée par les règles disponibles. Lancez les
              tests avant utilisation.
            </small>
          )}
          {checks.outstanding?.length > 0 && (
            <details>
              <summary>
                À traiter dans les autres fichiers · {checks.outstanding.length}
              </summary>
              {checks.outstanding.map((f, i) => (
                <p key={i}>
                  {f.path}
                  {f.line > 0 && " (" + f.line + ")"} · {f.message}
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
          <Markdown text={review.reason} />
          {(review.votes || [review]).map((v) => (
            <details key={v.model}>
              <summary>
                {v.name} · {labelFor[v.verdict]}
                {v.batches?.length && " · " + v.batches.length + " lot(s)"}
              </summary>
              {(v.batches || [v]).map((batch, i) => (
                <div key={i} className="batch-evidence">
                  <strong>
                    {batch.files?.join(" · ")} {labelFor[batch.verdict]}
                  </strong>
                  <Markdown text={batch.reason} />
                  {batch.check && <code>{batch.check}</code>}
                </div>
              ))}
            </details>
          ))}
        </div>
      )}
    </>
  );
}
