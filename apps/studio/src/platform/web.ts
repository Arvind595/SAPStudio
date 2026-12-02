/**
 * Browser implementation. Uses the File System Access API where available
 * (Chrome, Edge) so "Save" can overwrite the opened file, and falls back to an
 * <input type=file> picker and a download link elsewhere (Firefox, Safari).
 */
import type { FileFilter, OpenedFile, Platform, SavedFile } from "./types";

interface FsHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string | Uint8Array): Promise<void>; close(): Promise<void> }>;
}
interface FsWindow {
  showOpenFilePicker?(options: unknown): Promise<FsHandle[]>;
  showSaveFilePicker?(options: unknown): Promise<FsHandle>;
}

const fsWindow = window as unknown as FsWindow;

const pickerTypes = (filter: FileFilter) => [
  { description: filter.name, accept: { "application/octet-stream": filter.extensions.map((e) => `.${e}`) } },
];

const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

function download(name: string, content: string | Uint8Array) {
  const blob = new Blob([content as BlobPart], { type: typeof content === "string" ? "text/plain" : "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pickWithInput(filter: FileFilter): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = filter.extensions.map((e) => `.${e}`).join(",");
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? { name: file.name, text: await file.text() } : null);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

async function writeHandle(handle: FsHandle, content: string | Uint8Array) {
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}

export const webPlatform: Platform = {
  kind: "web",

  async openText(filter) {
    if (!fsWindow.showOpenFilePicker) return pickWithInput(filter);
    try {
      const [handle] = await fsWindow.showOpenFilePicker({ types: pickerTypes(filter), multiple: false });
      if (!handle) return null;
      const file = await handle.getFile();
      return { name: file.name, text: await file.text(), handle };
    } catch (error) {
      if (isAbort(error)) return null;
      throw error;
    }
  },

  async saveText({ suggestedName, text, filter, target }) {
    try {
      if (target?.handle) {
        await writeHandle(target.handle as FsHandle, text);
        return target;
      }
      if (fsWindow.showSaveFilePicker) {
        const handle = await fsWindow.showSaveFilePicker({ suggestedName, types: pickerTypes(filter) });
        await writeHandle(handle, text);
        return { name: handle.name, handle } satisfies SavedFile;
      }
    } catch (error) {
      if (isAbort(error)) return null;
      throw error;
    }
    download(suggestedName, text);
    return { name: suggestedName };
  },

  async saveExport({ suggestedName, content, filter }) {
    if (fsWindow.showSaveFilePicker) {
      try {
        const handle = await fsWindow.showSaveFilePicker({ suggestedName, types: pickerTypes(filter) });
        await writeHandle(handle, content);
        return true;
      } catch (error) {
        if (isAbort(error)) return false;
        throw error;
      }
    }
    download(suggestedName, content);
    return true;
  },

  async confirm(message) {
    return window.confirm(message);
  },
};
