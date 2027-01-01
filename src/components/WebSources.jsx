import { tr } from "../lib/i18n.js";
function sourceUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

export function WebSources({ sources }) {
  const found = sources
    .map((source, i) => ({ source, index: i + 1, url: sourceUrl(source?.url) }))
    .filter(({ url }) => url);
  if (!found.length) return null;
  return (
    <details className="web-sources">
      <summary>
        {tr("Sources Web · ", "Web sources · ")}
        {found.length}
        {tr(" extrait", " excerpt")}
        {found.length === 1 ? "" : "s"}
      </summary>
      <ol>
        {found.map(({ source, index, url }) => (
          <li key={index} value={index}>
            <a href={url.href} target="_blank" rel="noopener noreferrer">
              {source.title || url.hostname}
            </a>
            <small>
              {url.hostname}
              {source.provider ? ` · ${source.provider}` : ""}
            </small>
            {source.snippet && <p>{source.snippet}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
