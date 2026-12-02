/**
 * Desktop implementation for the Tauri 2 shell (apps/desktop).
 *
 * Native dialogs come from @tauri-apps/plugin-dialog; reading and writing go
 * through three small Rust commands in apps/desktop/src-tauri/src/lib.rs, so no
 * broad filesystem permission is needed: only files the user picked are touched.
 */
import { invoke } from "@tauri-apps/api/core";
import { ask, open, save } from "@tauri-apps/plugin-dialog";
import type { Platform } from "./types";

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

export const tauriPlatform: Platform = {
  kind: "desktop",

  async openText(filter) {
    const path = await open({ multiple: false, directory: false, filters: [filter] });
    if (typeof path !== "string") return null;
    const text = await invoke<string>("read_text_file", { path });
    return { name: baseName(path), text, path };
  },

  async saveText({ suggestedName, text, filter, target }) {
    const path = target?.path ?? (await save({ defaultPath: suggestedName, filters: [filter] }));
    if (!path) return null;
    await invoke("write_text_file", { path, contents: text });
    return { name: baseName(path), path };
  },

  async saveExport({ suggestedName, content, filter }) {
    const path = await save({ defaultPath: suggestedName, filters: [filter] });
    if (!path) return false;
    if (typeof content === "string") await invoke("write_text_file", { path, contents: content });
    else await invoke("write_binary_file", { path, contents: Array.from(content) });
    return true;
  },

  async confirm(message) {
    return ask(message, { title: "SAPStudio", kind: "warning" });
  },
};
