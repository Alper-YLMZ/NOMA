import { tr } from "./i18n.js";
export const documentFonts = {
  default: {
    label: "NOMA",
    word: "Century Gothic",
    pdf: "Roboto",
    css: '"Century Gothic", Arial, sans-serif',
  },
  sans: {
    label: "Arial",
    word: "Arial",
    pdf: "Helvetica",
    css: "Arial, sans-serif",
  },
  serif: {
    label: "Times New Roman",
    word: "Times New Roman",
    pdf: "Times",
    css: '"Times New Roman", serif',
  },
  mono: {
    label: "Courier New",
    word: "Courier New",
    pdf: "Courier",
    css: '"Courier New", monospace',
  },
};

export function documentStyle(style) {
  const font = Object.hasOwn(documentFonts, style?.font)
    ? style.font
    : "default";
  const size =
    Number.isInteger(style?.size) && style.size >= 9 && style.size <= 24
      ? style.size
      : 11;
  const align = ["left", "center", "right", "justify"].includes(style?.align)
    ? style.align
    : "left";
  return { font, size, align };
}

export function replaceDocumentPassage(source, start, end, replacement) {
  const result = source.slice(0, start) + replacement + source.slice(end);
  if (result.length > 100000)
    throw new Error(
      tr(
        "Le document dépasserait la limite de 100 000 caractères.",
        "The document would exceed 100,000 characters.",
      ),
    );
  return result;
}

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
  return {
    title: (heading || tr("Document NOMA", "NOMA document")).slice(0, 100),
    text,
  };
}

export function documentPreviewBody(title, text) {
  const heading = text.match(/^\s*#{1,6}[ \t]+([^\r\n]+)(?:\r?\n|$)/);
  if (heading?.[1].replace(/[*_]+/g, "").trim() === title.trim()) {
    return text.slice(heading[0].length).trimStart();
  }
  return text;
}

export function cleanDocumentSuggestion(title, original, answer) {
  const text = draftFromAnswer(answer).text;
  if (
    !title.trim() ||
    !original ||
    documentPreviewBody(title, original) !== original
  )
    return text;
  return documentPreviewBody(title, text);
}
