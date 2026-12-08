import { api } from "./api.js";

export async function testSnapshot(snapshot, signal, log, projectId) {
  if (snapshot.native_guest) {
    const body = { id: projectId, operation: snapshot.id };
    let consumed = 0;
    try {
      while (!signal.aborted) {
        const state = await api("studio", { action: "terminal-poll", ...body });
        for (const line of state.lines.slice(
          Math.max(0, consumed - state.first),
        ))
          log(line);
        consumed = state.first + state.lines.length;
        if (state.outcome === "Terminé") return;
        if (state.outcome) throw new Error(state.outcome);
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      throw new Error("Arrêté");
    } finally {
      if (signal.aborted)
        await api("studio", { action: "terminal-stop", ...body });
    }
  }
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Arrêté"));
      return;
    }
    const worker = snapshot.build
      ? new Worker(new URL("./studioBuildWorker.js", import.meta.url), {
          type: "module",
        })
      : new Worker(new URL("./studioWorker.js", import.meta.url), {
          type: "module",
        });
    const stop = () => finish(new Error("Arrêté"));
    const channel = new BroadcastChannel("noma-studio-permissions");
    channel.onmessage = ({ data }) => {
      if (data === projectId) stop();
    };
    const timer = setTimeout(
      () => finish(new Error("Délai de test atteint.")),
      30000,
    );
    function finish(error, artifact) {
      clearTimeout(timer);
      channel.close();
      signal.removeEventListener("abort", stop);
      worker.terminate();
      if (error) reject(error);
      else resolve(artifact);
    }
    signal.addEventListener("abort", stop, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.line !== undefined) log(data.line);
      if (data.done)
        finish(
          data.success ? null : new Error(data.line || "Échec des tests"),
          data.artifact,
        );
    };
    worker.onerror = (event) => finish(new Error(event.message));
    worker.postMessage({ files: snapshot.files, entries: snapshot.entries });
  });
}
