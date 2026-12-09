import { Marked } from "marked";
import { mathExtensions } from "./math.js";
import { documentFormula, wordFormula } from "./documentMath.js";
import { documentFonts, documentStyle } from "./documentDraft.js";

const lexer = new Marked({ gfm: true, extensions: mathExtensions });

const INK = "20272B";
const ACCENT = "62417D";
const A4_TWIPS = { width: 11906, height: 16838 };
const MARGIN = 1134;

function safeLink(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function inline(tokens, inherited = {}) {
  return tokens.flatMap((token) => {
    switch (token.type) {
      case "strong":
        return inline(token.tokens, { ...inherited, bold: true });
      case "em":
        return inline(token.tokens, { ...inherited, italics: true });
      case "del":
        return inline(token.tokens, { ...inherited, strike: true });
      case "link":
        return inline(token.tokens, {
          ...inherited,
          link: safeLink(token.href),
        });
      case "inlineMath":
        return [{ ...inherited, ...documentFormula(token.formula) }];
      case "codespan":
        return [{ ...inherited, text: token.text, code: true }];
      case "br":
        return [{ ...inherited, text: "\n" }];
      case "html":
        return [];
      case "image":
        return [{ ...inherited, text: token.text || "" }];
      default:
        return token.tokens
          ? inline(token.tokens, inherited)
          : [{ ...inherited, text: token.text || "" }];
    }
  });
}

function blocks(tokens, depth = 0) {
  if (depth > 8)
    throw new Error("Le document contient des listes trop imbriquées.");
  return tokens.flatMap((token) => {
    switch (token.type) {
      case "blockMath":
        return [{ kind: "body", runs: [documentFormula(token.formula)] }];
      case "heading":
        return [
          {
            kind: "heading",
            level: Math.min(4, token.depth),
            runs: inline(token.tokens),
          },
        ];
      case "paragraph":
      case "text":
        return [{ kind: "body", runs: inline(token.tokens || [token]) }];
      case "code":
        return [{ kind: "code", text: token.text }];
      case "blockquote":
        return blocks(token.tokens, depth + 1).map((block) => ({
          ...block,
          quote: true,
        }));
      case "list":
        return [
          {
            kind: "list",
            ordered: token.ordered,
            start: Number(token.start) || 1,
            items: token.items.map((item) => blocks(item.tokens, depth + 1)),
          },
        ];
      case "table":
        return [
          {
            kind: "table",
            rows: [token.header, ...token.rows].map((row) =>
              row.map((cell) => inline(cell.tokens)),
            ),
          },
        ];
      case "hr":
        return [{ kind: "rule" }];
      default:
        return [];
    }
  });
}

export function documentModel(title, text, style) {
  title = title.trim();
  text = text.trim();
  if (!title || !text || text.length > 100_000) {
    throw new Error(
      "Ajoutez un titre et un document de 100 000 caractères maximum.",
    );
  }
  const result = blocks(lexer.lexer(text));
  if (
    result[0]?.kind === "heading" &&
    result[0].runs
      .map((run) => run.text)
      .join("")
      .trim() === title
  ) {
    result.shift();
  }
  return { title, blocks: result, style: documentStyle(style) };
}

export function docFileName(title, extension) {
  const stem = title
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .slice(0, 76)
    .replace(/[. ]+$/, "");
  const name =
    !stem || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(stem)
      ? "Document NOMA"
      : stem;
  return `${name}.${extension}`;
}

export async function makeWord(model) {
  const style = documentStyle(model.style);
  const font = documentFonts[style.font].word;
  const word = await import("docx");
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    ExternalHyperlink,
    HeadingLevel,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    Footer,
    PageNumber,
    LevelFormat,
  } = word;
  const numbering = [];
  const headings = [
    HeadingLevel.HEADING_1,
    HeadingLevel.HEADING_2,
    HeadingLevel.HEADING_3,
    HeadingLevel.HEADING_4,
  ];
  const colorRuns = (runs, header = false) =>
    runs.flatMap((run) => {
      if (run.formula) return [wordFormula(run.formula, word)];
      const lineRuns = run.text.split("\n").map(
        (text, line) =>
          new TextRun({
            text,
            ...(line ? { break: 1 } : {}),
            bold: run.bold || header,
            italics: run.italics,
            strike: run.strike,
            font: run.code ? "Consolas" : font,
            ...(run.link ? { style: "Hyperlink" } : {}),
          }),
      );
      return run.link
        ? [new ExternalHyperlink({ link: run.link, children: lineRuns })]
        : lineRuns;
    });
  const body = (items, level = 0) =>
    items.flatMap((block) => {
      if (block.kind === "table") {
        return [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: block.rows.map(
              (row, i) =>
                new TableRow({
                  tableHeader: i === 0,
                  children: row.map(
                    (cell) =>
                      new TableCell({
                        margins: { top: 90, bottom: 90, left: 130, right: 130 },
                        ...(i === 0 ? { shading: { fill: "E6EEE8" } } : {}),
                        children: [
                          new Paragraph({ children: colorRuns(cell, i === 0) }),
                        ],
                      }),
                  ),
                }),
            ),
          }),
        ];
      }
      if (block.kind === "list") {
        const reference = `list-${numbering.length}`;
        numbering.push({
          reference,
          levels: [
            {
              level: 0,
              format: block.ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
              text: block.ordered ? "%1." : "•",
              start: block.start,
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: {
                  indent: { left: 480 + level * 300, hanging: 280 },
                },
              },
            },
          ],
        });
        return block.items.flatMap((item) => {
          const [first, ...rest] = item;
          const children = first?.runs ? colorRuns(first.runs) : [];
          return [
            new Paragraph({ children, numbering: { reference, level: 0 } }),
            ...body(first?.runs ? rest : item, level + 1),
          ];
        });
      }
      if (block.kind === "rule")
        return [new Paragraph({ spacing: { after: 100 } })];
      if (block.kind === "code") {
        return block.text.split("\n").map(
          (text) =>
            new Paragraph({
              children: [new TextRun({ text, font: "Consolas", size: 19 })],
              spacing: { after: 20 },
              indent: { left: 180 },
            }),
        );
      }
      return [
        new Paragraph({
          children: colorRuns(block.runs),
          ...(block.kind === "heading"
            ? { heading: headings[block.level - 1], keepNext: true }
            : {}),
          ...(block.quote ? { indent: { left: 360 } } : {}),
        }),
      ];
    });
  const content = body(model.blocks);
  const document = new Document({
    title: model.title,
    styles: {
      default: {
        document: {
          run: { font, size: style.size * 2, color: INK },
          paragraph: {
            alignment:
              style.align === "justify" ? AlignmentType.JUSTIFIED : style.align,
            spacing: { line: Math.round(style.size * 25.5), after: 120 },
          },
        },
      },
    },
    numbering: { config: numbering },
    sections: [
      {
        properties: {
          page: {
            size: A4_TWIPS,
            margin: {
              top: MARGIN,
              right: MARGIN,
              bottom: MARGIN,
              left: MARGIN,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ children: [PageNumber.CURRENT] })],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            keepNext: true,
            children: [
              new TextRun({
                text: model.title,
                font,
                size: 42,
                bold: true,
                color: ACCENT,
              }),
            ],
          }),
          ...content,
        ],
      },
    ],
  });
  return Packer.toBlob(document);
}

