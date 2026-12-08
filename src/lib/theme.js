export const THEMES = [
  ["system", "Suivre Windows"],
  ["natural", "Forêt"],
  ["dark", "Soir"],
  ["latte", "Latte"],
  ["horizon", "Horizon"],
  ["twilight", "Crépuscule"],
  ["iris", "Iris"],
  ["graphite", "Graphite"],
  ["aurora", "Aurore"],
  ["kyoto", "Kyoto"],
  ["sahara", "Sahara"],
  ["tropical", "Minuit tropical"],
  ["lagoon", "Lagon"],
  ["ember", "Braise"],
  ["sakura", "Sakura"],
];

const DARK_THEMES = new Set([
  "dark",
  "twilight",
  "graphite",
  "aurora",
  "tropical",
  "ember",
]);

export function isDarkTheme(theme) {
  return DARK_THEMES.has(theme);
}

export function resolveTheme(preference, systemDark) {
  if (preference === "system") return systemDark ? "dark" : "natural";
  return THEMES.some(([name]) => name === preference) ? preference : "natural";
}

export function watchTheme(preference, media, apply) {
  const update = () => apply(resolveTheme(preference, media.matches));
  update();
  if (preference === "system") media.addEventListener("change", update);
  return () => {
    if (preference === "system") media.removeEventListener("change", update);
  };
}
