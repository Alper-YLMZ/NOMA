import { tr } from "./i18n.js";
// The guest receives source strings, an in-memory module loader and a text sink.
// No host objects, system environment, browser bindings or file handles are shared.
export function executeProject(
  module,
  files,
  entry,
  write,
  deadline = Date.now() + 10000,
) {
  startProject(module, files, entry, write, deadline).close();
}

function startProject(module, files, entry, write, deadline) {
  const runtime = module.newRuntime();
  runtime.setMemoryLimit(24 * 1024 * 1024);
  runtime.setMaxStackSize(256 * 1024);
  runtime.setInterruptHandler(() => Date.now() >= deadline);
  const context = runtime.newContext();
  let remaining = 12000;
  const output = context.newFunction("__print", (value) => {
    if (remaining > 0) {
      const line = context.getString(value).slice(0, Math.min(1500, remaining));
      remaining -= line.length + 1;
      write(line);
    }
  });
  context.setProp(context.global, "__print", output);
  output.dispose();
  runtime.setModuleLoader((name) => {
    if (!Object.hasOwn(files, name) || !/\.(?:m?js)$/i.test(name))
      throw new Error(
        tr("Module absent du projet : ", "Module not found in this project: ") +
          name,
      );
    return files[name];
  });
  function evaluate(source, name, type) {
    const result = context.evalCode(source, name, { type });
    if (result.error) {
      const message = context.getProp(result.error, "message");
      try {
        throw new Error(
          context.getString(message).slice(0, 1000) ||
            tr("Échec JavaScript", "JavaScript error"),
        );
      } finally {
        message.dispose();
        result.error.dispose();
      }
    }
    return result.value;
  }
  const close = () => {
    context.dispose();
    runtime.dispose();
  };
  let moduleResult,
    ready = false;
  try {
    evaluate(
      `globalThis.console = Object.freeze({log: (...v) => __print(v.map(String).join(" ").slice(0,1500)), error: (...v) => __print(v.map(String).join(" ").slice(0,1500))});
      globalThis.assert = (condition, message = ${JSON.stringify(tr("Assertion échouée", "Assertion failed"))}) => { if (!condition) throw new Error(String(message)); };`,
      "studio",
      "global",
    ).dispose();
    moduleResult = evaluate(files[entry], entry, "module");
    while (runtime.hasPendingJob()) {
      if (Date.now() >= deadline)
        throw new Error(tr("Temps de calcul atteint.", "Time limit reached."));
      const jobs = runtime.executePendingJobs(16);
      if (jobs.error) {
        jobs.error.dispose();
        throw new Error(
          tr(
            "Erreur dans une tâche asynchrone.",
            "Error in an asynchronous task.",
          ),
        );
      }
    }
    const state = context.getPromiseState(moduleResult);
    if (state.type === "pending")
      throw new Error(
        tr(
          "Le module attend une opération indisponible.",
          "The module is waiting for an unavailable operation.",
        ),
      );
    if (state.type === "rejected") {
      const error = context.dump(state.error);
      state.error.dispose();
      throw new Error(String(error?.message ?? error).slice(0, 1000));
    }
    if (!state.notAPromise) state.value.dispose();
    ready = true;
    return {
      close,
      evaluate(source, budget) {
        deadline = Date.now() + budget;
        const value = evaluate(source, "studio-frame", "global");
        try {
          return context.getString(value).slice(0, 16000);
        } finally {
          value.dispose();
        }
      },
    };
  } finally {
    moduleResult?.dispose();
    if (!ready) close();
  }
}

const KEY_NAMES = new Set(["up", "down", "left", "right", "start"]);

export function openGame(module, source) {
  const guest = startProject(
    module,
    { "game.js": source },
    "game.js",
    () => {},
    Date.now() + 1500,
  );
  try {
    if (guest.evaluate("typeof globalThis.studioGame", 60) !== "function")
      throw new Error(
        tr(
          "Le jeu doit définir globalThis.studioGame.",
          "The game must define globalThis.studioGame.",
        ),
      );
    return {
      close: guest.close,
      frame(keys) {
        const input = [...new Set(keys)].filter((key) => KEY_NAMES.has(key));
        const scene = JSON.parse(
          guest.evaluate(
            `JSON.stringify(globalThis.studioGame(${JSON.stringify(input)}))`,
            60,
          ),
        );
        const width = scene?.width ?? 24;
        const height = scene?.height ?? 24;
        if (
          !scene ||
          ![width, height].every(
            (n) => Number.isInteger(n) && n >= 1 && n <= 24,
          ) ||
          !Array.isArray(scene.cells) ||
          scene.cells.length > 576 ||
          !scene.cells.every(
            (cell) =>
              Array.isArray(cell) &&
              cell.length === 3 &&
              cell.every(Number.isInteger) &&
              cell[0] >= 0 &&
              cell[0] < width &&
              cell[1] >= 0 &&
              cell[1] < height &&
              cell[2] >= 0 &&
              cell[2] < 6,
          )
        )
          throw new Error(
            tr(
              "Le jeu a renvoyé une grille invalide.",
              "The game returned an invalid grid.",
            ),
          );
        return {
          cells: scene.cells,
          width,
          height,
          next: scene.next === true,
          score: Number.isSafeInteger(scene.score) ? scene.score : 0,
          message:
            typeof scene.message === "string"
              ? scene.message.slice(0, 120)
              : "",
        };
      },
    };
  } catch (error) {
    guest.close();
    throw error;
  }
}
