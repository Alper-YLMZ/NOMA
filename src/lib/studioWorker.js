import { tr, setLocale } from "./i18n.js";
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
} from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import binary from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import { executeProject, openGame } from "./studioRuntime.js";

let game;
self.onmessage = async ({ data }) => {
  try {
    if (data.frame && game) {
      self.postMessage({ scene: game.frame(data.keys) });
      return;
    }
    setLocale(data.language);
    const module = await newQuickJSWASMModuleFromVariant(
      newVariant(variant, {
        wasmLocation: new URL(binary, self.location.href).href,
      }),
    );
    if (data.game) {
      game = openGame(module, data.files[data.entries[0]]);
      self.postMessage({ ready: true });
      return;
    }
    for (const entry of data.entries) {
      self.postMessage({ line: "› " + entry });
      executeProject(module, data.files, entry, (line) =>
        self.postMessage({ line }),
      );
    }
    self.postMessage({ done: true, success: true });
  } catch (error) {
    game?.close();
    game = undefined;
    self.postMessage({
      done: true,
      success: false,
      line: error.message || tr("Erreur d’exécution.", "Execution error."),
    });
  }
};
