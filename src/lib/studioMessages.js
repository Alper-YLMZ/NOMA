import { tr } from "./i18n.js";

// Only convert labels the service generates. File contents, code, paths, command
// output, model answers and user-provided extension metadata remain untouched.
const labels = new Map([
  ["Syntaxe Python valide.", "Valid Python syntax."],
  ["Syntaxe JSON valide.", "Valid JSON syntax."],
  [
    "Aucun contrôle de syntaxe automatique pour ce format.",
    "No automatic syntax check for this format.",
  ],
  ["événements intégrés", "inline event handlers"],
  ["styles intégrés", "inline styles"],
  ["scripts intégrés", "inline scripts"],
  ["Syntaxe incorrecte", "Syntax error"],
  ["Opération JavaScript invalide", "Invalid JavaScript operation"],
  ["Valeur hors limites", "Value out of range"],
  ["Nom JavaScript inconnu", "Unknown JavaScript identifier"],
  ["Ressource inaccessible", "Resource unavailable"],
  ["Accès bloqué par l’isolation", "Access blocked by the sandbox"],
  ["Erreur de script", "Script error"],
  ["Opération asynchrone en échec", "Asynchronous operation failed"],
  [
    "Lot vide, impossible à relire.",
    "This batch is empty and can’t be reviewed.",
  ],
  [
    "Sélectionne le repère d'une ligne visible.",
    "Select a reference to a visible line.",
  ],
  [
    "Indique un verdict parmi les trois choix.",
    "Select one of the three verdicts.",
  ],
  ["Résume en une phrase complète.", "Summarize in one complete sentence."],
  ["Recopie un extrait court et exact.", "Copy a short, exact excerpt."],
  ["Choisis un repère de la liste.", "Select a reference from the list."],
  [
    "Cite plusieurs caractères significatifs de la ligne examinée.",
    "Quote several meaningful characters from the line under review.",
  ],
  [
    "Aucune ligne supprimée dans ce lot. Vérifie uniquement les ajouts visibles.",
    "No lines were deleted in this batch. Review only the visible additions.",
  ],
  [
    "Lien ou import absent du lot. Fonde le constat sur le code visible.",
    "This batch contains no such link or import. Base the finding on the visible code.",
  ],
  [
    "La réponse est trop longue. Copie une expression, puis explique le verdict en 12 mots.",
    "The response is too long. Copy an expression and explain the verdict in 12 words.",
  ],
  [
    "Le verdict contredit l'effet signalé. Compare le montage et le chemin.",
    "The verdict conflicts with the reported effect. Compare the mount with the path.",
  ],
]);

export function studioLabel(value) {
  return tr(value, labels.get(value) ?? value);
}

// Older drafts and parser errors can have only the original diagnostic.
export function findingText(finding) {
  return tr(finding.message, finding.message_en ?? finding.message);
}

// Only the service can produce inconclusive votes without evidence. Votes
// containing a citation always display the model's original explanation.
export function reviewReason(vote) {
  const reason = vote?.reason;
  if (!reason || vote.verdict !== "inconclusive" || vote.check !== "")
    return reason;
  const batch = /^Lot (\d+\/\d+) à relire\. (.*)$/s.exec(reason);
  if (batch)
    return tr(
      reason,
      "Review batch " + batch[1] + " again. " + studioLabel(batch[2]),
    );
  const context = /^Contexte insuffisant pour (.+)\.$/.exec(reason);
  if (context)
    return tr(reason, "Insufficient context for " + context[1] + ".");
  return studioLabel(reason);
}

export function evidenceLocation(check) {
  return tr(
    check,
    check.replace(/ · (diff )?ligne (\d+) · /, " · $1line $2 · "),
  );
}

export function historyLabel(label) {
  if (label === "Annulation") return tr(label, "Undo");
  if (label === "Édition manuelle") return tr(label, "Manual edit");
  if (label === "Import de fichiers") return tr(label, "File import");
  return tr(
    label,
    label
      .replace(/^Restauration de la révision (\d+)$/, "Restore revision $1")
      .replace(/^Suppression de /, "Delete "),
  );
}

// The same summary is stored on the proposal and on each turn. Match the
// template and the exact paths to leave free-form and legacy answers alone.
export function proposalSummary({ kind, summary, paths, changes }) {
  if (kind !== "edit" || !summary) return summary;
  const files = paths || changes?.map(({ path }) => path);
  if (!files?.length) return summary;
  const count = files.length;
  const fr = count === 1 ? "fichier proposé" : "fichiers proposés";
  const en = count === 1 ? "file proposed" : "files proposed";
  const list = files.join(", ");
  const prefix = count + " " + fr + " · " + list + ". Exécution à vérifier.";
  if (!summary.startsWith(prefix)) return summary;
  const suffix = summary
    .slice(prefix.length)
    .replace(
      /^ Après application, lancez « serve (app\.py|index\.html) » dans le terminal\. Puis « open » pour ouvrir et « stop » pour arrêter\./,
      " After applying the changes, run “serve $1” in the terminal. Use “open” to launch the preview and “stop” to stop the server.",
    )
    .replace(
      " Composants locaux assemblés par le modèle : ",
      " Local components assembled by the model: ",
    );
  return tr(
    summary,
    count +
      " " +
      en +
      " · " +
      list +
      ". Run the project to verify it." +
      suffix,
  );
}
