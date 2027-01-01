import { tr } from "./i18n.js";
// Static parsing only. Never insert an HTML proposal into this document or evaluate its scripts.
export function scriptUnits(changes = []) {
  const units = [];
  for (const { path, content } of changes) {
    if (!content) continue;
    if (/\.(?:[cm]?js|tsx?|jsx)$/i.test(path)) {
      const ext = path.split(".").at(-1).toLowerCase();
      units.push({
        path,
        content,
        loader: /^[mc]js$/.test(ext) ? "js" : ext,
        offset: 0,
      });
    }
    if (!/\.(?:html?|py)$/i.test(path)) continue;
    const script = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
    for (const match of content.matchAll(script)) {
      const attrs = match[1];
      if (!match[2].trim() || /\bsrc\s*=/i.test(attrs)) continue;
      const type = attrs.match(/\btype\s*=\s*['"]?([^\s'"]+)/i)?.[1];
      if (
        (type &&
          !/^(?:module|(?:text|application)\/javascript)$/i.test(type)) ||
        /\{\{|\{%/.test(match[2])
      )
        continue;
      units.push({
        path,
        content: match[2],
        loader: "js",
        offset:
          content.slice(0, match.index + match[0].indexOf(">") + 1).split("\n")
            .length - 1,
      });
      if (units.length >= 100) return units;
    }
  }
  return units;
}

export function checkSyntax(units, signal) {
  if (!units.length) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const parser = new Worker(
      new URL("./studioBuildWorker.js", import.meta.url),
      { type: "module" },
    );
    const abort = () => finish(null, signal.reason);
    const timer = setTimeout(
      () =>
        finish(
          null,
          new Error(
            tr(
              "Délai d’analyse JavaScript dépassé.",
              "JavaScript analysis timed out.",
            ),
          ),
        ),
      20000,
    );
    function finish(issues, error) {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      parser.terminate();
      if (error) reject(error);
      else resolve(issues);
    }
    signal.addEventListener("abort", abort, { once: true });
    parser.onerror = (event) =>
      finish(
        null,
        new Error(
          event.message ||
            tr("Analyse locale indisponible.", "Local analysis unavailable."),
        ),
      );
    parser.onmessage = ({ data }) => {
      if (data.done)
        finish(data.issues, data.success ? null : new Error(data.line));
    };
    parser.postMessage({ units, language: tr("fr", "en") });
  });
}