function pdfRuns(runs, font) {
  return runs.map(({ text, bold, italics, strike, link, code }) => ({
    text,
    bold,
    italics,
    ...pdfGlyphFont(text, font),
    ...(strike ? { decoration: "lineThrough" } : {}),
    ...(link ? { link, color: "#205745", decoration: "underline" } : {}),
    ...(code ? { color: "#205745" } : {}),
  }));
}

function pdfGlyphFont(text, font) {
  return font !== "Roboto" && /[^\u0000-\u00ff]/.test(text)
    ? { font: "Roboto" }
    : {};
}

function pdfBlocks(items, font) {
  return items.map((block) => {
    if (block.kind === "table") {
      return {
        layout: "lightHorizontalLines",
        table: {
          headerRows: 1,
          widths: block.rows[0].map(() => "*"),
          body: block.rows.map((row, i) =>
            row.map((cell) => ({
              text: pdfRuns(cell, font),
              bold: i === 0,
              fillColor: i === 0 ? "#E6EEE8" : "#FFFFFF",
              margin: [3, 5, 3, 5],
            })),
          ),
        },
        margin: [0, 3, 0, 10],
      };
    }
    if (block.kind === "list") {
      return {
        [block.ordered ? "ol" : "ul"]: block.items.map((item) => ({
          stack: pdfBlocks(item, font),
        })),
        ...(block.ordered ? { start: block.start } : {}),
        margin: [0, 0, 0, 4],
      };
    }
    if (block.kind === "code") {
      return {
        text: block.text,
        ...pdfGlyphFont(block.text, font),
        fontSize: 9,
        preserveLeadingSpaces: true,
        margin: [13, 2, 0, 10],
      };
    }
    if (block.kind === "rule") return { text: "", margin: [0, 0, 0, 5] };
    return {
      text: pdfRuns(block.runs, font),
      ...(block.kind === "heading"
        ? {
            headlineLevel: block.level,
            style: block.level === 1 ? "headline" : "minor",
          }
        : {}),
      ...(block.quote ? { margin: [15, 2, 0, 8], italics: true } : {}),
    };
  });
}

export async function makePdf(model) {
  const style = documentStyle(model.style);
  const font = documentFonts[style.font].pdf;
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import("pdfmake/build/pdfmake.js"),
    import("pdfmake/build/vfs_fonts.js"),
  ]);
  pdfMake.addVirtualFileSystem(fonts);
  const standardFont = {
    Helvetica: () => import("pdfmake/build/standard-fonts/Helvetica.js"),
    Times: () => import("pdfmake/build/standard-fonts/Times.js"),
    Courier: () => import("pdfmake/build/standard-fonts/Courier.js"),
  }[font];
  if (standardFont) pdfMake.addFontContainer((await standardFont()).default);
  return pdfMake
    .createPdf({
      pageSize: "A4",
      pageMargins: [56, 55, 56, 58],
      info: { title: model.title, creator: "NOMA" },
      defaultStyle: {
        font,
        fontSize: style.size,
        alignment: style.align,
        lineHeight: 1.17,
        color: `#${INK}`,
        margin: [0, 0, 0, 8],
      },
      styles: {
        title: {
          fontSize: 22,
          bold: true,
          color: `#${ACCENT}`,
          margin: [0, 0, 0, 22],
        },
        headline: { fontSize: 15, bold: true, margin: [0, 12, 0, 5] },
        minor: { fontSize: 12, bold: true, margin: [0, 9, 0, 4] },
      },
      pageBreakBefore(current, container) {
        return (
          current.headlineLevel &&
          !container.getFollowingNodesOnPage().length &&
          container.getPreviousNodesOnPage().length > 0
        );
      },
      footer: (page, total) => ({
        text: `${page} / ${total}`,
        alignment: "right",
        margin: [0, 12, 56, 0],
        fontSize: 9,
      }),
      content: [
        {
          text: model.title,
          style: "title",
          ...pdfGlyphFont(model.title, font),
        },
        ...pdfBlocks(model.blocks, font),
      ],
    })
    .getBlob();
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = Object.assign(document.createElement("a"), {
    href: url,
    download: filename,
  });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
