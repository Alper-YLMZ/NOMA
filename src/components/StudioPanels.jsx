import { tr, locale } from "../lib/i18n.js";
import { useEffect, useMemo, useState } from "react";
import { checkSyntax, scriptUnits } from "../lib/studioSyntax.js";
import {
  historyLabel,
  proposalSummary,
  studioLabel,
} from "../lib/studioMessages.js";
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
      <h3>{thread?.title || tr("Nouvelle discussion", "New chat")}</h3>
      {thread?.turns.map((turn) => (
        <article key={turn.proposal_id} className="studio-turn">
          <p className="studio-turn-task">{turn.task}</p>
          <div className="studio-turn-answer">
            <strong>
              {turn.kind === "plan"
                ? tr("Analyse", "Analysis")
                : tr("Proposition", "Proposal")}
            </strong>
            <Markdown text={proposalSummary(turn)} />
            {turn.paths.length > 0 && (
              <p className="studio-turn-paths">{turn.paths.join(" · ")}</p>
            )}
            {turn === thread.turns.at(-1) &&
              proposal?.thread_id === thread.id && (
                <button type="button" className="secondary" onClick={onReview}>
                  <GitDiff size={17} /> {tr("Ouvrir la revue", "Open review")}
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
  needsReview,
  onApply,
  onDismiss,
  onEditPlan,
}) {
  const [picked, setPicked] = useState(
    () => proposal?.changes.map(({ path }) => path) || [],
  );
  const [active, setActive] = useState(() => proposal?.changes[0]?.path);
  const change = proposal?.changes.find(({ path }) => path === active);
  const scripts = useMemo(
    () => scriptUnits(proposal?.changes),
    [proposal?.changes],
  );
  const [parsed, setParsed] = useState(null);
  const syntax =
    scripts.length > 0 && parsed?.scripts === scripts ? parsed : null;
  const waiting = scripts.length > 0 && !syntax;
  const failed = syntax?.issues?.some((item) => picked.includes(item.path));
  useEffect(() => {
    if (!scripts.length) return;
    const controller = new AbortController();
    checkSyntax(scripts, controller.signal).then(
      (issues) => {
        if (!controller.signal.aborted) setParsed({ scripts, issues });
      },
      (error) => {
        if (!controller.signal.aborted)
          setParsed({ scripts, error: error.message });
      },
    );
    return () => controller.abort();
  }, [scripts]);
  return (
    <section
      className="studio-review studio-panel"
      aria-label={tr("Revue du Studio", "Studio review")}
    >
      {!proposal ? (
        <div className="studio-empty">
          <GitDiff size={26} />
          <h3>{tr("Aucun résultat à relire", "Nothing to review yet")}</h3>
          <p>
            {tr(
              "Les analyses et les modifications proposées apparaissent ici.",
              "Analysis and proposed changes will appear here.",
            )}
          </p>
        </div>
      ) : (
        <>
          <h3>
            {change
              ? tr("Modifications à relire", "Changes to review")
              : tr("Plan d’intervention", "Action plan")}
          </h3>
          {change ? (
            <>
              <p>{proposalSummary(proposal)}</p>
              {scripts.length > 0 && (
                <div className="batch-checks studio-syntax" role="status">
                  <strong>
                    {waiting
                      ? tr("Analyse des scripts…", "Checking scripts…")
                      : syntax.error
                        ? tr(
                            "Vérification JavaScript indisponible",
                            "JavaScript checks unavailable",
                          )
                        : syntax.issues.length
                          ? tr("Erreurs de syntaxe", "Syntax errors")
                          : tr("Syntaxe vérifiée · ", "Syntax verified · ") +
                            scripts.length +
                            " script" +
                            (scripts.length > 1 ? "s" : "")}
                  </strong>
                  {syntax?.error && <small>{syntax.error}</small>}
                  {syntax?.issues?.map(({ path, line, message }, i) => (
                    <p key={i} className="error">
                      {path} {tr("· ligne", "· line")} {line} · {message}
                    </p>
                  ))}
                </div>
              )}
              <div className="studio-diff-layout">
                <ul
                  className="studio-diff-files"
                  aria-label={tr("Fichiers proposés", "Proposed files")}
                >
                  {proposal.changes.map(({ path }) => (
                    <li key={path}>
                      <input
                        type="checkbox"
                        aria-label={tr(`Appliquer ${path}`, `Apply ${path}`)}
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
                  aria-label={tr(
                    `Diff de ${change.path}`,
                    `Diff for ${change.path}`,
                  )}
                >
                  <p>{studioLabel(change.check)}</p>
                  <pre tabIndex={0}>
                    {(
                      change.diff ||
                      tr(
                        "Les fins de ligne ont changé.",
                        "Line endings changed.",
                      )
                    )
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
          {change && needsReview && (
            <p>
              {tr(
                "L’application de ces fichiers nécessite un avis favorable du vérificateur indépendant.",
                "An independent reviewer must approve these files before you can apply them.",
              )}
            </p>
          )}
          <div className="workbench-actions">
            {change ? (
              <button
                className="primary"
                type="button"
                disabled={
                  unavailable || !picked.length || needsReview || waiting
                }
                onClick={() => {
                  if (
                    picked.length !== proposal.changes.length &&
                    !window.confirm(
                      tr(
                        "Seuls les fichiers cochés seront inclus dans la copie et dans l’export. Continuer ?",
                        "Only checked files will be included in the working copy and export. Continue?",
                      ),
                    )
                  )
                    return;
                  if (
                    (failed ||
                      syntax?.error ||
                      proposal.checks?.findings?.some(
                        (item) => item.severity === "error",
                      )) &&
                    !window.confirm(
                      tr(
                        "Des incohérences subsistent. Conserver cette copie pour la corriger avant tout lancement ?",
                        "Some issues remain. Keep this copy so you can fix them before running it?",
                      ),
                    )
                  )
                    return;
                  onApply(picked);
                }}
              >
                <Check size={17} />{" "}
                {tr("Appliquer la sélection (", "Apply selection (")}
                {picked.length})
              </button>
            ) : (
              <button
                className="primary"
                type="button"
                disabled={unavailable}
                onClick={() => onEditPlan(proposal.id)}
              >
                {tr("Préparer les modifications", "Prepare changes")}
              </button>
            )}
            <button
              type="button"
              className="secondary"
              disabled={unavailable}
              onClick={onDismiss}
            >
              {tr("Écarter", "Discard")}{" "}
              {change
                ? tr("la proposition", "proposal")
                : tr("l’analyse", "analysis")}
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
      aria-label={tr("Historique des révisions", "Revision history")}
    >
      <div className="studio-section-heading">
        <div>
          <h3>{tr("Historique des révisions", "Revision history")}</h3>
          <p>
            {tr("Révision", "Revision")} {project.revision}{" "}
            {tr(
              "active. Une restauration conserve la version actuelle dans l’historique.",
              "is active. Restoring a revision keeps the current version in your history.",
            )}
          </p>
        </div>
        {project.can_undo && (
          <button
            className="secondary"
            type="button"
            disabled={unavailable}
            onClick={onUndo}
          >
            <ArrowCounterClockwise size={16} />{" "}
            {tr("Annuler la dernière modification", "Undo last change")}
          </button>
        )}
      </div>
      {project.history.length ? (
        <ol className="studio-history">
          {project.history.map((entry) => (
            <li key={entry.revision}>
              <div>
                <strong>
                  {tr("Révision", "Revision")} {entry.revision}
                </strong>
                <p>
                  {tr(
                    "Avant « " + entry.label + " »",
                    "Before “" + historyLabel(entry.label) + "”",
                  )}
                </p>
                <time dateTime={new Date(entry.created * 1000).toISOString()}>
                  {new Date(entry.created * 1000).toLocaleString(locale(), {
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
                {tr("Restaurer", "Restore")}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p>
          {tr(
            "Aucune révision sauvegardée. L’historique commencera au prochain enregistrement.",
            "No saved revisions. History starts the next time you save.",
          )}
        </p>
      )}
    </section>
  );
}

const example = () => ({
  schema_version: 1,
  id: tr("revue-lisibilite", "readability-review"),
  name: tr("Revue de lisibilité", "Readability review"),
  description: tr(
    "Repérer les noms ambigus et les étapes difficiles à suivre.",
    "Identify ambiguous names and hard-to-follow steps.",
  ),
  mode: "plan",
  instructions: tr(
    "Relève au plus trois difficultés de lecture, cite les fichiers et propose des améliorations concrètes.",
    "Identify up to three readability issues. Cite the files and suggest specific improvements.",
  ),
});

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
      aria-label={tr("Extensions du Studio", "Studio extensions")}
    >
      <div className="studio-section-heading">
        <div>
          <h3>Extensions</h3>
          <p>
            {tr(
              "Des consignes réutilisables pour les tâches du Studio. Consultez-les avant de les associer à une demande.",
              "Reuse instructions for Studio tasks. Review them before attaching them to a request.",
            )}
          </p>
        </div>
        <button
          type="button"
          className="secondary"
          aria-expanded={showImport}
          onClick={() => setShowImport(!showImport)}
        >
          <Plugs size={17} /> {tr("Importer un manifeste", "Import manifest")}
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
                throw new Error(
                  tr(
                    "Vérifiez la syntaxe JSON du manifeste.",
                    "Check the JSON syntax of the manifest.",
                  ),
                );
              }
            });
          }}
        >
          <label className="workbench-field">
            {tr("Manifeste JSON", "JSON manifest")}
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
              onClick={() => setManifest(JSON.stringify(example(), null, 2))}
            >
              {tr("Charger un exemple", "Load example")}
            </button>
            <button
              className="primary"
              type="submit"
              disabled={busy || !manifest.trim()}
            >
              {tr("Ajouter l’extension", "Add extension")}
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
              <summary>{tr("Voir les consignes", "View instructions")}</summary>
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
                  ? tr("Utiliser pour une analyse", "Use for analysis")
                  : tr("Utiliser pour une modification", "Use for editing")}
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
                  {tr("Retirer", "Remove")}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
