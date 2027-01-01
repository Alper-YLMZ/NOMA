import { tr } from "./i18n.js";
const MAX_EXCERPT = 7000;
const MAX_PAGES = 20;
const MAX_BYTES = 16 * 1024 * 1024;
const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

const MATH = "http://schemas.openxmlformats.org/officeDocument/2006/math";

function paragraphText(node, depth = 0) {
  if (depth > 64)
    throw new Error(
      tr(
        "Le document contient trop de niveaux imbriqués.",
        "The document contains too many nested levels.",
      ),
    );
  const name = node.localName;
  if (
    name === "t" &&
    (node.namespaceURI === WORD || node.namespaceURI === MATH)
  )
    return node.textContent;
  if (node.namespaceURI === WORD && (name === "br" || name === "tab"))
    return name === "tab" ? "\t" : "\n";
  const children = [...node.children];
  if (node.namespaceURI === MATH) {
    const field = (key) => {
      const match = children.find(
        (child) => child.namespaceURI === MATH && child.localName === key,
      );
      return match ? paragraphText(match, depth + 1) : "";
    };
    if (name === "f") return "(" + field("num") + ")/(" + field("den") + ")";
    if (name === "rad")
      return field("deg")
        ? "root(" + field("deg") + ", " + field("e") + ")"
        : "√(" + field("e") + ")";
    if (name === "sSup") return field("e") + "^(" + field("sup") + ")";
    if (name === "sSub") return field("e") + "_(" + field("sub") + ")";
    if (name === "sSubSup")
      return field("e") + "_(" + field("sub") + ")^(" + field("sup") + ")";
  }
  return children.map((child) => paragraphText(child, depth + 1)).join("");
}

export async function readWord(bytes) {
  const { unzipSync } = await import("fflate");
  const entry = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      name === "word/document.xml" && originalSize <= 2 * 1024 * 1024,
  })["word/document.xml"];
  if (!entry)
    throw new Error(
      tr(
        "Ce fichier Word ne contient pas de document lisible de taille raisonnable.",
        "This Word file contains no readable document within the size limit.",
      ),
    );
  const xml = new TextDecoder("utf-8", { fatal: true }).decode(entry);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new Error(
      tr(
        "La structure XML de ce fichier Word n’est pas prise en charge.",
        "The XML structure of this Word file is unsupported.",
      ),
    );
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (
    document.documentElement.namespaceURI !== WORD ||
    document.documentElement.localName !== "document"
  ) {
    throw new Error(
      tr(
        "La structure du fichier Word est invalide.",
        "This Word file has an invalid structure.",
      ),
    );
  }
  const body = document.getElementsByTagNameNS(WORD, "body")[0];
  if (!body)
    throw new Error(
      tr(
        "Le document Word ne contient pas de texte principal.",
        "No main text found in the Word document.",
      ),
    );
  const paragraphs = [...body.getElementsByTagNameNS(WORD, "p")];
  let text = "";
  let partial = false;
  for (const paragraph of paragraphs) {
    const line = paragraphText(paragraph);
    if (!line.trim()) continue;
    if (text.length + line.length + 2 > MAX_EXCERPT) {
      text += `${line.slice(0, MAX_EXCERPT - text.length)}`;
      partial = true;
      break;
    }
    text += `${line}\n\n`;
  }
  return {
    text,
    partial,
    detail: partial
      ? tr("Word · extrait du texte principal", "Word · main text excerpt")
      : tr("Word · texte principal", "Word · main text"),
  };
}

async function readPdf(bytes) {
  const [pdf, { default: workerUrl }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = workerUrl;
  const loading = pdf.getDocument({
    data: bytes,
    isEvalSupported: false,
    useWasm: false,
    useWorkerFetch: false,
    enableXfa: false,
  });
  let timer;
  async function extract() {
    const document = await loading.promise;
    let text = "";
    let pages = 0;
    let clipped = false;
    for (let i = 1; i <= Math.min(document.numPages, MAX_PAGES); i++) {
      const page = await document.getPage(i);
      const { items } = await page.getTextContent();
      pages = i;
      const pageText = items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
        )
        .join("")
        .trim();
      if (!pageText) continue;
      const chunk = `[Page ${i}]\n${pageText}\n\n`;
      if (text.length + chunk.length > MAX_EXCERPT) {
        text += chunk.slice(0, MAX_EXCERPT - text.length);
        clipped = true;
        break;
      }
      text += chunk;
    }
    const partial = clipped || pages < document.numPages;
    return {
      text,
      partial,
      detail: `PDF · ${pages}/${document.numPages} ${tr("pages parcourues", "pages read")}${partial ? tr(" · extrait", " · excerpt") : ""}`,
    };
  }
  try {
    return await Promise.race([
      extract(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                tr(
                  "La lecture de ce PDF a pris trop de temps.",
                  "Reading this PDF took too long.",
                ),
              ),
            ),
          15000,
        );
      }),
    ]);
  } catch (e) {
    if (e.name === "PasswordException")
      throw new Error(
        tr(
          "Ce PDF est protégé par mot de passe.",
          "This PDF is password-protected.",
        ),
      );
    throw e;
  } finally {
    clearTimeout(timer);
    await loading.destroy();
  }
}

export function isDocumentFile(file) {
  return /\.(pdf|docx)$/i.test(file.name);
}

export async function readDocument(file) {
  if (!isDocumentFile(file) || !file.size || file.size > MAX_BYTES) {
    throw new Error(
      tr(
        "Choisissez un fichier PDF ou DOCX de 16 Mo maximum.",
        "Choose a PDF or DOCX file up to 16 MB.",
      ),
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = file.name.toLowerCase().endsWith(".pdf") ? "pdf" : "docx";
  const result = await (format === "pdf" ? readPdf(bytes) : readWord(bytes));
  if (!result.text.trim()) {
    throw new Error(
      format === "pdf"
        ? tr(
            "Aucun texte sélectionnable trouvé dans le PDF. Les scans nécessitent un OCR externe.",
            "No selectable text found in the PDF. Scanned pages require external text recognition.",
          )
        : tr(
            "Aucun texte trouvé dans le document Word.",
            "The Word document contains no text.",
          ),
    );
  }
  return {
    name: file.name.replace(/[\r\n]/g, " "),
    kind: "document",
    ...result,
    text: result.text.trim(),
  };
}
