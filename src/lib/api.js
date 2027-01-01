import { tr } from "./i18n.js";
export async function api(path, body) {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Noma-Client": "1", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      data.error || tr("NOMA ne répond pas.", "NOMA isn’t responding."),
    );
  return data;
}
