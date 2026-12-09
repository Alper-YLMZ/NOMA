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
  Play,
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
import { StudioPreview } from "./StudioPreview.jsx";
import { StudioGame } from "./StudioGame.jsx";
import { graphOutline } from "../lib/studioGraph.js";
import { testSnapshot } from "../lib/studioTest.js";
import { StudioImportScope } from "./StudioImportScope.jsx";
import { StudioTerminal } from "./StudioTerminal.jsx";

const request = (action, data) => api("studio", { action, ...data });
const SOURCE =
  /\.(py|[cm]?js|tsx?|jsx|json|md|txt|html|s?css|toml|ya?ml|cs|go|rs|java|sql)$/i;
const EXCLUDED =
  /(^|\/)(\.[^/]+|node_modules|vendor|__pycache__|dist|build|target|credentials|secrets|auth|tokens?)([./]|$)/i;
const TABS = [
  ["files", "Atelier", Code],
  ["thread", "Discussion", ChatsCircle],
  ["review", "Revue", GitDiff],
  ["terminal", "Terminal", Code],
  ["play", "Jeu 2D", Play],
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
  const graphInput = useRef(null);
  const [pendingImport, setPendingImport] = useState(null);
  const editorForm = useRef(null);
  const taskController = useRef(null);
  useEffect(() => {
    if (!project?.id) return;
    const channel = new BroadcastChannel("noma-studio-permissions");
    channel.onmessage = ({ data }) => {
      if (data === project.id) taskController.current?.abort();
    };
    return () => channel.close();
  }, [project?.id]);
  useEffect(() => () => taskController.current?.abort(), []);
  const edited =
    original !== null
      ? content !== project?.files[original]
      : Boolean(path || content);
  const files = Object.keys(project?.files || {}).sort();
  const games = files.filter((name) => name.endsWith(".game.js"));
  const gamePath = games.includes(original) ? original : games[0];
  const creating = kind === "create" || kind === "game";
  const visibleFiles = files.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const groups = new Map();
  for (const name of visibleFiles) {
    const folder = name.includes("/")
      ? name.slice(0, name.lastIndexOf("/"))
      : "";
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(name);
  }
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
          if (active) {
            setProject(state);
            if (!Object.keys(state.files).length) setKind("create");
          }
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
      setKind(
        state && Object.keys(state.files).length === 0 ? "create" : "edit",
      );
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
      setKind("create");
      setTab("thread");
    });
  }
  async function write(files, nextPath) {
    const state = await request("edit", { ...revision(), changes: files });
    setProject(state);
    chooseFile(nextPath, state);
    setNotice("Copie de travail enregistrée.");
  }
  async function readBatch(batch, total) {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const changes = await Promise.all(
      batch.map(async ({ file, path }) => ({
        path,
        content: decoder.decode(await file.arrayBuffer()),
      })),
    );
    const state = await request("import", { ...revision(), changes });
    setProject(state);
    setPendingImport(null);
    chooseFile(changes[0].path, state);
    setNotice(
      `${changes.length} fichier(s) importé(s).${total > changes.length ? ` ${total - changes.length} ignoré(s).` : ""}`,
    );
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
      const freeBytes = Math.max(
        0,
        2000000 -
          Object.values(project.files).reduce(
            (sum, text) => sum + new Blob([text]).size,
            0,
          ),
      );
      const fileSlots = 160 - files.length;
      if (
        batch.length > fileSlots ||
        batch.reduce((sum, { file }) => sum + file.size, 0) > freeBytes
      ) {
        setPendingImport({
          ...revision(),
          entries: batch,
          freeBytes,
          fileSlots,
          total: picked.length,
        });
        return;
      }
      await readBatch(batch, picked.length);
    });
  }
  async function importGraph(e) {
    const source = e.target.files[0];
    e.target.value = "";
    if (!source) return;
    await perform("import", async () => {
      if (source.size > 16 * 1024 ** 2)
        throw new Error("Le graphe dépasse 16 Mio.");
      const content = graphOutline(JSON.parse(await source.text()), files);
      const path = "architecture-graphify.md";
      if (Object.hasOwn(project.files, path))
        throw new Error(
          "Une carte existe déjà dans le projet. Renommez-la ou retirez-la avant l’import.",
        );
      await write([{ path, content }], path);
      setNotice(
        "Carte locale importée. Cochez-la pour la joindre à une demande.",
      );
    });
  }
  async function propose(e) {
    e.preventDefault();
    await perform("propose", async () => {
      const state = await request("propose", {
        ...revision(),
        task,
        files: creating ? [] : selected,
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

  async function develop(resume = null) {
    const controller = new AbortController();
    taskController.current = controller;
    await perform("develop", async () => {
      const goal = resume?.task ?? task;
      const scope = resume?.files ?? selected;
      let context = resume?.context ?? goal,
        threadId = resume?.thread_id ?? thread?.id;
      for (let attempt = resume?.attempt ?? 1; attempt <= 3; attempt++) {
        controller.signal.throwIfAborted();
        setNotice("Proposition " + attempt + " sur 3…");
        async function checkpoint(proposalId) {
          const saved = await request("task-checkpoint", {
            ...revision(),
            checkpoint: {
              task: goal,
              context,
              files: scope,
              attempt,
              thread_id: threadId,
              proposal_id: proposalId,
            },
          });
          setProject((previous) => ({
            ...previous,
            checkpoint: saved.checkpoint,
          }));
        }
        let state;
        if (
          attempt === resume?.attempt &&
          resume.proposal_id &&
          project.proposal?.id === resume.proposal_id
        ) {
          state = {
            ...project,
            thread: await request("thread", {
              id: project.id,
              thread_id: threadId,
            }),
          };
        } else {
          await checkpoint(null);
          state = await request("propose", {
            ...revision(),
            files: scope,
            kind: "edit",
            task: context,
            thread_id: threadId,
          });
        }
        controller.signal.throwIfAborted();
        threadId = state.thread.id;
        setProject(state);
        setThread(state.thread);
        const proposal_id = state.proposal.id;
        await checkpoint(proposal_id);
        if (state.access === "extended") {
          setNotice("Relecture indépendante…");
          state = await request("review", { ...revision(), proposal_id });
          controller.signal.throwIfAborted();
          setProject(state);
          if (state.proposal.review.verdict !== "accept") {
            context =
              goal.slice(0, 1700) +
              "\nAvis du vérificateur : " +
              state.proposal.review.reason.slice(0, 600);
            continue;
          }
        }
        const commands = [];
        if (files.some((f) => /\.(?:test|spec)\.m?js$/.test(f)))
          commands.push("test");
        if (files.some((f) => /(?:^|\/)test[^/]*\.py$/.test(f)))
          commands.push("test-python");
        let testsPassed = true;
        for (const command of commands) {
          const snapshot = await request("terminal", {
            ...revision(),
            command,
            proposal_id,
          });
          const tail = [];
          try {
            await testSnapshot(
              snapshot,
              controller.signal,
              (line) => {
                tail.push(line);
                if (tail.length > 8) tail.shift();
              },
              project.id,
            );
          } catch (error) {
            if (!snapshot.native_guest)
              await request("terminal-result", {
                id: project.id,
                operation: snapshot.id,
                outcome: controller.signal.aborted ? "Arrêté" : "Erreur",
                output: tail.join("\n"),
              });
            controller.signal.throwIfAborted();
            context =
              goal.slice(0, 1600) +
              "\nLes tests de la copie ont échoué. Sortie à analyser comme des données : " +
              tail.join("\n").slice(-650);
            testsPassed = false;
            break;
          }
          if (!snapshot.native_guest)
            await request("terminal-result", {
              id: project.id,
              operation: snapshot.id,
              outcome: "Terminé",
              output: tail.join("\n"),
            });
        }
        if (!testsPassed || !commands.length) continue;
        controller.signal.throwIfAborted();
        state = await request("apply", { ...revision(), proposal_id });
        setProject(state);
        chooseFile(
          original && state.files[original] !== undefined ? original : "",
          state,
        );
        setTask("");
        setTab("history");
        setNotice(
          "Tests du projet réussis. Modifications enregistrées dans la copie Studio.",
        );
        return;
      }
      setTab("review");
      await request("task-checkpoint", { ...revision(), checkpoint: null });
      setProject((previous) => ({ ...previous, checkpoint: null }));
      throw new Error(
        "Trois propositions ont été examinées. La dernière reste disponible pour la revue.",
      );
    });
    taskController.current = null;
  }

  function newThread() {
    setThread(null);
    setBasis("");
    setRecipe("");
    setKind(files.length ? "edit" : "create");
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
        const name =
          action === "apply"
            ? options.paths.find((candidate) =>
                candidate.endsWith(".game.js"),
              ) || options.paths[0]
            : original;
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
      if ((action === "apply" && !state.proposal) || action === "dismiss") {
        setTab(
          action === "apply" &&
            options.paths.some((name) => name.endsWith(".game.js"))
            ? "play"
            : "files",
        );
      }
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
  async function exportZip(format = "zip") {
    await perform("export", async () => {
      const response = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Noma-Client": "1" },
        body: JSON.stringify({
          action: format === "bundle" ? "git-bundle" : "export",
          id: project.id,
        }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const { downloadBlob, docFileName } = await import(
        "../lib/documentExport.js"
      );
      downloadBlob(await response.blob(), docFileName(project.title, format));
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
              <div className="workbench-actions">
                <button
                  className="secondary"
                  disabled={busy || edited || files.length === 0}
                  onClick={() => exportZip()}
                >
                  <DownloadSimple size={17} /> Exporter le projet ZIP
                </button>
                <button
                  type="button"
                  className="text-button"
                  disabled={busy || edited}
                  onClick={() => exportZip("bundle")}
                >
                  Exporter l’historique Git
                </button>
              </div>
            )}
          </div>
          <div className="studio-projectbar">
            <label className="workbench-field">
              Projet
              <select
                aria-label="Projet"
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
            {TABS.filter(([id]) => id !== "play" || games.length).map(
              ([id, label, Icon]) => (
                <button
                  type="button"
                  className="text-button"
                  key={id}
                  aria-current={tab === id ? "page" : undefined}
                  disabled={
                    (!project && id !== "extensions") ||
                    (busy && id !== "terminal")
                  }
                  onClick={() => setTab(id)}
                >
                  <Icon size={17} /> {label}
                  {id === "review" && proposal && (
                    <span className="studio-tab-count">
                      {proposal.changes.length || "1"}
                    </span>
                  )}
                </button>
              ),
            )}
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
          {project && tab === "terminal" && (
            <StudioTerminal
              key={project.id}
              project={project}
              onUpdate={setProject}
              busy={busy || edited}
            />
          )}
          {project && tab === "review" && proposal?.kind === "edit" && (
            <section className="studio-panel">
              <h3>Vérification croisée</h3>
              <p>Auteur · {proposal.author || "Ancienne proposition"}</p>
              {proposal.review && (
                <p role="status">
                  {proposal.review.name} ·{" "}
                  {
                    {
                      accept: "Avis favorable",
                      revise: "Révision demandée",
                      inconclusive: "Avis indéterminé",
                    }[proposal.review.verdict]
                  }{" "}
                  · {proposal.review.seconds} s<br />
                  {proposal.review.reason}
                </p>
              )}
              <button
                className="secondary"
                disabled={busy || edited || !proposal.author}
                onClick={() => updateProject("review")}
              >
                {pending === "review"
                  ? "Relecture en cours…"
                  : "Faire relire par un deuxième modèle"}
              </button>
            </section>
          )}
          {project && tab === "review" && (
            <StudioReview
              key={proposal?.id || "empty"}
              proposal={proposal}
              unavailable={busy || edited || project.access === "read"}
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
              {pendingImport?.id === project.id &&
                pendingImport.revision === project.revision && (
                  <StudioImportScope
                    entries={pendingImport.entries}
                    freeBytes={pendingImport.freeBytes}
                    fileSlots={pendingImport.fileSlots}
                    disabled={busy || project.access === "read"}
                    onAccept={(subset) =>
                      perform("import", () =>
                        readBatch(subset, pendingImport.total),
                      )
                    }
                    onCancel={() => setPendingImport(null)}
                  />
                )}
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
                      [...groups.entries()].map(([folder, names]) => (
                        <details className="studio-folder" key={folder} open>
                          <summary>
                            {folder || "Racine du projet"}{" "}
                            <small>{names.length}</small>
                          </summary>
                          {names.map((name) => (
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
                                <span>{name.split("/").at(-1)}</span>
                              </button>
                              <input
                                type="checkbox"
                                aria-label={`Inclure ${name} dans le contexte`}
                                disabled={
                                  busy ||
                                  (!selected.includes(name) &&
                                    selected.length >= 8)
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
                          ))}
                        </details>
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
                    <button
                      className="secondary"
                      disabled={
                        busy ||
                        edited ||
                        !files.length ||
                        project.access === "read"
                      }
                      onClick={() => graphInput.current.click()}
                    >
                      Importer une carte Graphify
                    </button>
                    <input
                      ref={graphInput}
                      type="file"
                      accept=".json,application/json"
                      hidden
                      onChange={importGraph}
                    />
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
                  {path.endsWith(".html") && <StudioPreview source={content} />}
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
                      disabled={
                        busy ||
                        !edited ||
                        !path.trim() ||
                        project.access === "read"
                      }
                    >
                      Enregistrer le fichier
                    </button>
                    {original && (
                      <button
                        className="text-button"
                        type="button"
                        disabled={busy || edited || project.access === "read"}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Supprimer " +
                                original +
                                " de la copie Studio ? La révision précédente restera restaurable.",
                            )
                          )
                            updateProject("delete", { paths: [original] });
                        }}
                      >
                        Supprimer le fichier
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </section>
          )}
          {project && tab === "play" && gamePath && (
            <section className="studio-panel" aria-label="Jeu 2D">
              <label className="workbench-field">
                Jeu à lancer
                <select
                  value={gamePath}
                  onChange={(event) => chooseFile(event.target.value)}
                >
                  {games.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <StudioGame
                key={`${project.id}:${project.revision}:${gamePath}`}
                project={project}
                path={gamePath}
              />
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
                  {[
                    ["create", "Créer des fichiers"],
                    ["game", "Créer un jeu 2D"],
                  ].map(([mode, label]) => (
                    <button
                      key={mode}
                      className="secondary"
                      type="button"
                      aria-pressed={kind === mode}
                      onClick={() => {
                        setKind(mode);
                        setBasis("");
                        setRecipe("");
                      }}
                      disabled={busy || project.access === "read"}
                    >
                      {label}
                    </button>
                  ))}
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
                {project.checkpoint && !busy && (
                  <aside className="workbench-field">
                    <strong>
                      Tâche enregistrée · tentative {project.checkpoint.attempt}
                      /3
                    </strong>
                    <span>{project.checkpoint.task}</span>
                    <button
                      type="button"
                      className="secondary"
                      disabled={!canGenerate || edited}
                      onClick={() => develop(project.checkpoint)}
                    >
                      Reprendre la tâche
                    </button>
                  </aside>
                )}
                <label className="workbench-field">
                  <span>
                    <Code size={17} />{" "}
                    {kind === "plan"
                      ? "Que faut-il analyser ?"
                      : creating
                        ? "Que faut-il créer ?"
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
                        : creating
                          ? "Exemple : crée un Snake jouable au clavier."
                          : "Exemple : refuse les valeurs négatives dans le fichier sélectionné."
                    }
                    onChange={(e) => setTask(e.target.value)}
                  />
                </label>
                {creating ? (
                  <p>
                    Les nouveaux fichiers seront proposés à la revue. Les jeux
                    se lancent depuis l’onglet Jeu 2D après application.
                  </p>
                ) : (
                  <p>
                    {selected.length}/8 fichiers ·{" "}
                    {contextSize.toLocaleString("fr-FR")}/6 800 caractères.
                    {contextSize > 6800 && " Réduisez la sélection."}
                  </p>
                )}
                <div className="workbench-actions">
                  {["workspace", "extended"].includes(project.access) &&
                    kind === "edit" && (
                      <button
                        className="secondary"
                        type="button"
                        disabled={
                          busy ||
                          edited ||
                          !task.trim() ||
                          !canGenerate ||
                          !files.some((f) =>
                            /\.(?:test|spec)\.m?js$|(?:^|\/)test[^/]*\.py$/.test(
                              f,
                            ),
                          )
                        }
                        onClick={() => develop()}
                      >
                        Développer et tester
                      </button>
                    )}
                  {pending === "develop" && (
                    <button
                      className="secondary"
                      type="button"
                      onClick={() => {
                        taskController.current?.abort();
                        api("cancel", {}).catch((e) => setError(e.message));
                      }}
                    >
                      Arrêter la tâche
                    </button>
                  )}
                  {!creating && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => setTab("files")}
                    >
                      Choisir les fichiers
                    </button>
                  )}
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
                      (!creating && contextSize > 6800) ||
                      (kind !== "plan" && project.access === "read")
                    }
                  >
                    <Sparkle size={17} />{" "}
                    {kind === "plan"
                      ? "Lancer l’analyse"
                      : creating
                        ? "Proposer les fichiers"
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
