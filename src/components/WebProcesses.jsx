import { tr, locale } from "../lib/i18n.js";
import { useState, useEffect, useImperativeHandle, useRef } from "react";
import { api } from "../lib/api.js";
import { studioLabel } from "../lib/studioMessages.js";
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
      throw new Error(
        tr(
          "Une opération serveur est déjà en cours.",
          "A server operation is already in progress.",
        ),
      );
    }
    const ticket = ++sequence.current;
    setBusy(action);
    setError("");
    try {
      if (action === "web-start") {
        if (disabled)
          throw new Error(
            tr(
              "Terminez vos modifications avant de lancer le serveur.",
              "Finish editing before starting the server.",
            ),
          );
        if (!selected || !entries.includes(selected))
          throw new Error(
            tr(
              "Choisissez une application HTML ou Flask.",
              "Choose an HTML or Flask app.",
            ),
          );
        if (selected.endsWith(".py") && status?.pack?.download_bytes)
          throw new Error(
            tr(
              "Téléchargez le pack Flask avec le bouton du serveur avant de lancer l’application.",
              "Use the server button to download the Flask package before starting the app.",
            ),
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
      if (ticket !== sequence.current)
        return tr("Lancement annulé.", "Launch cancelled.");
      if (current.pack) setStatus(current);
      if (action === "web-start")
        return (
          tr("Serveur local prêt · ", "Local server ready · ") +
          selected +
          " · " +
          new URL(current.url).host +
          tr(
            "\nOuvrez-le avec « open » et arrêtez-le avec « stop ».",
            "\nUse “open” to launch the preview and “stop” to stop the server.",
          )
        );
      if (action === "web-open")
        return tr(
          "Ouverture dans le navigateur demandée.",
          "Requested to open in your browser.",
        );
      if (action === "web-stop")
        return tr("Serveur arrêté.", "Server stopped.");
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
      <h4>{tr("Serveur local", "Local server")}</h4>
      <div className="row-actions">
        <select
          aria-label={tr("Point d’entrée du serveur", "Server entry point")}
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
            {tr("Télécharger le pack Flask ·", "Download Flask package ·")}{" "}
            {(missing / 1048576).toLocaleString(locale(), {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}{" "}
            {tr("Mio", "MiB")}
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
              {tr("Lancer le serveur", "Start server")}
            </button>
          )
        )}
        {status?.url && (
          <button
            className="secondary"
            disabled={!!busy}
            onClick={button("web-open")}
          >
            {tr("Ouvrir dans le navigateur", "Open in browser")}
          </button>
        )}
        {(status?.url || starting) && (
          <button
            className="text-button"
            disabled={busy === "web-stop"}
            onClick={button("web-stop")}
          >
            {tr("Arrêter le serveur", "Stop server")}
          </button>
        )}
      </div>
      {busy && (
        <p role="status">
          {busy === "web-pack"
            ? tr(
                "Téléchargement et vérification…",
                "Downloading and verifying…",
              )
            : tr("Opération en cours…", "Working…")}
        </p>
      )}
      {status?.url && (
        <p>
          {tr(
            "Accessible sur cet ordinateur ·",
            "Available on this computer ·",
          )}{" "}
          {new URL(status.url).host}
        </p>
      )}
      {status?.issues?.length > 0 && (
        <div className="batch-checks">
          <strong>{tr("Signalements du navigateur", "Browser reports")}</strong>
          <small>
            {tr(
              "Uniquement dans cet aperçu. Vérifiez le fichier avant de le modifier.",
              "These reports apply to this preview only. Check the file before editing it.",
            )}
          </small>
          {status.issues.map((issue, i) => (
            <div className="row-actions" key={i}>
              <span>
                {studioLabel(issue.message)}
                {issue.path ? " · " + issue.path : ""}
                {issue.line ? tr(" · ligne ", " · line ") + issue.line : ""}
              </span>
              {issue.path && Object.hasOwn(project.files, issue.path) && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onInspect(issue)}
                >
                  {tr("Voir le fichier", "View file")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {!!status?.logs?.length && (
        <details>
          <summary>{tr("Journal du serveur", "Server log")}</summary>
          <pre>{status.logs.join("\n")}</pre>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
