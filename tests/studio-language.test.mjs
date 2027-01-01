import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { setLocale } from "../src/lib/i18n.js";
import {
  evidenceLocation,
  findingText,
  historyLabel,
  proposalSummary,
  reviewReason,
  studioLabel,
} from "../src/lib/studioMessages.js";
import { terminalStatus, testSnapshot } from "../src/lib/studioTest.js";

test("Studio translates known service labels and preserves project data", (t) => {
  t.after(() => setLocale("fr"));
  const summary = "1 fichier proposé · src/Édition.py. Exécution à vérifier.";
  const draft = { kind: "edit", summary, paths: ["src/Édition.py"] };
  setLocale("en");
  assert.equal(terminalStatus("Terminé"), "Completed");
  const vote = {
    verdict: "inconclusive",
    reason: "Lot 1/2 à relire. Recopie un extrait court et exact.",
    check: "",
  };
  assert.equal(
    reviewReason(vote),
    "Review batch 1/2 again. Copy a short, exact excerpt.",
  );
  assert.equal(
    reviewReason({ ...vote, check: "demo.py · ligne 1 · x" }),
    vote.reason,
  );
  assert.equal(studioLabel("Syntaxe Python valide."), "Valid Python syntax.");
  assert.equal(studioLabel("Mon programme"), "Mon programme");
  assert.equal(
    historyLabel("Restauration de la révision 17"),
    "Restore revision 17",
  );
  assert.equal(
    evidenceLocation("mon.py · diff ligne 12 · bonjour"),
    "mon.py · diff line 12 · bonjour",
  );
  assert.equal(
    findingText({ message: "Legacy parser message" }),
    "Legacy parser message",
  );
  assert.equal(
    proposalSummary(draft),
    "1 file proposed · src/Édition.py. Run the project to verify it.",
  );
  assert.equal(proposalSummary({ ...draft, kind: "plan" }), summary);
  assert.equal(
    proposalSummary({ ...draft, paths: ["src/édition.py"] }),
    summary,
  );
  setLocale("fr");
  assert.equal(terminalStatus("Terminé"), "Terminé");
  assert.equal(proposalSummary(draft), summary);
});

test("Studio sends the active language to each execution and build worker", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  t.after(() => {
    setLocale("fr");
    if (previous) Object.defineProperty(globalThis, "Worker", previous);
    else delete globalThis.Worker;
  });
  const calls = [];
  globalThis.Worker = class {
    postMessage(data) {
      calls.push(data);
      this.onmessage({ data: { done: true, success: true } });
    }
    terminate() {}
  };
  const files = { "bonjour.js": "console.log('Bonjour')" };
  const entries = Object.keys(files);
  for (const language of ["en", "fr"]) {
    setLocale(language);
    for (const build of [false, true]) {
      await testSnapshot(
        { build, entries, files },
        new AbortController().signal,
        () => {},
        "test",
      );
      assert.deepEqual(calls.shift(), { language, files, entries });
    }
  }
});

test("Studio panels switch labels in both directions without rewriting terminal output", async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    esbuild: { jsx: "automatic" },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { setLocale: select } =
      await server.ssrLoadModule("/src/lib/i18n.js");
    const { StudioTerminal } = await server.ssrLoadModule(
      "/src/components/StudioTerminal.jsx",
    );
    const { StudioGame } = await server.ssrLoadModule(
      "/src/components/StudioGame.jsx",
    );
    const { StudioHistory, StudioReview } = await server.ssrLoadModule(
      "/src/components/StudioPanels.jsx",
    );
    const { ProposalStatus } = await server.ssrLoadModule(
      "/src/components/StudioActivity.jsx",
    );
    const project = {
      files: { "fichier.py": "" },
      history: [],
      operations: [
        {
          id: "1",
          command: "cat fichier.py",
          outcome: "Terminé",
          output: "le texte français d’origine",
        },
      ],
      access: "read",
      revision: 1,
    };
    const proposal = {
      changes: [],
      summary: "",
      checks: {
        findings: [
          {
            code: "asset",
            path: "image.html",
            severity: "error",
            message: "Ressource absente",
            message_en: "Missing resource",
          },
        ],
      },
    };
    function panels(language) {
      select(language);
      return [
        StudioTerminal,
        StudioGame,
        StudioHistory,
        StudioReview,
        ProposalStatus,
      ]
        .map((Component) =>
          renderToStaticMarkup(
            createElement(Component, {
              project,
              proposal: Component === StudioReview ? null : proposal,
            }),
          ),
        )
        .join("");
    }
    const fr = panels("fr");
    assert.match(fr, /Lecture seule/);
    assert.match(fr, /Ressource absente/);
    assert.match(fr, /Terminé/);
    const en = panels("en");
    assert.match(en, /Read only/);
    assert.match(en, /Stop game/);
    assert.match(en, /Revision history/);
    assert.match(en, /Missing resource/);
    assert.match(en, /Completed/);
    assert.match(en, /cat fichier.py/);
    assert.match(en, /le texte français d’origine/);
    assert.doesNotMatch(en, /Lecture seule|Terminé|Ressource absente/);
    assert.equal(panels("fr"), fr);
  } finally {
    await server.close();
  }
});
