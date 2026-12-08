// The guest receives source strings, an in-memory module loader and a text sink.
// No host objects, system environment, browser bindings or file handles are shared.
export function executeProject(
  module,
  files,
  entry,
  write,
  deadline = Date.now() + 10000,
) {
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
      throw new Error("Module absent du projet : " + name);
    return files[name];
  });
  function evaluate(source, name, type) {
    const result = context.evalCode(source, name, { type });
    if (result.error) {
      const message = context.getProp(result.error, "message");
      try {
        throw new Error(
          context.getString(message).slice(0, 1000) || "Échec JavaScript",
        );
      } finally {
        message.dispose();
        result.error.dispose();
      }
    }
    return result.value;
  }
  let moduleResult;
  try {
    evaluate(
      `globalThis.console = Object.freeze({log: (...v) => __print(v.map(String).join(" ").slice(0,1500)), error: (...v) => __print(v.map(String).join(" ").slice(0,1500))});
      globalThis.assert = (condition, message = "Assertion échouée") => { if (!condition) throw new Error(String(message)); };`,
      "studio",
      "global",
    ).dispose();
    moduleResult = evaluate(files[entry], entry, "module");
    while (runtime.hasPendingJob()) {
      if (Date.now() >= deadline) throw new Error("Temps de calcul atteint.");
      const jobs = runtime.executePendingJobs(16);
      if (jobs.error) {
        jobs.error.dispose();
        throw new Error("Erreur dans une tâche asynchrone.");
      }
    }
    const state = context.getPromiseState(moduleResult);
    if (state.type === "pending")
      throw new Error("Le module attend une opération indisponible.");
    if (state.type === "rejected") {
      const error = context.dump(state.error);
      state.error.dispose();
      throw new Error(String(error?.message ?? error).slice(0, 1000));
    }
    if (!state.notAPromise) state.value.dispose();
  } finally {
    moduleResult?.dispose();
    context.dispose();
    runtime.dispose();
  }
}
