import katex from "katex";

function render(source, displayMode) {
  if (source.length > 32768) return escape(source);
  return katex.renderToString(source, {
    displayMode,
    throwOnError: false,
    trust: false,
    strict: "ignore",
    maxExpand: 1000,
    maxSize: 20,
    output: "htmlAndMathml",
  });
}

function escape(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const mathExtensions = [
  {
    name: "blockMath",
    level: "block",
    start: (source) => source.search(/(?:^|\n)[ \t]*(?:\$\$|\\\[)/),
    tokenizer(source) {
      const match =
        /^(?:[ \t]*\$\$([\s\S]+?)\$\$|[ \t]*\\\[([\s\S]+?)\\\])(?:[ \t]*\n|$)/.exec(
          source,
        );
      if (match)
        return {
          type: "blockMath",
          raw: match[0],
          formula: (match[1] ?? match[2]).trim(),
        };
    },
    renderer: (token) =>
      '<div class="math-display">' + render(token.formula, true) + "</div>\n",
  },
  {
    name: "inlineMath",
    level: "inline",
    start: (source) => source.search(/\$|\\[([]/),
    tokenizer(source) {
      const patterns = [
        [/^\$\$([\s\S]+?)\$\$/, true],
        [/^\\\[([\s\S]+?)\\\]/, true],
        [/^\\\(([\s\S]+?)\\\)/, false],
        [/^\$(?!\s|\$)((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/, false],
      ];
      for (const [pattern, display] of patterns) {
        const match = pattern.exec(source);
        if (match)
          return {
            type: "inlineMath",
            raw: match[0],
            formula: match[1],
            display,
          };
      }
    },
    renderer: (token) => render(token.formula, token.display),
  },
];
