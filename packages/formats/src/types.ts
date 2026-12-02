/** Types shared by every exporter. */

/** A memory to export: program RAM, an EEPROM image, ... */
export interface MemoryImage {
  /** Used for symbol names and default file names, e.g. "program" or "microcode". */
  name: string;
  /** Bits per word (8 for SAP RAM and 28C16 EEPROMs). */
  width: number;
  words: ArrayLike<number>;
}

export interface ExportOptions {
  /** Header comment, where the format allows comments. */
  comment?: string;
  /** Words per text line, where it applies. */
  perLine?: number;
}

export interface Exporter {
  /** Stable id used by the CLI (`-f <id>`) and saved settings. */
  id: string;
  label: string;
  description: string;
  /** File extension without the dot. */
  extension: string;
  /** True when `export` returns bytes rather than text. */
  binary: boolean;
  /** Whether this format can hold words of the image's width. */
  supports(image: MemoryImage): boolean;
  export(image: MemoryImage, options?: ExportOptions): string | Uint8Array;
}

/** Hex digits for a word width. */
export const hexWidth = (bits: number) => Math.ceil(bits / 4);

/** Words as a plain number array. */
export const wordsOf = (image: MemoryImage): number[] => Array.from(image.words, (w) => w >>> 0);

/** Prefix each line of a comment. */
export function commentLines(comment: string | undefined, prefix: string): string {
  if (!comment) return "";
  return `${comment
    .split("\n")
    .map((l) => `${prefix}${l}`.trimEnd())
    .join("\n")}\n`;
}
