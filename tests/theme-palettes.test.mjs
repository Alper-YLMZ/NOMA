import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { THEMES } from "../src/lib/theme.js";

const css = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");
const palettes = new Map(
  [...css.matchAll(/:root\[data-theme="([^"]+)"\]\s*\{([^}]+)\}/g)].map(
    ([, name, block]) => [
      name,
      Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[\da-fA-F]{6})/g)].map(([, key, value]) => [key, value])),
    ],
  ),
);

function luminance(hex) {
  const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const [r, g, b] = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

test("each added theme defines readable surfaces and selections", () => {
  for (const [name] of THEMES) {
    if (["system", "natural", "dark"].includes(name)) continue;
    const palette = palettes.get(name);
    assert.ok(palette, `${name}: missing palette`);
    for (const key of ["--paper", "--surface", "--sidebar-bg", "--foreground", "--muted", "--green", "--line", "--selection-bg", "--selection-fg", "--focus"])
      assert.ok(palette[key], `${name}: missing ${key}`);
    for (const surface of ["--paper", "--surface", "--sidebar-bg"]) {
      assert.ok(contrast(palette["--foreground"], palette[surface]) >= 4.5, `${name}: foreground on ${surface}`);
      assert.ok(contrast(palette["--muted"], palette[surface]) >= 4.5, `${name}: muted on ${surface}`);
    }
    assert.ok(contrast(palette["--selection-fg"], palette["--selection-bg"]) >= 4.5, `${name}: selection contrast`);
  }
});
