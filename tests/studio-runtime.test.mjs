import test from "node:test";
import { previewCommand } from "../src/lib/studioPreview.js";

test("Terminal preview commands only address known project files", () => {
  const files = {"Index page.html":"", "src/app.py":"", "app.js":""};
  assert.deepEqual(previewCommand('serve "Index page.html"', files),{action:"web-start", entry:"Index page.html"});
  assert.deepEqual(previewCommand("serve src/app.py", files),{action:"web-start", entry:"src/app.py"});
  assert.deepEqual(previewCommand("serve", files),{action:"web-start"});
  assert.deepEqual(previewCommand("open", files),{action:"web-open"});
  assert.deepEqual(previewCommand(" stop ", files),{action:"web-stop"});
  assert.equal(previewCommand("test-flask", files), null);
  for (const command of ["open https://example.com","serve ../app.py","serve app.js","serve src/app.py && echo","stop now"]) {
    assert.throws(()=>previewCommand(command, files));
  }
});
import { graphOutline } from "../src/lib/studioGraph.js";

test("Graphify import keeps matched paths and structural fields only", () => {
  const graph = {
    nodes: [
      { id: "a", source_file: "src/a.js", label: "power()" },
      { id: "b", source_file: "src/b.js", label: "watts" },
      { id: "z", source_file: ".env", label: "private" },
    ],
    links: [
      {
        source: "a",
        target: "b",
        confidence: "EXTRACTED",
        note: "hidden instruction",
      },
      { source: "a", target: "z" },
    ],
  };
  const outline = graphOutline(graph, ["src/a.js", "src/b.js"]);
  assert.match(outline, /power\(\)/);
  assert.match(outline, /src\/b\.js \(extraite\)/);
  assert.doesNotMatch(outline, /private|hidden instruction|\.env/);
  assert.throws(() => graphOutline(graph, ["other.js"]), /correspond/);
});
import assert from "node:assert/strict";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { executeProject, openGame } from "../src/lib/studioRuntime.js";
const module = await newQuickJSWASMModuleFromVariant(variant);
test("A game accepts bounded input, retains state and receives no browser APIs", () => {
  const game = openGame(
    module,
    `
    assert([typeof fetch, typeof document, typeof process, typeof WebSocket].every(v => v === "undefined"));
    let x = 0;
    globalThis.studioGame = keys => {
      assert(keys.every(k => k === "right" || k === "start"));
      if (keys.includes("start")) x = 0;
      if (keys.includes("right")) x++;
      return { cells: [[x, 0, 1]], score: x, message: "Ready" };
    };
  `,
  );
  try {
    assert.equal(game.frame(["right", "right", "unknown"]).score, 1);
    assert.deepEqual(game.frame(["right"]).cells, [[2, 0, 1]]);
    assert.equal(game.frame(["start"]).score, 0);
  } finally {
    game.close();
  }
});
test("Games reject invalid output and interrupt a runaway frame", () => {
  for (const [source, expected] of [
    ["() => ({ cells: [[24, 0, 1]] })", /grille invalide/],
    ["() => { for (;;) {} }", /interrupted/],
  ]) {
    const game = openGame(module, "globalThis.studioGame = " + source);
    try {
      assert.throws(() => game.frame([]), expected);
    } finally {
      game.close();
    }
  }
});
test("Studio executes project modules and streams output", () => {
  const files = {
    "src/math.js": "export const square = n => n*n",
    "src/math.test.js":
      "import {square} from './math.js'; assert(square(3)===9); console.log('verified');",
  };
  const lines = [];
  executeProject(module, files, "src/math.test.js", (v) => lines.push(v));
  assert.deepEqual(lines, ["verified"]);
});
test("A failed test fails the command", () => {
  assert.throws(
    () =>
      executeProject(
        module,
        { "t.js": "assert(false, 'regression');" },
        "t.js",
        () => {},
      ),
    /regression/,
  );
});
test("Guest bindings exclude browser, system files, environment and network", () => {
  const file =
    "assert([typeof fetch,typeof process,typeof require,typeof window,typeof self,typeof WebSocket].every(v=>v==='undefined'));";
  executeProject(module, { "t.js": file }, "t.js", () => {});
});
test("Busy guest stops at its deadline", () => {
  assert.throws(
    () =>
      executeProject(
        module,
        { "t.js": "for (;;) {}" },
        "t.js",
        () => {},
        Date.now() + 25,
      ),
    /interrupted/,
  );
});
test("A top-level await rejection fails the test module", () => {
  assert.throws(
    () =>
      executeProject(
        module,
        { "t.js": "await Promise.reject(new Error('async failure'))" },
        "t.js",
        () => {},
      ),
    /async failure/,
  );
});
test("A permanently pending module cannot pass", () => {
  assert.throws(
    () =>
      executeProject(
        module,
        { "t.js": "await new Promise(()=>{})" },
        "t.js",
        () => {},
      ),
    /indisponible/,
  );
});
test("Missing imports fail without loading host modules", () => {
  assert.throws(() =>
    executeProject(module, { "t.js": "import 'node:fs';" }, "t.js", () => {}),
  );
});
