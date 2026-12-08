import assert from "node:assert/strict";
import test from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { documentModel, makePdf, makeWord } from "../src/lib/documentExport.js";
import {
  documentPreviewBody,
  draftFromAnswer,
} from "../src/lib/documentDraft.js";

const source = [
  "# Rapport",
  "## Résultats",
  "Une **mesure** avec un [protocole](https://example.com/mesures).",
  "1. Mesurer.\n2. Comparer.",
  "| Puissance | Énergie |\n|---|---|\n| 2 W | 8 J |",
  "```python\nreturn 8\n```",
].join("\n\n");

test("a model may wrap an entire Markdown draft without changing its internal code blocks", () => {
  const draft = draftFromAnswer("```markdown\n" + source + "\n```");
  assert.equal(draft.title, "Rapport");
  assert.equal(draft.text, source);
});

test("the preview only removes a leading heading that duplicates the title", () => {
  assert.equal(documentPreviewBody("Rapport", source), source.slice(11));
  assert.equal(documentPreviewBody("Autre titre", source), source);
});

test("Word contains native headings, numbering, a table and a hyperlink", async () => {
  const file = await makeWord(documentModel("Rapport", source));
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const xml = strFromU8(entries["word/document.xml"]);
  const relationships = strFromU8(entries["word/_rels/document.xml.rels"]);
  assert.match(xml, /<w:pStyle w:val="Heading2"/);
  assert.match(xml, /<w:tbl>/);
  assert.match(xml, /<w:numPr>/);
  assert.match(xml, /Énergie/);
  assert.match(relationships, /Target="https:\/\/example\.com\/mesures"/);
});

test("Word equations retain editable fractions, exponents and the adjacent prose", async () => {
  const model = documentModel(
    "Mécanique",
    "Énergie : $E = \\frac{m v^2}{2}$. Puis $O(\\log n)$.\n\n`$v^2$` reste du code.",
  );
  const text = model.blocks[0].runs.map((r) => r.text).join("");
  assert.match(text, /v²/);
  assert.match(text, /log n/);
  const file = await makeWord(model);
  const xml = strFromU8(
    unzipSync(new Uint8Array(await file.arrayBuffer()))["word/document.xml"],
  );
  for (const tag of ["oMath", "f", "sSup"])
    assert.ok(xml.includes("<m:" + tag + ">"), tag);
  assert.ok(xml.includes("$v^2$"));
});
test("PDF is a real multi-page file with a searchable text layer", async () => {
  const text = `${source}\n\n${"Paragraphe de contrôle pour vérifier la pagination. Une ligne avec accents et symboles.\n\n".repeat(90)}`;
  const file = await makePdf(documentModel("Rapport", text));
  const bytes = Buffer.from(await file.arrayBuffer()).toString("latin1");
  assert.match(bytes, /^%PDF-/);
  assert.match(bytes, /\/ToUnicode/);
  assert.ok((bytes.match(/\/Type \/Page\b/g) || []).length > 1);
});
