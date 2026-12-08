// The browser discards everything except structural metadata for explicitly imported files.
export function graphOutline(graph, files) {
  if (
    !Array.isArray(graph?.nodes) ||
    !Array.isArray(graph.links) ||
    graph.nodes.length > 50000 ||
    graph.links.length > 200000
  ) {
    throw new Error(
      "Choisissez un graph.json Graphify de moins de 50 000 nœuds et 200 000 liens.",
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
      "Le graphe ne correspond à aucun fichier de cette copie de travail.",
    );
  for (const edge of graph.links) {
    const a = owners.get(edge?.source),
      b = owners.get(edge?.target);
    if (!a || !b || a === b) continue;
    const type = edge.confidence === "EXTRACTED" ? "extraite" : "inférée";
    if (!relations.has(a)) relations.set(a, new Set());
    relations.get(a).add(b + " (" + type + ")");
  }
  const lines = [
    "# Carte du projet",
    "",
    "Relations Graphify limitées aux fichiers importés. Une relation inférée demande une vérification dans le code.",
    "",
  ];
  for (const file of [...symbols.keys()].sort()) {
    lines.push("## " + file);
    const names = [...symbols.get(file)].sort().slice(0, 12);
    if (names.length) lines.push("Symboles : " + names.join(", "));
    const neighbors = [...(relations.get(file) || [])].sort().slice(0, 8);
    if (neighbors.length) lines.push("Fichiers liés : " + neighbors.join(", "));
    lines.push("");
  }
  const result = lines.join("\n");
  if (new TextEncoder().encode(result).length > 48000)
    throw new Error(
      "La carte dépasse 48 ko. Importez le graphe dans une copie de travail plus ciblée.",
    );
  return result;
}
