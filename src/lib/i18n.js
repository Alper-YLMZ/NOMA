// The native host supplies its display language before the first React render.
// A standalone preview uses the browser locale. Workers receive an explicit
// language in the request, so importing this module never touches storage.
export function resolveLanguage(choice, system) {
  if (choice === "fr" || choice === "en") return choice;
  return /^fr(?:[-_]|$)/i.test(system || "") ? "fr" : "en";
}

const root = typeof document === "undefined" ? null : document.documentElement;
const listeners = new Set();
let current = root
  ? resolveLanguage(
      root.dataset.uiLanguage,
      root.dataset.systemLanguage || navigator.language,
    )
  : "fr";

export function tr(fr, en) {
  return current === "en" ? en : fr;
}

export function locale() {
  return tr("fr-FR", "en-US");
}

export function subscribeLanguage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setLocale(language) {
  if (language !== "fr" && language !== "en") return;
  const changed = language !== current;
  current = language;
  if (root) {
    if (root.lang !== current) root.lang = current;
    const title = tr(
      "NOMA — Votre IA. Votre ordinateur.",
      "NOMA — Your AI. Your computer.",
    );
    if (document.title !== title) document.title = title;
  }
  if (changed) for (const listener of listeners) listener();
}
setLocale(current);
