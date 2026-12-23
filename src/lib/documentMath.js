import katex from "katex";
import sax from "sax";

const groups = new Set(["span", "math", "semantics", "mrow", "mstyle"]);
const leaves = new Set(["mi", "mn", "mo", "mtext", "mspace"]);
const operations = new Set([
  "mover",
  "munder",
  "mfrac",
  "msqrt",
  "mroot",
  "msup",
  "msub",
  "msubsup",
]);

// Only markup produced by the bundled KaTeX renderer reaches this parser.
export function documentFormula(source) {
  if (source.length > 4096) return { text: source };
  const root = { kind: "mrow", children: [] },
    stack = [root];
  try {
    const markup = katex.renderToString(source, {
      output: "mathml",
      trust: false,
      throwOnError: true,
      maxExpand: 500,
      maxSize: 20,
    });
    const parser = sax.parser(true);
    parser.onopentag = ({ name }) => {
      if (
        stack.length > 64 ||
        !(
          groups.has(name) ||
          leaves.has(name) ||
          operations.has(name) ||
          name === "annotation"
        )
      )
        throw new Error("Unsupported equation structure");
      const node = {
        kind: name,
        children: [],
        text: name === "mspace" ? " " : "",
      };
      if (name !== "annotation") stack.at(-1).children.push(node);
      stack.push(node);
    };
    parser.ontext = (value) => {
      stack.at(-1).text += value.replace(/\u2061/g, " ");
    };
    parser.onclosetag = () => {
      const node = stack.pop();
      if (node.kind !== "mover" && node.kind !== "munder") return;
      const [base, mark] = node.children.map(linear);
      const combining = {
        ˋ: "\u0300",
        "\u0060": "\u0300",
        ˊ: "\u0301",
        "´": "\u0301",
        ˆ: "\u0302",
        "^": "\u0302",
        "¨": "\u0308",
        "˜": "\u0303",
        "~": "\u0303",
        "˙": "\u0307",
        "¯": "\u0304",
        "˚": "\u030a",
        "¸": "\u0327",
        ˇ: "\u030c",
        "˘": "\u0306",
        "→": "\u20d7",
      }[mark];
      node.text = combining ? (base + combining).normalize("NFC") : base + mark;
      node.kind = "mtext";
      node.children = [];
    };
    parser.write(markup).close();
    return { text: linear(root), formula: root };
  } catch {
    return { text: source };
  }
}

export function linear(node) {
  if (leaves.has(node.kind)) return node.text;
  const parts = node.children.map(linear);
  const grouping = (s) => (/^[\p{L}\p{N}.]+$/u.test(s) ? s : "(" + s + ")");
  const supers = (s) =>
    /^[-\d]+$/.test(s)
      ? [...s].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)] || "⁻").join("")
      : "^(" + s + ")";
  const subs = (s) =>
    /^\d+$/.test(s)
      ? [...s].map((c) => "₀₁₂₃₄₅₆₇₈₉"[Number(c)]).join("")
      : "_(" + s + ")";
  switch (node.kind) {
    case "mfrac":
      return "(" + grouping(parts[0]) + " / " + grouping(parts[1]) + ")";
    case "msqrt":
      return "√(" + parts.join("") + ")";
    case "mroot":
      return "(" + parts[0] + ")^(1/" + grouping(parts[1]) + ")";
    case "msup":
      return grouping(parts[0]) + supers(parts[1]);
    case "msub":
      return parts[0] + subs(parts[1]);
    case "msubsup":
      return parts[0] + subs(parts[1]) + supers(parts[2]);
    default:
      return parts.join("");
  }
}

export function wordFormula(node, word) {
  const convert = (n) => {
    if (leaves.has(n.kind)) return [new word.MathRun(n.text)];
    const parts = n.children.map(convert);
    switch (n.kind) {
      case "mfrac":
        return [
          new word.MathFraction({ numerator: parts[0], denominator: parts[1] }),
        ];
      case "msqrt":
        return [new word.MathRadical({ children: parts.flat() })];
      case "mroot":
        return [new word.MathRadical({ children: parts[0], degree: parts[1] })];
      case "msup":
        return [
          new word.MathSuperScript({
            children: parts[0],
            superScript: parts[1],
          }),
        ];
      case "msub":
        return [
          new word.MathSubScript({ children: parts[0], subScript: parts[1] }),
        ];
      case "msubsup":
        return [
          new word.MathSubSuperScript({
            children: parts[0],
            subScript: parts[1],
            superScript: parts[2],
          }),
        ];
      default:
        return parts.flat();
    }
  };
  return new word.Math({ children: convert(node) });
}
