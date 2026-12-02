/**
 * Everything the UI needs from the host. The web build and the Tauri desktop
 * build each implement this; nothing else in the UI may touch files or the OS.
 */
export interface FileFilter {
  name: string;
  /** Extensions without dots, e.g. ["asm", "s"]. */
  extensions: string[];
}

export interface OpenedFile {
  name: string;
  text: string;
  /** Desktop: absolute path. Web: undefined. */
  path?: string;
  /** Web: a FileSystemFileHandle when the browser supports it. */
  handle?: unknown;
}

export interface SavedFile {
  name: string;
  path?: string;
  handle?: unknown;
}

export interface Platform {
  kind: "web" | "desktop";
  /** Ask for a text file. Resolves null when cancelled. */
  openText(filter: FileFilter): Promise<OpenedFile | null>;
  /**
   * Save text. With `target` (from an earlier open/save) it writes in place;
   * otherwise it asks where to save. Resolves null when cancelled.
   */
  saveText(options: { suggestedName: string; text: string; filter: FileFilter; target?: SavedFile }): Promise<SavedFile | null>;
  /** Save an export (text or bytes), always asking where. Resolves false when cancelled. */
  saveExport(options: { suggestedName: string; content: string | Uint8Array; filter: FileFilter }): Promise<boolean>;
  /** Yes/no question (e.g. "discard unsaved changes?"). */
  confirm(message: string): Promise<boolean>;
}
