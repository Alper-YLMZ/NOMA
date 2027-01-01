import { tr, locale, subscribeLanguage } from "../lib/i18n.js";
import { memo, useMemo, useSyncExternalStore } from "react";
import { Marked, Renderer } from "marked";
import { mathExtensions } from "../lib/math.js";
import "katex/dist/katex.min.css";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import xml from "highlight.js/lib/languages/xml";
import sql from "highlight.js/lib/languages/sql";
for (const [name, language] of Object.entries({
  javascript,
  typescript,
  python,
  json,
  bash,
  css,
  xml,
  sql,
}))
  hljs.registerLanguage(name, language);
const escape = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const renderer = new Renderer();
renderer.code = ({ text, lang }) => {
  const language = (lang || "").split(/\s/)[0];
  const code = hljs.getLanguage(language)
    ? hljs.highlight(text, { language, ignoreIllegals: true }).value
    : escape(text);
  return `<div class="code-block"><div class="code-header"><span>${escape(language || "code")}</span><button type="button" class="copy-code">${tr("Copier le code", "Copy code")}</button></div><pre><code>${code}</code></pre></div>`;
};
const marked = new Marked({ extensions: mathExtensions });

export const Markdown = memo(function Markdown({ text }) {
  const language = useSyncExternalStore(subscribeLanguage, locale);
  const html = useMemo(
    () =>
      DOMPurify.sanitize(marked.parse(text, { breaks: true, renderer }), {
        FORBID_TAGS: ["img", "iframe", "style", "form", "input"],
      }),
    [text, language],
  );
  async function copy(event) {
    const button = event.target.closest(".copy-code");
    if (!button) return;
    try {
      await navigator.clipboard.writeText(
        button.closest(".code-block").querySelector("code").textContent,
      );
      button.textContent = tr("Copié", "Copied");
      setTimeout(() => {
        if (button.isConnected)
          button.textContent = tr("Copier le code", "Copy code");
      }, 1500);
    } catch {
      button.textContent = tr("Sélectionnez le code", "Select the code");
    }
  }
  return (
    <div
      className="markdown"
      onClick={copy}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});
