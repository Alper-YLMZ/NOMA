import { tr } from "./i18n.js";
export function themeOptions() {
  return [
    ["violet", tr("Violet NOMA", "NOMA Violet")],
    ["system", tr("Suivre Windows", "Use Windows theme")],
    ["natural", tr("Forêt", "Forest")],
    ["dark", tr("Soir", "Evening")],
    ["latte", "Latte"],
    ["horizon", "Horizon"],
    ["twilight", tr("Crépuscule", "Twilight")],
    ["iris", "Iris"],
    ["graphite", "Graphite"],
    ["aurora", tr("Aurore", "Dawn")],
    ["kyoto", "Kyoto"],
    ["sahara", "Sahara"],
    ["tropical", tr("Minuit tropical", "Tropical Midnight")],
    ["lagoon", tr("Lagon", "Lagoon")],
    ["ember", tr("Braise", "Ember")],
    ["sakura", "Sakura"],
  ];
}
export const THEMES = themeOptions();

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

export function preferredTheme(preferences) {
  if (!preferences?.onboarded) return "violet";
  return preferences.theme || "violet";
}

export function resolveTheme(preference, systemDark) {
  if (preference === "violet" || !THEMES.some(([id]) => id === preference))
    return systemDark ? "violet-night" : "violet";
  if (preference === "system") return systemDark ? "dark" : "natural";
  return preference;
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
