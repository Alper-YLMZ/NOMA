import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FilePdf,
  FileDoc,
  FloppyDisk,
  FolderOpen,
} from "@phosphor-icons/react";
import { Markdown } from "./Markdown.jsx";
import { api } from "../lib/api.js";
import { documentPreviewBody } from "../lib/documentDraft.js";

const EMPTY = { title: "", text: "" };

export function DocumentsWorkspace({
  seed,
  onClose,
  onDraftWithNoma,
  onAnalyze,
}) {
  const [document, setDocument] = useState(seed || EMPTY);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(!seed);
  const [imported, setImported] = useState(null);
  const fileInput = useRef(null);
  const valid = !!document.title.trim() && !!document.text.trim();
  const previewBody = documentPreviewBody(document.title, document.text);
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
    setDocument((previous) => ({ ...previous, [key]: value }));
  }
  async function save() {
    setBusy("draft");
    setError("");
    try {
      await api("document-draft", document);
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
      const model = documentModel(document.title, document.text);
      const file = await (format === "docx" ? makeWord(model) : makePdf(model));
      downloadBlob(file, docFileName(model.title, format));
      setNotice(
        `${format === "docx" ? "Word" : "PDF"} prêt. Consultez les téléchargements de cette fenêtre.`,
      );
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
    <main className="workbench" aria-label="Documents">
      <header className="settings-header">
        <button className="text-button" onClick={onClose}>
          <ArrowLeft size={18} /> Revenir au chat
        </button>
        <h1>Documents</h1>
      </header>
      <div className="workbench-content">
        <div className="workbench-heading">
          <div>
            <h2>Rédiger un document</h2>
            <p>
              Relisez votre brouillon, puis exportez une version éditable ou
              prête à partager.
            </p>
          </div>
          <div className="workbench-actions">
            <button
              className="secondary"
              onClick={() => onDraftWithNoma(document.title)}
              disabled={loading || !!busy}
            >
              Rédiger avec NOMA
            </button>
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
        <div className="workbench-columns">
          <label className="workbench-field">
            Brouillon Markdown
            <textarea
              value={document.text}
              disabled={loading || !!busy}
              rows={13}
              maxLength={100000}
              onChange={(e) => update("text", e.target.value)}
              placeholder="Ajoutez du texte, des titres, des listes ou un tableau."
            />
          </label>
          <section className="document-preview" aria-label="Aperçu du document">
            <h3>{document.title || "Aperçu"}</h3>
            {previewBody.trim() && <Markdown text={previewBody} />}
            {!document.text.trim() && <p>Votre texte apparaîtra ici.</p>}
          </section>
        </div>
        <div className="workbench-actions">
          <button
            className="secondary"
            disabled={loading || !!busy || !valid}
            onClick={save}
          >
            <FloppyDisk size={17} /> Enregistrer le brouillon
          </button>
          <button
            className="secondary"
            disabled={loading || !!busy || !valid}
            onClick={() => exportDocument("docx")}
          >
            <FileDoc size={18} /> Exporter en Word
          </button>
          <button
            className="primary"
            disabled={loading || !!busy || !valid}
            onClick={() => exportDocument("pdf")}
          >
            <FilePdf size={18} /> Exporter en PDF
          </button>
        </div>
        {busy && <p role="status">Préparation en cours…</p>}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
