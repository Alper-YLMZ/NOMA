import { useEffect, useRef, useState } from "react";
import { testSnapshot } from "../lib/studioTest.js";
import { WebProcesses } from "./WebProcesses.jsx";
import { previewCommand } from "../lib/studioPreview.js";
import { api } from "../lib/api.js";

const accessNames = {
  read: "Lecture seule",
  manual: "Validation manuelle",
  workspace: "Espace de travail",
  extended: "Espace de travail avec vérification croisée",
};
const call = (action, data) => api("studio", { action, ...data });

export function StudioTerminal({ project, onUpdate, busy, onInspect }) {
  const [input, setInput] = useState("ls");
  const [lines, setLines] = useState([]);
  const [compiled, setCompiled] = useState(null);
  const [running, setRunning] = useState(false);
  const active = useRef(null);
  const web = useRef(null);
  const launching = useRef(false);
  const packageInput = useRef(null);
  const mounted = useRef(true);
  const generation = useRef(0);
  const output = useRef(null);
  const target = { id: project.id, revision: project.revision };
  const append = (text) => setLines((old) => [...old, text].slice(-150));
  function finish() {
    active.current?.abort();
    active.current = null;
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current++;
      finish("Arrêté");
    };
  }, []);
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight;
  }, [lines]);
  async function submit(event) {
    event.preventDefault();
    if (running || busy) return;
    if (/^\s*play\b/.test(input)) {
      append(
        "Pour lancer un fichier .game.js, ouvrez l’onglet Jeu 2D et sélectionnez Jouer.",
      );
      return;
    }
    const ticket = ++generation.current;
    setRunning(true);
    append("$ " + input);
    try {
      const preview = previewCommand(input, project.files);
      if (preview) {
        launching.current = preview.action === "web-start";
        try {
          const message = await web.current.act(preview.action, preview.entry);
          if (mounted.current && generation.current === ticket) {
            append(message);
            const state = await call("open", { id: project.id });
            if (mounted.current && generation.current === ticket)
              onUpdate(state);
          }
        } finally {
          if (generation.current === ticket) {
            launching.current = false;
            if (mounted.current) setRunning(false);
          }
        }
        return;
      }
      const result = await call("terminal", { ...target, command: input });
      if (!mounted.current || generation.current !== ticket) {
        if (result.native_guest)
          await call("terminal-stop", { id: project.id, operation: result.id });
        else if (result.entries)
          await call("terminal-result", {
            id: project.id,
            operation: result.id,
            outcome: "Arrêté",
          });
        return;
      }
      if (!result.entries && !result.native_guest) {
        setLines((old) => [...old, ...result.lines].slice(-150));
        const state = await call("open", { id: project.id });
        if (mounted.current) {
          onUpdate(state);
          setRunning(false);
        }
        return;
      }
      const controller = new AbortController();
      active.current = controller;
      let outcome = "Terminé",
        captured = "";
      try {
        const built = await testSnapshot(
          result,
          controller.signal,
          (line) => {
            captured = (captured + line + "\n").slice(-4000);
            if (mounted.current) append(line);
          },
          project.id,
        );
        if (
          typeof built === "string" &&
          mounted.current &&
          generation.current === ticket
        )
          setCompiled(built);
      } catch (error) {
        outcome = controller.signal.aborted ? "Arrêté" : "Erreur";
        if (mounted.current) append(error.message);
      } finally {
        if (!result.native_guest)
          await call("terminal-result", {
            id: project.id,
            operation: result.id,
            outcome,
            output: captured,
          });
        if (mounted.current && generation.current === ticket) {
          append(outcome);
          setRunning(false);
          onUpdate(await call("open", { id: project.id }));
        }
        if (active.current === controller) active.current = null;
      }
    } catch (error) {
      if (mounted.current && generation.current === ticket) {
        append(error.message);
        setRunning(false);
      }
    }
  }
  async function importWheel(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 3000000)
        throw new Error("Choisissez une roue de 3 Mo maximum.");
      if (
        !window.confirm(
          "Importer les modules Python de " +
            file.name +
            " dans la copie du projet ?",
        )
      )
        return;
      const wheel = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(new Error("Lecture impossible."));
        reader.readAsDataURL(file);
      });
      const state = await call("install-package", {
        ...target,
        wheel,
        confirmed: true,
      });
      onUpdate(state);
      append("Dépendance importée · SHA-256 " + state.package_sha256);
    } catch (error) {
      append(error.message);
    }
  }
  async function permissions(level) {
    generation.current++;
    finish("Arrêté");
    try {
      const state = await call("permissions", { ...target, level });
      setRunning(false);
      onUpdate(state);
      const channel = new BroadcastChannel("noma-studio-permissions");
      channel.postMessage(project.id);
      channel.close();
    } catch (error) {
      append(error.message);
    }
  }
  return (
    <section className="studio-panel studio-terminal">
      <h3>Terminal du projet</h3>
      <WebProcesses
        project={project}
        onInspect={onInspect}
        commandRef={web}
        disabled={busy}
      />
      <label className="workbench-field">
        Autorisations
        <select
          value={project.access}
          onChange={(event) => permissions(event.target.value)}
        >
          {Object.entries(accessNames).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p>
        Python et JavaScript s’exécutent dans des machines virtuelles
        WebAssembly locales. Les scripts lisent la copie de travail autorisée.
      </p>
      <pre ref={output} role="log" aria-label="Sortie du terminal">
        {lines.join("\n") || "Prêt."}
      </pre>
      <form onSubmit={submit}>
        <label className="workbench-field">
          Commande
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={220}
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        {running ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              generation.current++;
              if (launching.current) {
                launching.current = false;
                web.current
                  .act("web-stop")
                  .then(append, (error) => append(error.message));
              }
              finish("Arrêté");
              setRunning(false);
            }}
          >
            Arrêter
          </button>
        ) : (
          <button className="primary" disabled={busy || !input.trim()}>
            Exécuter
          </button>
        )}
      </form>
      <input
        type="file"
        accept=".whl"
        hidden
        ref={packageInput}
        onChange={importWheel}
      />
      <button
        className="secondary"
        disabled={busy || running || project.access === "read"}
        onClick={() => packageInput.current.click()}
      >
        Importer une dépendance Python (.whl)
      </button>
      <small>
        ls · map · cat fichier · check fichier · run fichier.js · test · python
        fichier.py · compile fichier.py · test-python · test-flask · build
        entrée.ts · git diff · git log · serve index.html · serve app.py · open
        · stop
      </small>
      {compiled !== null && (
        <button
          className="secondary"
          onClick={async () => {
            const { downloadBlob } = await import("../lib/documentExport.js");
            downloadBlob(
              new Blob([compiled], { type: "text/javascript" }),
              "studio-build.mjs",
            );
          }}
        >
          Télécharger le module compilé
        </button>
      )}
      {project.operations?.length > 0 && (
        <details>
          <summary>Historique des commandes</summary>
          {project.operations.map((op) => (
            <details key={op.id}>
              <summary>
                <code>{op.command}</code> · {op.outcome}
              </summary>
              {op.review && <p>{op.review}</p>}
              <pre>{op.output || "Aucune sortie."}</pre>
            </details>
          ))}
        </details>
      )}
    </section>
  );
}
