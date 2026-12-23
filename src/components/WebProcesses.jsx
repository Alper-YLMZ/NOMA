import { useState, useEffect, useImperativeHandle, useRef } from "react";
import { api } from "../lib/api.js";
export function WebProcesses({ project, onInspect, commandRef, disabled }) {
  const sequence = useRef(0);
  const entries = Object.keys(project.files)
    .filter((p) => p.endsWith(".html") || p.endsWith(".py"))
    .sort();
  const [picked, setPicked] = useState(""),
    [status, setStatus] = useState(null),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const entry = entries.includes(picked)
    ? picked
    : entries.find((p) => p === "index.html" || p === "app.py") ||
      entries[0] ||
      "";
  useEffect(() => {
    let active = true;
    async function read() {
      const ticket = sequence.current;
      try {
        const result = await api("studio", {
          action: "web-status",
          id: project.id,
        });
        if (active && ticket === sequence.current) setStatus(result);
      } catch (e) {
        if (active && ticket === sequence.current) setError(e.message);
      }
    }
    read();
    const timer = setInterval(() => {
      if (!document.hidden) read();
    }, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [project.id]);
  async function act(action, selected = entry) {
    if (busy && !(action === "web-stop" && busy === "web-start")) {
      throw new Error("Une opération serveur est déjà en cours.");
    }
    const ticket = ++sequence.current;
    setBusy(action);
    setError("");
    try {
      if (action === "web-start") {
        if (disabled)
          throw new Error(
            "Terminez vos modifications avant de lancer le serveur.",
          );
        if (!selected || !entries.includes(selected))
          throw new Error("Choisissez une application HTML ou Flask.");
        if (selected.endsWith(".py") && status?.pack?.download_bytes)
          throw new Error(
            "Téléchargez le pack Flask avec le bouton du serveur avant de lancer l’application.",
          );
        setPicked(selected);
      }
      const current = await api("studio", {
        action,
        id: project.id,
        revision: project.revision,
        entry: selected,
        confirmed: true,
      });
      if (ticket !== sequence.current) return "Lancement annulé.";
      if (current.pack) setStatus(current);
      if (action === "web-start")
        return (
          "Serveur local prêt · " +
          selected +
          " · " +
          new URL(current.url).host +
          "\nOuvrez-le avec « open » et arrêtez-le avec « stop »."
        );
      if (action === "web-open")
        return "Ouverture dans le navigateur demandée.";
      if (action === "web-stop") return "Serveur arrêté.";
    } catch (e) {
      if (ticket === sequence.current) setError(e.message);
      throw e;
    } finally {
      if (ticket === sequence.current) {
        sequence.current++;
        setBusy("");
      }
    }
  }
  useImperativeHandle(commandRef, () => ({ act }));
  // A button reports errors here, while terminal commands also relay them to the log.
  const button = (action) => () => act(action).catch(() => {});
  const starting = busy === "web-start" || status?.starting;
  const missing = status?.pack?.download_bytes;
  return (
    <section className="studio-web">
      <h4>Serveur local</h4>
      <div className="row-actions">
        <select
          aria-label="Point d’entrée du serveur"
          value={entry}
          onChange={(e) => setPicked(e.target.value)}
          disabled={!!busy || !!starting || !!status?.url}
        >
          {entries.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        {entry.endsWith(".py") && missing > 0 ? (
          <button
            className="secondary"
            disabled={!!busy || project.access === "read"}
            onClick={button("web-pack")}
          >
            Télécharger le pack Flask · {(missing / 1048576).toFixed(1)} Mio
          </button>
        ) : (
          !status?.url &&
          !starting && (
            <button
              className="secondary"
              disabled={
                disabled ||
                !status ||
                !entry ||
                !!busy ||
                project.access === "read"
              }
              onClick={button("web-start")}
            >
              Lancer le serveur
            </button>
          )
        )}
        {status?.url && (
          <button
            className="secondary"
            disabled={!!busy}
            onClick={button("web-open")}
          >
            Ouvrir dans le navigateur
          </button>
        )}
        {(status?.url || starting) && (
          <button
            className="text-button"
            disabled={busy === "web-stop"}
            onClick={button("web-stop")}
          >
            Arrêter le serveur
          </button>
        )}
      </div>
      {busy && (
        <p role="status">
          {busy === "web-pack"
            ? "Téléchargement et vérification…"
            : "Opération en cours…"}
        </p>
      )}
      {status?.url && (
        <p>Accessible sur cet ordinateur · {new URL(status.url).host}</p>
      )}
      {status?.issues?.length > 0 && (
        <div className="batch-checks">
          <strong>Signalements du navigateur</strong>
          <small>
            Uniquement dans cet aperçu. Vérifiez le fichier avant de le
            modifier.
          </small>
          {status.issues.map((issue, i) => (
            <div className="row-actions" key={i}>
              <span>
                {issue.message}
                {issue.path ? " · " + issue.path : ""}
                {issue.line ? " · ligne " + issue.line : ""}
              </span>
              {issue.path && Object.hasOwn(project.files, issue.path) && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onInspect(issue)}
                >
                  Voir le fichier
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {!!status?.logs?.length && (
        <details>
          <summary>Journal du serveur</summary>
          <pre>{status.logs.join("\n")}</pre>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
