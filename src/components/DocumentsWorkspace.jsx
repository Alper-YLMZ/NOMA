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
      ? mark + (original || "texte") + mark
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
        "Sélectionnez un passage de 6 000 caractères maximum pour une proposition.",
      );
      return;
    }
    const controller = new AbortController();
    pendingRewrite.current = controller;
    setBusy("rewrite");
    setError("");
    setSuggestion(null);
    setNotice("NOMA prépare la proposition…");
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
        "Proposition appliquée. Enregistrez le brouillon pour la conserver.",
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
      setNotice("Brouillon enregistré sur cet appareil.");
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
      setNotice(`${format === "docx" ? "Word" : "PDF"} prêt à enregistrer.`);
    } catch (e) {
      setError(`Export impossible. ${e.message}`);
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
    <main className="workbench" aria-label="Rédaction de documents">
      <header className="settings-header">
        <button className="text-button" onClick={onClose}>
          <ArrowLeft size={18} /> Revenir au chat
        </button>
        <h1>Rédaction</h1>
      </header>
      <div className="workbench-content document-scroll">
        <div className="workbench-heading">
          <div>
            <h2>Atelier de rédaction</h2>
            <p>
              Mettez votre texte en forme et comparez les propositions de NOMA
              directement dans le brouillon.
            </p>
          </div>
          <div className="workbench-actions">
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => fileInput.current.click()}
            >
              <FolderOpen size={17} /> Lire un PDF ou Word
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
            aria-label="Document lu"
          >
            <h3>{imported.name}</h3>
            <p>{imported.detail}</p>
            <pre>{imported.text}</pre>
            <button className="primary" onClick={() => onAnalyze(imported)}>
              Analyser dans le chat
            </button>
          </section>
        )}
        <label className="workbench-field">
          Titre
          <input
            value={document.title}
            maxLength={100}
            disabled={loading || !!busy}
            placeholder="Titre du document"
            onChange={(e) => update("title", e.target.value)}
          />
        </label>
        <div className="document-toolbar" aria-label="Mise en forme">
          <label className="workbench-field">
            Police
            <select
              value={style.font}
              aria-label="Police"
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
            Taille
            <select
              value={style.size}
              aria-label="Taille"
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
            Alignement
            <select
              value={style.align}
              aria-label="Alignement"
              disabled={loading || !!busy}
              onChange={(e) =>
                update("style", { ...style, align: e.target.value })
              }
            >
              {Object.entries({
                left: "Gauche",
                center: "Centré",
                right: "Droite",
                justify: "Justifié",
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
            aria-label="Styles du passage"
          >
            {Object.entries({
              bold: "Gras",
              italic: "Italique",
              heading: "Intertitre",
              list: "Liste",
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
            Brouillon
            <textarea
              ref={editor}
              aria-label="Brouillon"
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
              placeholder="Ajoutez du texte, des titres, des listes ou un tableau."
            />
          </label>
          <section
            className="document-preview document-page"
            aria-label="Aperçu du document"
            style={{
              fontFamily: documentFonts[style.font].css,
              fontSize: `${style.size}pt`,
              textAlign: style.align,
            }}
          >
            <h3>{document.title || "Aperçu"}</h3>
            {previewBody.trim() && <Markdown text={previewBody} />}
            {!document.text.trim() && <p>Votre texte apparaîtra ici.</p>}
          </section>
        </div>
        <section className="document-assistant" aria-label="Rédiger avec NOMA">
          <h3>
            <Sparkle size={19} /> Rédiger avec NOMA
          </h3>
          <p>
            {selected
              ? "NOMA travaillera sur le passage sélectionné."
              : "Sélectionnez un passage pour limiter la réécriture."}
          </p>
          <label className="workbench-field">
            Consigne
            <input
              maxLength={700}
              value={instruction}
              disabled={loading || !!busy}
              placeholder="Exemple : rends ce passage plus clair pour un lecteur débutant."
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
                    "Clarifie la rédaction et corrige les erreurs.",
                )
              }
            >
              {document.text.trim()
                ? "Proposer une réécriture"
                : "Proposer un brouillon"}
            </button>
            {busy === "rewrite" && (
              <button
                type="button"
                className="secondary"
                onClick={() => pendingRewrite.current?.abort()}
              >
                Annuler
              </button>
            )}
          </div>
          {suggestion && (
            <div className="document-suggestion">
              <div className="workbench-columns">
                <section aria-label="Texte d’origine">
                  <h4>Original</h4>
                  {suggestion.original ? (
                    <Markdown text={suggestion.original} />
                  ) : (
                    <p>Brouillon vide</p>
                  )}
                </section>
                <section aria-label="Texte proposé">
                  <h4>Proposition NOMA</h4>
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
                  Appliquer la proposition
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setSuggestion(null)}
                >
                  Écarter
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
      <footer className="document-footer" aria-label="Enregistrement et export">
        <div className="workbench-actions">
          <button
            className="secondary"
            disabled={loading || !!busy || !valid}
            aria-label="Enregistrer le brouillon"
            onClick={save}
          >
            <FloppyDisk size={17} />{" "}
            <span>
              Enregistrer<span className="document-long"> le brouillon</span>
            </span>
          </button>
          <button
            className="secondary"
            disabled={loading || !!busy || !valid}
            aria-label="Exporter en Word"
            onClick={() => exportDocument("docx")}
          >
            <FileDoc size={18} />{" "}
            <span>
              <span className="document-long">Exporter en </span>Word
            </span>
          </button>
          <button
            className="primary"
            disabled={loading || !!busy || !valid}
            aria-label="Exporter en PDF"
            onClick={() => exportDocument("pdf")}
          >
            <FilePdf size={18} />{" "}
            <span>
              <span className="document-long">Exporter en </span>PDF
            </span>
          </button>
        </div>
        {busy && busy !== "rewrite" && (
          <p role="status">Préparation en cours…</p>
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
