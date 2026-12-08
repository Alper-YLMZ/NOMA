export function draftFromAnswer(content) {
  const raw = content.trim();
  const outer = raw.match(
    /^`{3,}(?:markdown|md)[ \t]*\r?\n([\s\S]*?)\r?\n`{3,}[ \t]*$/i,
  );
  const text = (outer?.[1] || raw).slice(0, 100000);
  const heading = text
    .match(/^#\s+([^\n]+)/m)?.[1]
    ?.replace(/[*_]+/g, "")
    .trim();
  return { title: (heading || "Document NOMA").slice(0, 100), text };
}

export function documentPreviewBody(title, text) {
  const heading = text.match(/^\s*#{1,6}[ \t]+([^\r\n]+)(?:\r?\n|$)/);
  if (heading?.[1].replace(/[*_]+/g, "").trim() === title.trim()) {
    return text.slice(heading[0].length).trimStart();
  }
  return text;
}
