import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChatsCircle,
  Code,
  DownloadSimple,
  FileCode,
  FolderOpen,
  GitDiff,
  ClockCounterClockwise,
  MagnifyingGlass,
  Plugs,
  Plus,
  Sparkle,
} from "@phosphor-icons/react";
import { api } from "../lib/api.js";
import {
  StudioReview,
  StudioHistory,
  StudioExtensions,
  StudioConversation,
} from "./StudioPanels.jsx";
import { BrandMark } from "./BrandMark.jsx";

const request = (action, data) => api("studio", { action, ...data });
const SOURCE =
  /\.(py|[cm]?js|tsx?|jsx|json|md|txt|html|s?css|toml|ya?ml|cs|go|rs|java|sql)$/i;
const EXCLUDED =
  /(^|\/)(\.[^/]+|node_modules|vendor|__pycache__|dist|build|target|credentials|secrets|auth|tokens?)([./]|$)/i;
const TABS = [
  ["files", "Atelier", Code],
  ["thread", "Discussion", ChatsCircle],
  ["review", "Revue", GitDiff],
  ["history", "Historique", ClockCounterClockwise],
  ["extensions", "Extensions", Plugs],
];

export function StudioWorkspace({ canGenerate, onClose }) {
  const [projects, setProjects] = useState([]);
  const [project, setProject] = useState(null);
  const [title, setTitle] = useState("");
  const [path, setPath] = useState("");
  const [content, setContent] = useState("");
  const [original, setOriginal] = useState(null);
  const [selected, setSelected] = useState([]);
  const [task, setTask] = useState("");
  const [thread, setThread] = useState(null);
  const [tab, setTab] = useState("files");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("edit");
  const [basis, setBasis] = useState("");
  const [recipe, setRecipe] = useState("");
  const [extensions, setExtensions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const importInput = useRef(null);
  const folderInput = useRef(null);
  const editorForm = useRef(null);
  const edited =
    original !== null
      ? content !== project?.files[original]
      : Boolean(path || content);
  const files = Object.keys(project?.files || {}).sort();
  const visibleFiles = files.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const contextSize = selected.reduce(
    (total, name) => total + Array.from(project?.files[name] || "").length,
    0,
  );
  const busy = !!pending;
  const proposal = project?.proposal;

  useEffect(() => {
    let active = true;
    api("studio")
      .then(async ({ projects, extensions }) => {
        if (!active) return;
        setProjects(projects);
        setExtensions(extensions);
        if (projects.length) {
          const state = await request("open", { id: projects[0].id });
          if (active) setProject(state);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const revision = () => ({ id: project.id, revision: project.revision });
  function chooseFile(name, state = project) {
    setOriginal(name || null);
    setPath(name || "");
    setContent(name ? state.files[name] : "");
  }
  async function perform(action, work) {
    setPending(action);
    setNotice("");
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e.message);
    } finally {
      setPending("");
    }
  }
  async function open(id) {
    await perform("open", async () => {
      const state = id ? await request("open", { id }) : null;
      setProject(state);
      setThread(null);
      setTask("");
      setBasis("");
      setSelected([]);
      setQuery("");
      setTab("files");
      chooseFile("", state);
    });
  }
  async function create(e) {
    e.preventDefault();
    await perform("create", async () => {
      const state = await request("create", { title });
      setProjects((rows) => [{ id: state.id, title: state.title }, ...rows]);
      setProject(state);
      setThread(null);
      chooseFile("", state);
      setSelected([]);
      setTask("");
      setBasis("");
      setTitle("");
      setQuery("");
      setTab("files");
    });
  }
  async function write(files, nextPath) {
    const state = await request("edit", { ...revision(), changes: files });
    setProject(state);
    chooseFile(nextPath, state);
    setNotice("Copie de travail enregistrée.");
  }
  async function importFiles(e, folder = false) {
    const picked = [...e.target.files];
    e.target.value = "";
    if (!picked.length) return;
    await perform("import", async () => {
      const entries = picked.map((file) => ({
        file,
        path: folder
          ? file.webkitRelativePath.split("/").slice(1).join("/")
          : file.name,
      }));
      const known = new Set(files.map((name) => name.toLowerCase()));
      const batch = entries.filter(
        ({ file, path }) =>
          file.size <= 48000 &&
          SOURCE.test(path) &&
          !EXCLUDED.test(path) &&
          !known.has(path.toLowerCase()),
      );
      if (!batch.length)
        throw new Error("Aucun nouveau fichier texte compatible à importer.");
      if (
        files.length + batch.length > 160 ||
        batch.reduce((sum, { file }) => sum + file.size, 0) > 2000000
      )
        throw new Error(
          "Choisissez un ensemble plus petit. Un projet contient jusqu’à 160 fichiers et 2 Mo de texte.",
        );
      const decoder = new TextDecoder("utf-8", { fatal: true });
      const changes = await Promise.all(
        batch.map(async ({ file, path }) => ({
          path,
          content: decoder.decode(await file.arrayBuffer()),
        })),
      );
      const state = await request("import", { ...revision(), changes });
      setProject(state);
      chooseFile(changes[0].path, state);
      const skipped = picked.length - changes.length;
      setNotice(
        `${changes.length} fichier(s) importé(s).${skipped ? ` ${skipped} ignoré(s).` : ""}`,
      );
    });
  }
  async function propose(e) {
    e.preventDefault();
    await perform("propose", async () => {
      const state = await request("propose", {
        ...revision(),
        task,
        files: selected,
        kind,
        extension: recipe || undefined,
        thread_id: thread?.id,
        plan_id: basis && basis === proposal?.id ? basis : undefined,
      });
      setProject(state);
      setThread(state.thread);
      setTask("");
      setBasis("");
      setTab("review");
      setNotice(
        kind === "plan" ? "Analyse prête." : "Proposition prête à relire.",
      );
    });
  }

  function newThread() {
    setThread(null);
    setBasis("");
    setRecipe("");
    setKind("edit");
    setTask("");
    setNotice("");
    setError("");
    setTab("thread");
  }

  function openThread(id) {
    return perform("thread", async () => {
      const current = await request("thread", {
        id: project.id,
        thread_id: id,
      });
      setThread(current);
      setTask("");
      setBasis("");
      setRecipe("");
      setKind("edit");
      setTab("thread");
    });
  }
  async function updateProject(action, options = {}) {
    await perform(action, async () => {
      const state = await request(action, {
        ...revision(),
        proposal_id: proposal?.id,
        ...options,
      });
      setProject(state);
      if (action !== "dismiss") {
        const name = action === "apply" ? options.paths[0] : original;
        chooseFile(name && name in state.files ? name : "", state);
      }
      setSelected((before) => before.filter((name) => name in state.files));
      setNotice(
        {
          apply: "Modifications appliquées à la copie.",
          dismiss: "Proposition écartée.",
          restore:
            "Révision restaurée. La version d’avant reste dans l’historique.",
          undo: "Révision précédente restaurée.",
        }[action],
      );
      if ((action === "apply" && !state.proposal) || action === "dismiss")
        setTab("files");
    });
  }

  function chooseRecipe(extension) {
    setRecipe(extension.id);
    setKind(extension.mode);
    setTab("thread");
  }

  function updateExtensions(action, data) {
    return perform(action, async () => {
      const result = await request(
        action,
        typeof data === "function" ? data() : data,
      );
      setExtensions(result.extensions);
      if (!result.extensions.some((item) => item.id === recipe)) setRecipe("");
      setNotice(
        action === "install-extension"
          ? "Extension ajoutée."
          : "Extension retirée.",
      );
    });
  }
  async function exportZip() {
    await perform("export", async () => {
      const response = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Noma-Client": "1" },
        body: JSON.stringify({ action: "export", id: project.id }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const { downloadBlob, docFileName } = await import(
        "../lib/documentExport.js"
      );
      downloadBlob(await response.blob(), docFileName(project.title, "zip"));
    });
  }

  return (
    <div className="studio-shell">
      <aside className="studio-rail" aria-label="Discussions du Studio">
        <div className="studio-rail-brand">
          <BrandMark />
          <strong>NOMA Studio</strong>
        </div>
        <button
          className="secondary studio-new-task"
          type="button"
          disabled={!project || edited || busy}
          onClick={newThread}
        >
          <Plus size={18} /> Nouvelle discussion
        </button>
        <nav
          className="studio-threads"
          aria-label="Discussions récentes du Studio"
        >
          <h2>Discussions du Studio</h2>
          {project?.threads.length ? (
            project.threads.map((item) => (
              <button
                type="button"
                className="text-button"
                key={item.id}
                title={item.title}
                disabled={busy || edited}
                aria-current={thread?.id === item.id ? "page" : undefined}
                onClick={() => openThread(item.id)}
              >
                <ChatsCircle size={17} /> <span>{item.title}</span>
              </button>
            ))
          ) : (
            <p>
              {project
                ? "Aucune discussion dans ce projet."
                : "Ouvrez un projet pour commencer."}
            </p>
          )}
        </nav>
        <button
          type="button"
          className="text-button studio-return"
          onClick={onClose}
          disabled={busy || edited}
        >
          <ArrowLeft size={17} /> Retour au chat NOMA
        </button>
      </aside>
      <main className="workbench studio" aria-label="Studio de développement">
        <header className="settings-header">
          <h1>Studio de développement</h1>
        </header>
        <div className="workbench-content">
          <div className="workbench-heading studio-heading">
            <div>
              <h2>{project?.title || "Votre espace de développement"}</h2>
              <p>
                {project
                  ? "Copie de travail locale"
                  : "Ouvrez un projet ou créez une copie de travail."}
              </p>
            </div>
            {project && (
              <button
                className="secondary"
                disabled={busy || edited || files.length === 0}
                onClick={exportZip}
              >
                <DownloadSimple size={17} /> Exporter le projet ZIP
              </button>
            )}
          </div>
          <div className="studio-projectbar">
            <label className="workbench-field">
              Projet
              <select
                value={project?.id || ""}
                disabled={loading || busy || edited}
                onChange={(e) => open(e.target.value)}
              >
                <option value="">Choisir un projet</option>
                {projects.map(({ id, title }) => (
                  <option value={id} key={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <form onSubmit={create} className="studio-project-form">
              <label className="workbench-field">
                Nouveau projet
                <input
                  value={title}
                  maxLength={80}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <button
                type="submit"
                className="secondary"
                disabled={loading || busy || edited || !title.trim()}
              >
                <Plus size={16} /> Créer
              </button>
            </form>
          </div>
          <nav className="studio-tabs" aria-label="Vues du Studio">
            {TABS.map(([id, label, Icon]) => (
              <button
                type="button"
                className="text-button"
                key={id}
                aria-current={tab === id ? "page" : undefined}
                disabled={(!project && id !== "extensions") || busy}
                onClick={() => setTab(id)}
              >
                <Icon size={17} /> {label}
                {id === "review" && proposal && (
                  <span className="studio-tab-count">
                    {proposal.changes.length || "1"}
                  </span>
                )}
              </button>
            ))}
          </nav>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="studio-notice" role="status">
              {notice}
            </p>
          )}
          {tab === "extensions" && (
            <StudioExtensions
              extensions={extensions}
              busy={loading || busy}
              canChoose={!!project}
              onChoose={chooseRecipe}
              onUpdate={updateExtensions}
            />
          )}
          {project && tab === "review" && (
            <StudioReview
              key={proposal?.id || "empty"}
              proposal={proposal}
              unavailable={busy || edited}
              onApply={(paths) => updateProject("apply", { paths })}
              onDismiss={() => updateProject("dismiss")}
              onEditPlan={async (id) => {
                const origin = proposal?.thread_id;
                if (origin && thread?.id !== origin) {
                  try {
                    const source = await request("thread", {
                      id: project.id,
                      thread_id: origin,
                    });
                    setThread(source);
                    setTask(source.turns.at(-1)?.task || "");
                  } catch (e) {
                    setError(e.message);
                    return;
                  }
                } else {
                  setTask(thread?.turns.at(-1)?.task || task);
                }
                setKind("edit");
                setBasis(id);
                setRecipe("");
                setTab("thread");
              }}
            />
          )}
          {project && tab === "history" && (
            <StudioHistory
              project={project}
              unavailable={busy || edited}
              onRestore={(checkpoint) =>
                updateProject("restore", { checkpoint })
              }
              onUndo={() => updateProject("undo")}
            />
          )}
          {project && tab === "files" && (
            <section className="studio-panel" aria-label="Atelier">
              <div className="studio-file-layout">
                <div className="studio-files">
                  <h3>Fichiers</h3>
                  {files.length > 0 && (
                    <label className="studio-search">
                      <MagnifyingGlass size={16} aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Filtrer les fichiers"
                        placeholder="Filtrer les fichiers"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                  )}
                  <div className="studio-filelist">
                    {visibleFiles.length ? (
                      visibleFiles.map((name) => (
                        <div className="studio-file" key={name}>
                          <button
                            type="button"
                            className="text-button"
                            title={name}
                            disabled={busy || edited}
                            aria-current={
                              original === name ? "true" : undefined
                            }
                            onClick={() => chooseFile(name)}
                          >
                            <FileCode size={16} />
                            <span>{name}</span>
                          </button>
                          <input
                            type="checkbox"
                            aria-label={`Inclure ${name} dans le contexte`}
                            disabled={
                              busy ||
                              (!selected.includes(name) && selected.length >= 8)
                            }
                            checked={selected.includes(name)}
                            onChange={(e) =>
                              setSelected((before) =>
                                e.target.checked
                                  ? [...before, name]
                                  : before.filter((item) => item !== name),
                              )
                            }
                          />
                        </div>
                      ))
                    ) : (
                      <p>
                        {files.length
                          ? "Aucun fichier correspondant."
                          : "Aucun fichier ajouté."}
                      </p>
                    )}
                  </div>
                  <div className="workbench-actions">
                    <button
                      className="secondary"
                      disabled={busy || edited}
                      onClick={() => chooseFile("")}
                    >
                      Nouveau fichier
                    </button>
                    <button
                      className="secondary"
                      disabled={busy || edited}
                      onClick={() => importInput.current.click()}
                    >
                      Importer
                    </button>
                    <button
                      className="secondary"
                      disabled={busy || edited}
                      onClick={() => folderInput.current.click()}
                    >
                      <FolderOpen size={16} /> Importer un dossier
                    </button>
                    <input
                      ref={importInput}
                      type="file"
                      multiple
                      hidden
                      onChange={importFiles}
                    />
                    <input
                      ref={folderInput}
                      type="file"
                      webkitdirectory=""
                      hidden
                      onChange={(e) => importFiles(e, true)}
                    />
                  </div>
                </div>
                <form
                  className="studio-editor"
                  ref={editorForm}
                  onKeyDown={(e) => {
                    if (
                      (e.ctrlKey || e.metaKey) &&
                      e.key.toLowerCase() === "s"
                    ) {
                      e.preventDefault();
                      if (edited && !busy && path.trim())
                        editorForm.current.requestSubmit();
                    }
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (
                      !original &&
                      files.some(
                        (name) =>
                          name.toLowerCase() === path.trim().toLowerCase(),
                      )
                    ) {
                      setError(
                        "Ce fichier existe déjà. Sélectionnez-le dans la liste.",
                      );
                      return;
                    }
                    perform("edit", () =>
                      write([{ path: path.trim(), content }], path.trim()),
                    );
                  }}
                >
                  <label className="workbench-field">
                    Chemin relatif
                    <input
                      value={path}
                      maxLength={180}
                      placeholder="src/exemple.py"
                      readOnly={!!original}
                      disabled={busy}
                      onChange={(e) => setPath(e.target.value)}
                    />
                  </label>
                  <label className="workbench-field">
                    Contenu
                    <textarea
                      className="code-editor"
                      rows={10}
                      value={content}
                      maxLength={48000}
                      disabled={busy}
                      spellCheck={false}
                      onChange={(e) => setContent(e.target.value)}
                    />
                  </label>
                  <div className="workbench-actions">
                    <button
                      className="secondary"
                      disabled={busy || !edited}
                      type="button"
                      onClick={() => chooseFile(original)}
                    >
                      Annuler l’édition
                    </button>
                    <button
                      className="secondary"
                      disabled={busy || !edited || !path.trim()}
                    >
                      Enregistrer le fichier
                    </button>
                  </div>
                </form>
              </div>
            </section>
          )}
          {project && tab === "thread" && (
            <section
              className="studio-panel studio-discussion"
              aria-label="Discussion Studio"
            >
              <StudioConversation
                thread={thread}
                proposal={proposal}
                onReview={() => setTab("review")}
              />
              <form className="studio-task" onSubmit={propose}>
                <div
                  className="studio-task-modes"
                  role="group"
                  aria-label="Type de tâche"
                >
                  <button
                    className="secondary"
                    type="button"
                    aria-pressed={kind === "plan"}
                    onClick={() => {
                      setKind("plan");
                      setBasis("");
                      setRecipe("");
                    }}
                    disabled={busy}
                  >
                    Analyser
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    aria-pressed={kind === "edit"}
                    onClick={() => {
                      setKind("edit");
                      setRecipe("");
                    }}
                    disabled={busy}
                  >
                    Modifier
                  </button>
                </div>
                {recipe && (
                  <p className="studio-recipe">
                    {extensions.find((item) => item.id === recipe)?.name}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setRecipe("")}
                      disabled={busy}
                    >
                      Retirer
                    </button>
                  </p>
                )}
                {basis && basis === proposal?.id && (
                  <p className="studio-recipe">
                    Plan d’intervention joint
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setBasis("")}
                      disabled={busy}
                    >
                      Retirer
                    </button>
                  </p>
                )}
                <label className="workbench-field">
                  <span>
                    <Code size={17} />{" "}
                    {kind === "plan"
                      ? "Que faut-il analyser ?"
                      : "Que faut-il modifier ?"}
                  </span>
                  <textarea
                    rows={3}
                    value={task}
                    maxLength={2500}
                    disabled={busy}
                    placeholder={
                      kind === "plan"
                        ? "Exemple : où ajouter une validation des entrées ?"
                        : "Exemple : refuse les valeurs négatives dans le fichier sélectionné."
                    }
                    onChange={(e) => setTask(e.target.value)}
                  />
                </label>
                <p>
                  {selected.length}/8 fichiers ·{" "}
                  {contextSize.toLocaleString("fr-FR")}/6 800 caractères.
                  {contextSize > 6800 && " Réduisez la sélection."}
                </p>
                <div className="workbench-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => setTab("files")}
                  >
                    Choisir les fichiers
                  </button>
                  {pending === "propose" && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() =>
                        api("cancel", {}).catch((e) => setError(e.message))
                      }
                    >
                      Arrêter
                    </button>
                  )}
                  <button
                    className="primary"
                    disabled={
                      !canGenerate ||
                      busy ||
                      edited ||
                      !task.trim() ||
                      contextSize > 6800
                    }
                  >
                    <Sparkle size={17} />{" "}
                    {kind === "plan"
                      ? "Lancer l’analyse"
                      : "Proposer des modifications"}
                  </button>
                </div>
                {pending === "propose" && (
                  <p role="status" className="studio-progress">
                    <span aria-hidden="true" />{" "}
                    {kind === "plan"
                      ? "Le modèle analyse la tâche…"
                      : "Le modèle prépare une proposition…"}
                  </p>
                )}
                {!canGenerate && (
                  <p>
                    Terminez le calibrage et attendez la fin de la réponse en
                    cours pour utiliser le modèle.
                  </p>
                )}
              </form>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
