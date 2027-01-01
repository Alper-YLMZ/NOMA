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
  // Only standalone, affirmative requests may open the folder preview.
  const english = request
    .replace(/^(?:hey|hello|hi|noma)[ ,]+/, "")
    .replace(/^(?:please |(?:could|can|would) you (?:please )?)/, "");
  if (
    /^(?:organi[sz]e|sort|group|categorize|categorise) (?:all )?my (?:(?:recent )?(?:chats|conversations)|chat history)(?: (?:into folders|by (?:topic|subject|category|folder)s?)){0,2}(?:,? please)?[ .!?]*$/.test(
      english,
    )
  )
    return true;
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
