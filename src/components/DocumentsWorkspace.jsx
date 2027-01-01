import { tr } from "../lib/i18n.js";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FilePdf,
  FileDoc,
  FloppyDisk,
  FolderOpen,
  Sparkle,
} from "@phosphor-icons/react";
import { Markdown } from "./Markdown.jsx";
import { api } from "../lib/api.js";
import {
  documentFonts,
  documentStyle,
  documentPreviewBody,
  replaceDocumentPassage,
} from "../lib/documentDraft.js";
import { suggestPassage } from "../lib/documentAssistant.js";

const EMPTY = { title: "", text: "" };

export function DocumentsWorkspace({ seed, onClose, canGenerate, onAnalyze }) {
  const [document, setDocument] = useState(seed || EMPTY);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(!seed);
  const [imported, setImported] = useState(null);
  const [instruction, setInstruction] = useState("");
  const [selection, setSelection] = useState([0, 0]);
  const [suggestion, setSuggestion] = useState(null);
  const fileInput = useRef(null);
  const editor = useRef(null);
  const pendingRewrite = useRef(null);
  const style = documentStyle(document.style);
  const selected = selection[0] !== selection[1];
  const valid = !!document.title.trim() && !!document.text.trim();
  const previewBody = documentPreviewBody(document.title, document.text);
  useEffect(() => () => pendingRewrite.current?.abort(), []);
  useEffect(() => {
    if (seed) return;
    let active = true;
    api("document-draft")
      .then(({ draft }) => {
        if (active && draft) setDocument(draft);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [seed]);
  function update(key, value) {
    setNotice("");
    if (key === "text" || key === "title") setSuggestion(null);
    setDocument((previous) => ({ ...previous, [key]: value }));
  }
  function format(type) {
    const text = document.text;
    let [start, end] = selection;
    const marks = { bold: "**", italic: "*" };
    const mark = marks[type];
    if (!mark) {
      start = start ? text.lastIndexOf("\n", start - 1) + 1 : 0;
      const lineEnd = text.indexOf("\n", end);
      end = lineEnd < 0 ? text.length : lineEnd;
    }
    const original = text.slice(start, end);
    const replacement = mark
      ? mark + (original || tr("texte", "text")) + mark
      : original
          .split("\n")
          .map((line) => (type === "heading" ? "## " : "- ") + line)
          .join("\n");
    try {
      update("text", replaceDocumentPassage(text, start, end, replacement));
      const range = [
        start + (mark?.length || 0),
        start + replacement.length - (mark?.length || 0),
      ];
      setSelection(range);
      requestAnimationFrame(() => {
        editor.current?.focus();
        editor.current?.setSelectionRange(...range);
      });
    } catch (e) {
      setError(e.message);
    }
  }
  async function rewrite(preset) {
    if (pendingRewrite.current) return;
    const [start, end] = selected ? selection : [0, document.text.length];
    const original = document.text.slice(start, end);
    if (original.length > 6000) {
      setError(
        tr(
          "Sélectionnez un passage de 6 000 caractères maximum pour une proposition.",
          "Select up to 6,000 characters for a suggestion.",
        ),
      );
      return;
    }
    const controller = new AbortController();
    pendingRewrite.current = controller;
    setBusy("rewrite");
    setError("");
    setSuggestion(null);
    setNotice(
      tr("NOMA prépare la proposition…", "NOMA is preparing a suggestion…"),
    );
    try {
      const text = await suggestPassage(
        document.title,
        original,
        preset,
        controller.signal,
        setNotice,
      );
      setSuggestion({ start, end, original, text });
      setNotice("");
    } catch (e) {
      setNotice("");
      if (!controller.signal.aborted) setError(e.message);
    } finally {
      pendingRewrite.current = null;
      setBusy("");
    }
  }
  function acceptSuggestion() {
    try {
      const { start, end, text } = suggestion;
      update("text", replaceDocumentPassage(document.text, start, end, text));
      setSelection([start, start + text.length]);
      setNotice(
        tr(
          "Proposition appliquée. Enregistrez le brouillon pour la conserver.",
          "Suggestion applied. Save the draft to keep it.",
        ),
      );
    } catch (e) {
      setError(e.message);
    }
  }
  async function save() {
    setBusy("draft");
    setError("");
    try {
      await api("document-draft", { ...document, style });
      setNotice(
        tr(
          "Brouillon enregistré sur cet appareil.",
          "Draft saved on this device.",
        ),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function exportDocument(format) {
    setBusy(format);
    setError("");
    setNotice("");
    try {
      const { documentModel, makeWord, makePdf, docFileName, downloadBlob } =
        await import("../lib/documentExport.js");
      const model = documentModel(document.title, document.text, style);
      const file = await (format === "docx" ? makeWord(model) : makePdf(model));
      downloadBlob(file, docFileName(model.title, format));
      setNotice(
        `${format === "docx" ? "Word" : "PDF"} ${tr("prêt à enregistrer.", "ready to save.")}`,
      );
    } catch (e) {
      setError(`${tr("Export impossible.", "Export failed.")} ${e.message}`);
    } finally {
      setBusy("");
    }
  }
  async function openDocument(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("read");
    setError("");
    try {
      const { readDocument } = await import("../lib/readDocument.js");
      setImported(await readDocument(file));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <main
      className="workbench"
      aria-label={tr("Rédaction de documents", "Document editor")}
    >
      <header className="settings-header">
        <button className="text-button" onClick={onClose}>
          <ArrowLeft size={18} />
          {tr(" Revenir au chat", " Back to chat")}
        </button>
        <h1>{tr("Rédaction", "Writing")}</h1>
      </header>
      <div className="workbench-content document-scroll">
        <div className="workbench-heading">
          <div>
            <h2>{tr("Atelier de rédaction", "Writing workspace")}</h2>
            <p>
              {tr(
                "Mettez votre texte en forme et comparez les propositions de NOMA directement dans le brouillon.",
                "Format your text and compare NOMA’s suggestions right in your draft.",
              )}
            </p>
          </div>
          <div className="workbench-actions">
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => fileInput.current.click()}
            >
              <FolderOpen size={17} />
              {tr(" Lire un PDF ou Word", " Open a PDF or Word file")}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.docx"
              hidden
              onChange={openDocument}
            />
          </div>
        </div>
        {imported && (
          <section
            className="document-preview imported-document"
            aria-label={tr("Document lu", "Imported document")}
          >
            <h3>{imported.name}</h3>
            <p>{imported.detail}</p>
            <pre>{imported.text}</pre>
            <button className="primary" onClick={() => onAnalyze(imported)}>
              {tr("Analyser dans le chat", "Analyze in chat")}
            </button>
          </section>
        )}
        <label className="workbench-field">
          {tr("Titre", "Title")}
          <input
            value={document.title}
            maxLength={100}
            disabled={loading || !!busy}
            placeholder={tr("Titre du document", "Document title")}
            onChange={(e) => update("title", e.target.value)}
          />
        </label>
        <div
          className="document-toolbar"
          aria-label={tr("Mise en forme", "Formatting")}
        >
          <label className="workbench-field">
            {tr("Police", "Font")}
            <select
              value={style.font}
              aria-label={tr("Police", "Font")}
              disabled={loading || !!busy}
              onChange={(e) =>
                update("style", { ...style, font: e.target.value })
              }
            >
              {Object.entries(documentFonts).map(([id, font]) => (
                <option key={id} value={id}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>
          <label className="workbench-field">
            {tr("Taille", "Size")}
            <select
              value={style.size}
              aria-label={tr("Taille", "Size")}
              disabled={loading || !!busy}
              onChange={(e) =>
                update("style", { ...style, size: Number(e.target.value) })
              }
            >
              {Array.from({ length: 16 }, (_, index) => index + 9).map(
                (size) => (
                  <option key={size} value={size}>
                    {size} pt
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="workbench-field">
            {tr("Alignement", "Alignment")}
            <select
              value={style.align}
              aria-label={tr("Alignement", "Alignment")}
              disabled={loading || !!busy}
              onChange={(e) =>
                update("style", { ...style, align: e.target.value })
              }
            >
              {Object.entries({
                left: tr("Gauche", "Left"),
                center: tr("Centré", "Center"),
                right: tr("Droite", "Right"),
                justify: tr("Justifié", "Justify"),
              }).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div
            className="workbench-actions"
            role="group"
            aria-label={tr("Styles du passage", "Text styles")}
          >
            {Object.entries({
              bold: tr("Gras", "Bold"),
              italic: tr("Italique", "Italic"),
              heading: tr("Intertitre", "Heading"),
              list: tr("Liste", "List"),
            }).map(([type, label]) => (
              <button
                type="button"
                className="secondary"
                key={type}
                onClick={() => format(type)}
                disabled={loading || !!busy}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="workbench-columns document-columns">
          <label className="workbench-field">
            {tr("Brouillon", "Draft")}
            <textarea
              ref={editor}
              aria-label={tr("Brouillon", "Draft")}
              value={document.text}
              disabled={loading || !!busy}
              rows={13}
              maxLength={100000}
              onChange={(e) => {
                update("text", e.target.value);
                setSelection([e.target.selectionStart, e.target.selectionEnd]);
              }}
              onSelect={(e) =>
                setSelection([e.target.selectionStart, e.target.selectionEnd])
              }
              style={{
                fontFamily: documentFonts[style.font].css,
                fontSize: `${style.size}pt`,
              }}
              placeholder={tr(
                "Ajoutez du texte, des titres, des listes ou un tableau.",
                "Add text, headings, lists or a table.",
              )}
            />
          </label>
          <section
            className="document-preview document-page"
            aria-label={tr("Aperçu du document", "Document preview")}
            style={{
              fontFamily: documentFonts[style.font].css,
              fontSize: `${style.size}pt`,
              textAlign: style.align,
            }}
          >
            <h3>{document.title || tr("Aperçu", "Preview")}</h3>
            {previewBody.trim() && <Markdown text={previewBody} />}
            {!document.text.trim() && (
              <p>
                {tr(
                  "Votre texte apparaîtra ici.",
                  "Your text will appear here.",
                )}
              </p>
            )}
          </section>
        </div>
        <section
          className="document-assistant"
          aria-label={tr("Rédiger avec NOMA", "Write with NOMA")}
        >
          <h3>
            <Sparkle size={19} />
            {tr(" Rédiger avec NOMA", " Write with NOMA")}
          </h3>
          <p>
            {selected
              ? tr(
                  "NOMA travaillera sur le passage sélectionné.",
                  "NOMA will work on the selected text.",
                )
              : tr(
                  "Sélectionnez un passage pour limiter la réécriture.",
                  "Select a passage to rewrite just that part.",
                )}
          </p>
          <label className="workbench-field">
            {tr("Consigne", "Instructions")}
            <input
              maxLength={700}
              value={instruction}
              disabled={loading || !!busy}
              placeholder={tr(
                "Exemple : rends ce passage plus clair pour un lecteur débutant.",
                "For example, make this passage clearer for a beginner.",
              )}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </label>
          <div className="workbench-actions">
            <button
              type="button"
              className="primary"
              disabled={
                !canGenerate ||
                loading ||
                !!busy ||
                (!document.text.trim() && !instruction.trim())
              }
              onClick={() =>
                rewrite(
                  instruction.trim() ||
                    tr(
                      "Clarifie la rédaction et corrige les erreurs.",
                      "Improve clarity and correct any errors.",
                    ),
                )
              }
            >
              {document.text.trim()
                ? tr("Proposer une réécriture", "Suggest a rewrite")
                : tr("Proposer un brouillon", "Suggest a draft")}
            </button>
            {busy === "rewrite" && (
              <button
                type="button"
                className="secondary"
                onClick={() => pendingRewrite.current?.abort()}
              >
                {tr("Annuler", "Cancel")}
              </button>
            )}
          </div>
          {suggestion && (
            <div className="document-suggestion">
              <div className="workbench-columns">
                <section aria-label={tr("Texte d’origine", "Original text")}>
                  <h4>Original</h4>
                  {suggestion.original ? (
                    <Markdown text={suggestion.original} />
                  ) : (
                    <p>{tr("Brouillon vide", "Empty draft")}</p>
                  )}
                </section>
                <section aria-label={tr("Texte proposé", "Suggested text")}>
                  <h4>{tr("Proposition NOMA", "NOMA’s suggestion")}</h4>
                  <Markdown text={suggestion.text} />
                </section>
              </div>
              <div className="workbench-actions">
                <button
                  type="button"
                  className="primary"
                  disabled={!!busy}
                  onClick={acceptSuggestion}
                >
                  {tr("Appliquer la proposition", "Apply suggestion")}
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSuggestion(null)}
                >
                  {tr("Écarter", "Discard")}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
      <footer
        className="document-footer"
        aria-label={tr("Enregistrement et export", "Save and export")}
      >
        <div className="workbench-actions">
          <button
            className="secondary"
            disabled={loading || !!busy || !valid}
            aria-label={tr("Enregistrer le brouillon", "Save draft")}
            onClick={save}
          >
            <FloppyDisk size={17} />{" "}
            <span>
              {tr("Enregistrer", "Save")}
              <span className="document-long">
                {tr(" le brouillon", " draft")}
              </span>
            </span>
          </button>
          <button
            className="secondary"
            disabled={loading || !!busy || !valid}
            aria-label={tr("Exporter en Word", "Export to Word")}
            onClick={() => exportDocument("docx")}
          >
            <FileDoc size={18} />{" "}
            <span>
              <span className="document-long">
                {tr("Exporter en ", "Export to ")}
              </span>
              Word
            </span>
          </button>
          <button
            className="primary"
            disabled={loading || !!busy || !valid}
            aria-label={tr("Exporter en PDF", "Export to PDF")}
            onClick={() => exportDocument("pdf")}
          >
            <FilePdf size={18} />{" "}
            <span>
              <span className="document-long">
                {tr("Exporter en ", "Export to ")}
              </span>
              PDF
            </span>
          </button>
        </div>
        {busy && busy !== "rewrite" && (
          <p role="status">{tr("Préparation en cours…", "Preparing…")}</p>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </footer>
    </main>
  );
}
