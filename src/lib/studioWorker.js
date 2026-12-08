import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
} from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import binary from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import { executeProject } from "./studioRuntime.js";

self.onmessage = async ({ data }) => {
  try {
    const module = await newQuickJSWASMModuleFromVariant(
      newVariant(variant, {
        wasmLocation: new URL(binary, self.location.href).href,
      }),
    );
    for (const entry of data.entries) {
      self.postMessage({ line: "› " + entry });
      executeProject(module, data.files, entry, (line) =>
        self.postMessage({ line }),
      );
    }
    self.postMessage({ done: true, success: true });
  } catch (error) {
    self.postMessage({
      done: true,
      success: false,
      line: error.message || "Erreur d’exécution.",
    });
  }
};
