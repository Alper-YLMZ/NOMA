import { useState } from "react";
import {
  ArrowCounterClockwise,
  Check,
  FileCode,
  GitDiff,
  Plugs,
} from "@phosphor-icons/react";
import { Markdown } from "./Markdown.jsx";

export function StudioConversation({ thread, proposal, onReview }) {
  return (
    <div className="studio-conversation">
      <h3>{thread?.title || "Nouvelle discussion"}</h3>
      {thread?.turns.map((turn) => (
        <article key={turn.proposal_id} className="studio-turn">
          <p className="studio-turn-task">{turn.task}</p>
          <div className="studio-turn-answer">
            <strong>{turn.kind === "plan" ? "Analyse" : "Proposition"}</strong>
            <Markdown text={turn.summary} />
            {turn.paths.length > 0 && (
              <p className="studio-turn-paths">{turn.paths.join(" · ")}</p>
            )}
            {turn === thread.turns.at(-1) &&
              proposal?.thread_id === thread.id && (
                <button type="button" className="secondary" onClick={onReview}>
                  <GitDiff size={17} /> Ouvrir la revue
                </button>
              )}
          </div>
        </article>
      ))}
    </div>
  );
}

export function StudioReview({
  proposal,
  unavailable,
  onApply,
  onDismiss,
  onEditPlan,
}) {
  const [picked, setPicked] = useState(
    () => proposal?.changes.map(({ path }) => path) || [],
  );
  const [active, setActive] = useState(() => proposal?.changes[0]?.path);
  const change = proposal?.changes.find(({ path }) => path === active);
  return (
    <section
      className="studio-review studio-panel"
      aria-label="Revue du Studio"
    >
      {!proposal ? (
        <div className="studio-empty">
          <GitDiff size={26} />
          <h3>Aucun résultat à relire</h3>
          <p>Les analyses et les modifications proposées apparaissent ici.</p>
        </div>
      ) : (
        <>
          <h3>{change ? "Modifications à relire" : "Plan d’intervention"}</h3>
          {change ? (
            <>
              <p>{proposal.summary}</p>
              <div className="studio-diff-layout">
                <ul
                  className="studio-diff-files"
                  aria-label="Fichiers proposés"
                >
                  {proposal.changes.map(({ path }) => (
                    <li key={path}>
                      <input
                        type="checkbox"
                        aria-label={`Appliquer ${path}`}
                        disabled={unavailable}
                        checked={picked.includes(path)}
                        onChange={(e) =>
                          setPicked(
                            e.target.checked
                              ? [...picked, path]
                              : picked.filter((name) => name !== path),
                          )
                        }
                      />
                      <button
                        type="button"
                        className="text-button"
                        aria-current={path === active ? "true" : undefined}
                        onClick={() => setActive(path)}
                      >
                        <FileCode size={16} /> <span>{path}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <section
                  className="studio-diff"
                  aria-label={`Diff de ${change.path}`}
                >
                  <p>{change.check}</p>
                  <pre tabIndex={0}>
                    {(change.diff || "Les fins de ligne ont changé.")
                      .split("\n")
                      .map((line, i) => (
                        <span
                          key={i}
                          className={
                            line.startsWith("@@") ||
                            line.startsWith("+++") ||
                            line.startsWith("---")
                              ? "diff-heading"
                              : line.startsWith("+")
                                ? "diff-add"
                                : line.startsWith("-")
                                  ? "diff-remove"
                                  : undefined
                          }
                        >
                          {line || " "}
                        </span>
                      ))}
                  </pre>
                </section>
              </div>
            </>
          ) : (
            <Markdown text={proposal.summary} />
          )}
          <div className="workbench-actions">
            {change ? (
              <button
                className="primary"
                type="button"
                disabled={unavailable || !picked.length}
                onClick={() => onApply(picked)}
              >
                <Check size={17} /> Appliquer la sélection ({picked.length})
              </button>
            ) : (
              <button
                className="primary"
                type="button"
                disabled={unavailable}
                onClick={() => onEditPlan(proposal.id)}
              >
                Préparer les modifications
              </button>
            )}
            <button
              type="button"
              className="secondary"
              disabled={unavailable}
              onClick={onDismiss}
            >
              Écarter {change ? "la proposition" : "l’analyse"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function StudioHistory({ project, unavailable, onRestore, onUndo }) {
  return (
    <section
      className="studio-review studio-panel"
      aria-label="Historique des révisions"
    >
      <div className="studio-section-heading">
        <div>
          <h3>Historique des révisions</h3>
          <p>
            Révision {project.revision} active. Une restauration conserve la
            version actuelle dans l’historique.
          </p>
        </div>
        {project.can_undo && (
          <button
            className="secondary"
            type="button"
            disabled={unavailable}
            onClick={onUndo}
          >
            <ArrowCounterClockwise size={16} /> Annuler la dernière modification
          </button>
        )}
      </div>
      {project.history.length ? (
        <ol className="studio-history">
          {project.history.map((entry) => (
            <li key={entry.revision}>
              <div>
                <strong>Révision {entry.revision}</strong>
                <p>Avant « {entry.label} »</p>
                <time dateTime={new Date(entry.created * 1000).toISOString()}>
                  {new Date(entry.created * 1000).toLocaleString("fr-FR", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </div>
              <button
                type="button"
                className="secondary"
                disabled={unavailable}
                onClick={() => onRestore(entry.revision)}
              >
                Restaurer
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p>
          Aucune révision sauvegardée. L’historique commencera au prochain
          enregistrement.
        </p>
      )}
    </section>
  );
}

const EXAMPLE = {
  schema_version: 1,
  id: "revue-lisibilite",
  name: "Revue de lisibilité",
  description: "Repérer les noms ambigus et les étapes difficiles à suivre.",
  mode: "plan",
  instructions:
    "Relève au plus trois difficultés de lecture, cite les fichiers et propose des améliorations concrètes.",
};

export function StudioExtensions({
  extensions,
  busy,
  canChoose,
  onChoose,
  onUpdate,
}) {
  const [manifest, setManifest] = useState("");
  const [showImport, setShowImport] = useState(false);
  return (
    <section
      className="studio-review studio-panel"
      aria-label="Extensions du Studio"
    >
      <div className="studio-section-heading">
        <div>
          <h3>Extensions</h3>
          <p>
            Des consignes réutilisables pour les tâches du Studio. Consultez-les
            avant de les associer à une demande.
          </p>
        </div>
        <button
          type="button"
          className="secondary"
          aria-expanded={showImport}
          onClick={() => setShowImport(!showImport)}
        >
          <Plugs size={17} /> Importer un manifeste
        </button>
      </div>
      {showImport && (
        <form
          className="studio-manifest"
          onSubmit={(e) => {
            e.preventDefault();
            onUpdate("install-extension", () => {
              try {
                return { manifest: JSON.parse(manifest) };
              } catch {
                throw new Error("Vérifiez la syntaxe JSON du manifeste.");
              }
            });
          }}
        >
          <label className="workbench-field">
            Manifeste JSON
            <textarea
              rows={7}
              maxLength={7000}
              value={manifest}
              onChange={(e) => setManifest(e.target.value)}
            />
          </label>
          <div className="workbench-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setManifest(JSON.stringify(EXAMPLE, null, 2))}
            >
              Charger un exemple
            </button>
            <button
              className="primary"
              type="submit"
              disabled={busy || !manifest.trim()}
            >
              Ajouter l’extension
            </button>
          </div>
        </form>
      )}
      <div className="studio-extension-grid">
        {extensions.map((extension) => (
          <article className="studio-extension" key={extension.id}>
            <div className="studio-extension-title">
              <Plugs size={18} />
              <h4>{extension.name}</h4>
            </div>
            <p>{extension.description}</p>
            <details>
              <summary>Voir les consignes</summary>
              <p>{extension.instructions}</p>
            </details>
            <div className="workbench-actions">
              <button
                type="button"
                className="secondary"
                disabled={!canChoose || busy}
                onClick={() => onChoose(extension)}
              >
                {extension.mode === "plan"
                  ? "Utiliser pour une analyse"
                  : "Utiliser pour une modification"}
              </button>
              {!extension.builtin && (
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() =>
                    onUpdate("remove-extension", { extension: extension.id })
                  }
                >
                  Retirer
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
