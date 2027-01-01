import { tr } from "../lib/i18n.js";
import { useMemo } from "react";
import DOMPurify from "dompurify";

export function StudioPreview({ source }) {
  const page = useMemo(() => {
    const body = DOMPurify.sanitize(source, {
      ALLOWED_TAGS: [
        "main",
        "section",
        "article",
        "header",
        "footer",
        "nav",
        "h1",
        "h2",
        "h3",
        "h4",
        "p",
        "div",
        "span",
        "strong",
        "em",
        "code",
        "pre",
        "ul",
        "ol",
        "li",
        "table",
        "thead",
        "tbody",
        "tr",
        "th",
        "td",
        "blockquote",
        "br",
        "hr",
        "button",
        "label",
        "small",
      ],
      ALLOWED_ATTR: [],
    });
    return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{font:16px/1.5 'Century Gothic',sans-serif;color:#292333;padding:12px 20px}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:.4em}</style>${body}`;
  }, [source]);
  return (
    <details>
      <summary>{tr("Aperçu HTML statique", "Static HTML preview")}</summary>
      <iframe
        title={tr("Aperçu HTML du fichier", "HTML file preview")}
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={page}
        className="studio-preview"
      />
    </details>
  );
}
