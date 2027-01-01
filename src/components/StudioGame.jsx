import { tr } from "../lib/i18n.js";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";

const colors = [
  "#231e30",
  "#a9e3ad",
  "#e79bbc",
  "#efcc80",
  "#b99cea",
  "#f7f3fa",
];
const arrows = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Enter: "start",
};
const report = (id, operation, outcome, output = "") =>
  api("studio", { action: "terminal-result", id, operation, outcome, output });

export function StudioGame({ project, path }) {
  const controls = {
    up: tr("Haut", "Up"),
    left: tr("Gauche", "Left"),
    down: tr("Bas", "Down"),
    right: tr("Droite", "Right"),
    start: tr("Redémarrer", "Restart"),
  };
  const [active, setActive] = useState(false);
  const [scene, setScene] = useState(null);
  const [error, setError] = useState("");
  const canvas = useRef(null);
  const run = useRef(null);
  const keys = useRef(new Set());

  function stop(outcome = "Arrêté", output = "") {
    const session = run.current;
    if (!session) return;
    run.current = null;
    keys.current.clear();
    clearTimeout(session.timer);
    session.worker?.terminate();
    if (session.operation)
      report(project.id, session.operation, outcome, output).catch(() => {});
  }

  useEffect(() => {
    const channel = new BroadcastChannel("noma-studio-permissions");
    channel.onmessage = ({ data }) => {
      if (data === project.id) {
        stop();
        setActive(false);
      }
    };
    return () => {
      stop();
      channel.close();
    };
  }, [project.id]);

  useEffect(() => {
    if (!scene || !canvas.current) return;
    const context = canvas.current.getContext("2d");
    context.fillStyle = colors[0];
    context.fillRect(0, 0, 384, 384);
    const side = Math.floor(384 / Math.max(scene.width, scene.height));
    const dx = Math.floor((384 - scene.width * side) / 2);
    const dy = Math.floor((384 - scene.height * side) / 2);
    if (side > 16) {
      context.fillStyle = "#342d44";
      for (let x = 0; x < scene.width; x++)
        for (let y = 0; y < scene.height; y++)
          context.fillRect(dx + x * side, dy + y * side, side - 2, side - 2);
    }
    for (const [x, y, color] of scene.cells) {
      context.fillStyle = colors[color];
      const inset = side > 16 && color !== 4 ? Math.floor(side * 0.19) : 0;
      const size = side - (side > 16 ? 2 : 1) - 2 * inset;
      context.fillRect(
        dx + x * side + inset,
        dy + y * side + inset,
        size,
        size,
      );
    }
  }, [scene]);

  async function play() {
    if (run.current || project.access === "read") return;
    const session = {};
    run.current = session;
    setActive(true);
    setScene(null);
    setError("");

    function fail(message) {
      if (run.current !== session) return;
      stop("Erreur", message);
      setActive(false);
      setError(message);
    }
    try {
      const snapshot = await api("studio", {
        action: "terminal",
        id: project.id,
        revision: project.revision,
        command: `play "${path}"`,
      });
      if (run.current !== session) {
        await report(project.id, snapshot.id, "Arrêté");
        return;
      }
      session.operation = snapshot.id;
      session.worker = new Worker(
        new URL("../lib/studioWorker.js", import.meta.url),
        { type: "module" },
      );
      function frame() {
        if (document.hidden) {
          session.timer = setTimeout(frame, 500);
          return;
        }
        session.timer = setTimeout(
          () =>
            fail(tr("Le jeu ne répond plus.", "The game stopped responding.")),
          1500,
        );
        session.worker.postMessage({ frame: true, keys: [...keys.current] });
        keys.current.clear();
      }
      session.worker.onmessage = ({ data }) => {
        if (run.current !== session) return;
        clearTimeout(session.timer);
        if (data.scene) {
          setScene(data.scene);
          session.timer = setTimeout(frame, 120);
        } else if (data.ready) {
          canvas.current?.focus();
          keys.current.add("start");
          frame();
        } else if (data.done) {
          fail(
            data.line ||
              tr("Impossible de lancer le jeu.", "Unable to start the game."),
          );
        }
      };
      session.worker.onerror = () =>
        fail(
          tr(
            "Impossible de lancer le moteur du jeu.",
            "Unable to start the game engine.",
          ),
        );
      session.timer = setTimeout(
        () =>
          fail(
            tr(
              "Le moteur du jeu ne répond plus.",
              "The game engine stopped responding.",
            ),
          ),
        6000,
      );
      session.worker.postMessage({ ...snapshot, language: tr("fr", "en") });
    } catch (e) {
      fail(e.message);
    }
  }

  return (
    <div className="studio-game">
      <div className="workbench-actions">
        <button
          type="button"
          className="primary"
          onClick={play}
          disabled={active || project.access === "read"}
        >
          {tr("Jouer", "Play")}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={!active}
          onClick={() => {
            stop(
              "Terminé",
              tr("Jeu fermé par l’utilisateur.", "Game closed by the user."),
            );
            setActive(false);
          }}
        >
          {tr("Arrêter le jeu", "Stop game")}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {project.access === "read" && (
        <p>
          {tr(
            "L’exécution est désactivée en lecture seule.",
            "You can’t run games in read-only mode.",
          )}
        </p>
      )}
      <canvas
        ref={canvas}
        width={384}
        height={384}
        tabIndex={active ? 0 : -1}
        aria-label={tr("Grille du jeu", "Game grid")}
        onKeyDown={(event) => {
          const key = arrows[event.key];
          if (active && typeof key === "string") {
            event.preventDefault();
            keys.current.add(key);
          }
        }}
      />
      <p>
        {tr(
          "Flèches pour jouer, Entrée pour",
          "Use the arrow keys to play and press Enter to",
        )}{" "}
        {scene?.next
          ? tr("continuer", "continue")
          : tr("redémarrer", "restart")}
        . Score <output>{scene?.score ?? 0}</output>
      </p>
      {scene?.message && <p role="status">{scene.message}</p>}
      <div
        className="workbench-actions"
        role="group"
        aria-label={tr("Commandes du jeu", "Game controls")}
      >
        {Object.entries(controls).map(([key, text]) => (
          <button
            key={key}
            type="button"
            className="secondary"
            disabled={!active}
            onClick={() => keys.current.add(key)}
          >
            {key === "start" && scene?.next
              ? tr("Niveau suivant", "Next level")
              : text}
          </button>
        ))}
      </div>
    </div>
  );
}
