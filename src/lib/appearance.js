export function appearance(p = {}) {
  return {
    density_percent: p.density_percent ?? (p.density === "compact" ? 15 : 60),
    response_px: p.response_px ?? { small: 14, large: 19 }[p.text_size] ?? 16,
    motion: p.motion || "system",
  };
}

export function paintAppearance(values) {
  const root = document.documentElement;
  const d = values.density_percent / 100;
  root.style.setProperty("--response-size", values.response_px + "px");
  root.style.setProperty("--control-height", 28 + 18 * d + "px");
  root.style.setProperty("--row-pad", 2 + 7 * d + "px");
  root.style.setProperty("--turn-gap", 8 + 24 * d + "px");
  root.dataset.motion = values.motion;
}
