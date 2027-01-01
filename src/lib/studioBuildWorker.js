import { tr, setLocale } from "./i18n.js";
import { initialize, build, transform } from "esbuild-wasm/esm/browser.js";
import wasmUrl from "esbuild-wasm/esbuild.wasm?url";

const extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"];

function projectModule(files, importer, reference) {
  const relative = reference.startsWith("./") || reference.startsWith("../");
  if (importer && !relative)
    throw new Error(
      tr(
        "Seuls les imports relatifs du projet sont disponibles : ",
        "Only relative imports within this project are supported: ",
      ) + reference,
    );
  const parts = importer ? importer.split("/").slice(0, -1) : [];
  for (const part of reference.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length)
        throw new Error(
          tr("Import hors du projet.", "Import outside the project."),
        );
      parts.pop();
    } else parts.push(part);
  }
  const base = parts.join("/");
  const candidates = [
    base,
    ...extensions.map((ext) => base + ext),
    ...extensions.map((ext) => base + "/index" + ext),
  ];
  const path = candidates.find((name) => Object.hasOwn(files, name));
  if (!path)
    throw new Error(
      tr("Module absent du projet : ", "Module not found in this project: ") +
        reference,
    );
  return path;
}

self.onmessage = async ({ data }) => {
  try {
    setLocale(data.language);
    await initialize({
      wasmURL: new URL(wasmUrl, self.location.href).href,
      worker: false,
    });
    if (data.units) {
      const issues = [];
      for (const { path, content, loader, offset } of data.units) {
        try {
          await transform(content, {
            sourcefile: path,
            loader,
            logLevel: "silent",
          });
        } catch (error) {
          if (!error.errors?.length) throw error;
          for (const problem of error.errors.slice(0, 3)) {
            issues.push({
              path,
              line: (problem.location?.line || 1) + offset,
              message: problem.text.slice(0, 240),
            });
          }
        }
      }
      self.postMessage({ done: true, success: true, issues });
      return;
    }
    const result = await build({
      entryPoints: [data.entries[0]],
      bundle: true,
      format: "esm",
      platform: "browser",
      target: "es2020",
      write: false,
      logLevel: "silent",
      plugins: [
        {
          name: "studio-project",
          setup(api) {
            api.onResolve({ filter: /.*/ }, (args) => ({
              path: projectModule(data.files, args.importer, args.path),
              namespace: "studio",
            }));
            api.onLoad({ filter: /.*/, namespace: "studio" }, ({ path }) => {
              const extension = path.split(".").pop();
              return {
                contents: data.files[path],
                loader: extension === "mjs" ? "js" : extension,
              };
            });
          },
        },
      ],
    });
    const output = result.outputFiles[0];
    if (!output || output.contents.length > 2097152)
      throw new Error(
        tr(
          "Le module compilé dépasse 2 Mio.",
          "The compiled module exceeds 2 MiB.",
        ),
      );
    self.postMessage({
      done: true,
      success: true,
      line:
        tr("Compilation réussie · ", "Build successful · ") +
        output.contents.length +
        tr(" octets", " bytes"),
      artifact: output.text,
    });
  } catch (error) {
    self.postMessage({
      done: true,
      success: false,
      line: String(error.message).slice(0, 2000),
    });
  }
};
