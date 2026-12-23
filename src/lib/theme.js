export const THEMES = [
  ["violet", "Violet NOMA"],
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
  "violet-night",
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
  if (preference === "violet") return systemDark ? "violet-night" : "iris";
  if (preference === "system") return systemDark ? "dark" : "natural";
  return THEMES.some(([name]) => name === preference) ? preference : "natural";
}

export function watchTheme(preference, media, apply) {
  const update = () => apply(resolveTheme(preference, media.matches));
  update();
  if (["system", "violet"].includes(preference))
    media.addEventListener("change", update);
  return () => {
    if (["system", "violet"].includes(preference))
      media.removeEventListener("change", update);
  };
}
