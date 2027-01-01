import { tr } from "./i18n.js";
// The browser discards everything except structural metadata for explicitly imported files.
export function graphOutline(graph, files) {
  if (
    !Array.isArray(graph?.nodes) ||
    !Array.isArray(graph.links) ||
    graph.nodes.length > 50000 ||
    graph.links.length > 200000
  ) {
    throw new Error(
      tr(
        "Choisissez un graph.json Graphify de moins de 50 000 nœuds et 200 000 liens.",
        "Choose a Graphify graph.json file with up to 50,000 nodes and 200,000 links.",
      ),
    );
  }
  const allowed = new Set(files);
  const symbols = new Map(),
    owners = new Map(),
    relations = new Map();
  for (const node of graph.nodes) {
    const path =
      typeof node?.source_file === "string" &&
      node.source_file.replaceAll("\\", "/").replace(/^\.\//, "");
    if (!allowed.has(path) || typeof node.id !== "string") continue;
    owners.set(node.id, path);
    if (!symbols.has(path)) symbols.set(path, new Set());
    if (
      typeof node.label === "string" &&
      /^[\p{L}_$][\p{L}\p{N}_.$]{0,62}(?:\(\))?$/u.test(node.label)
    )
      symbols.get(path).add(node.label);
  }
  if (!symbols.size)
    throw new Error(
      tr(
        "Le graphe ne correspond à aucun fichier de cette copie de travail.",
        "The graph does not match any files in this working copy.",
      ),
    );
  for (const edge of graph.links) {
    const a = owners.get(edge?.source),
      b = owners.get(edge?.target);
    if (!a || !b || a === b) continue;
    const type =
      edge.confidence === "EXTRACTED"
        ? tr("extraite", "extracted")
        : tr("inférée", "inferred");
    if (!relations.has(a)) relations.set(a, new Set());
    relations.get(a).add(b + " (" + type + ")");
  }
  const lines = [
    tr("# Carte du projet", "# Project map"),
    "",
    tr(
      "Relations Graphify limitées aux fichiers importés. Une relation inférée demande une vérification dans le code.",
      "Graphify relationships are limited to imported files. Check inferred relationships against the code.",
    ),
    "",
  ];
  for (const file of [...symbols.keys()].sort()) {
    lines.push("## " + file);
    const names = [...symbols.get(file)].sort().slice(0, 12);
    if (names.length)
      lines.push(tr("Symboles : ", "Symbols: ") + names.join(", "));
    const neighbors = [...(relations.get(file) || [])].sort().slice(0, 8);
    if (neighbors.length)
      lines.push(
        tr("Fichiers liés : ", "Related files: ") + neighbors.join(", "),
      );
    lines.push("");
  }
  const result = lines.join("\n");
  if (new TextEncoder().encode(result).length > 48000)
    throw new Error(
      tr(
        "La carte dépasse 48 ko. Importez le graphe dans une copie de travail plus ciblée.",
        "The map exceeds 48 KB. Import the graph into a smaller working copy.",
      ),
    );
  return result;
}
