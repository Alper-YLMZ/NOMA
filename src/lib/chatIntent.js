// A library action must be a standalone, affirmative request about the user's chats.
export function organizationRequest(text) {
  const request = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (request.length > 220) return false;
  const command = request
    .replace(/^(?:bonjour|salut|noma)[ ,]+/, "")
    .replace(/^(?:s il te plait|merci de|stp)[ ,]+/, "")
    .replace(
      /^(?:est ce que )?(?:peux tu|pourrais tu|tu peux|tu pourrais|pouvez vous|vous pouvez|j aimerais que tu) /,
      "",
    );
  return /^(?:range[rzs]?|organise[rzs]?|classe[rzs]?|trie[rzs]?|regroupe[rzs]?) (?:moi )?(?:toutes? )?(?:(?:mes|nos|les) (?:dernieres )?(?:discussions|conversations)(?: recentes)?|(?:mon |l )historique(?: (?:de|des) (?:discussions|conversations))?)(?: (?:dans des dossiers|en dossiers|par (?:theme|sujet|categorie|dossier)s?)){0,2}(?:,? (?:s il te plait|stp|merci))?[ .!?]*$/.test(
    command,
  );
}
