import { tr } from "./i18n.js";
// Route local preview commands to the same permission-checked actions as the
// buttons. No token is interpolated into a shell or interpreted as a URL.
export function previewCommand(command, files) {
  const match = /^(serve|open|stop)(?:\s+(.*))?$/i.exec(command.trim());
  if (!match) return null;
  const name = match[1].toLowerCase();
  const raw = match[2] || "";
  if (name !== "serve") {
    if (raw)
      throw new Error(
        tr(
          `Utilisez « ${name} » sans paramètre.`,
          `Use “${name}” without arguments.`,
        ),
      );
    return { action: "web-" + name };
  }
  if (!raw) return { action: "web-start" };
  const entry = raw.replace(/^(['"])(.+)\1$/, "$2");
  if (!Object.hasOwn(files, entry) || !/\.(?:py|html)$/.test(entry)) {
    throw new Error(
      tr(
        "Indiquez un fichier HTML ou Python du projet, par exemple « serve index.html ».",
        "Specify an HTML or Python file from this project, for example “serve index.html”.",
      ),
    );
  }
  return { action: "web-start", entry };
}
