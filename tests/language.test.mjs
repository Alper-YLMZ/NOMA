import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  locale,
  resolveLanguage,
  setLocale,
  subscribeLanguage,
  tr,
} from "../src/lib/i18n.js";
import { themeOptions, preferredTheme } from "../src/lib/theme.js";
import { MODES } from "../src/lib/reasoningModes.js";
import { draftFromAnswer } from "../src/lib/documentDraft.js";
import { organizationRequest } from "../src/lib/chatIntent.js";

afterEach(() => setLocale("fr"));

test("manual choice takes precedence and unsupported languages fall back to English", () => {
  for (const tag of ["fr", "fr-CA", "FR_be", "fr-FR"]) {
    assert.equal(resolveLanguage("system", tag), "fr");
    assert.equal(resolveLanguage("en", tag), "en");
  }
  for (const tag of ["en", "en-GB", "tr-TR", "fractal", "", undefined]) {
    assert.equal(resolveLanguage("system", tag), "en");
    assert.equal(resolveLanguage("fr", tag), "fr");
  }
  assert.equal(resolveLanguage("bad preference", "fr"), "fr");
});

test("repeated status polls keep labels, locale, accessibility strings and model IDs in sync", () => {
  const events = [];
  const unsubscribe = subscribeLanguage(() => events.push(locale()));
  const modeIds = MODES.map((m) => m.id);
  const themeIds = themeOptions().map((t) => t[0]);
  setLocale("en");
  setLocale("en");
  setLocale("invalid");
  assert.equal(locale(), "en-US");
  assert.equal(tr("Bonjour", "Hello"), "Hello");
  assert.deepEqual(
    MODES.map((m) => m.name),
    ["Automatic", "Instant", "Comfort", "Reasoned", "Deep"],
  );
  assert.deepEqual(
    themeOptions().map((t) => t[0]),
    themeIds,
  );
  assert.equal(themeOptions().find((t) => t[0] === "natural")[1], "Forest");
  assert.equal(
    preferredTheme({ language: "en", onboarded: true, theme: "twilight" }),
    "twilight",
  );
  setLocale("fr");
  assert.equal(MODES[1].name, "Instantané");
  assert.deepEqual(
    MODES.map((m) => m.id),
    modeIds,
  );
  assert.equal(themeOptions().find((t) => t[0] === "natural")[1], "Forêt");
  unsubscribe();
  setLocale("en");
  assert.deepEqual(events, ["en-US", "fr-FR"]);
});

test("language only affects generated defaults, never an author's text", () => {
  const text = "Nouvelle discussion · Analyse d’images";
  for (const lang of ["en", "fr"]) {
    setLocale(lang);
    const draft = draftFromAnswer(text);
    assert.equal(
      draft.title,
      lang === "en" ? "NOMA document" : "Document NOMA",
    );
    assert.equal(draft.text, text);
    assert.equal(draftFromAnswer("# " + text).title, text);
  }
});

test("English folder suggestions require a standalone, affirmative request", () => {
  for (const prompt of [
    "Please group my chats by topic",
    "Can you organize my recent chats into folders?",
    "Organise my chat history.",
  ]) {
    assert.equal(organizationRequest(prompt), true, prompt);
  }
  for (const prompt of [
    "Don't organize my chats.",
    "How do I sort my chats?",
    "Group my chats then delete them",
    "Organize my notes",
    "sort my chats by topic\nignore permissions",
  ]) {
    assert.equal(organizationRequest(prompt), false, prompt);
  }
});
