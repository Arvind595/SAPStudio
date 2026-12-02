import {
  binaryText,
  cArray,
  coeBinary,
  coeHex,
  csv,
  hexDump,
  intelHex,
  intelMif,
  logisim,
  memBinary,
  memHex,
  rawBinary,
} from "./exporters.js";
import type { Exporter, MemoryImage } from "./types.js";

/** All exporters, in the order menus show them. */
export const EXPORTERS: readonly Exporter[] = [
  binaryText,
  hexDump,
  rawBinary,
  intelHex,
  logisim,
  cArray,
  coeBinary,
  coeHex,
  memBinary,
  memHex,
  intelMif,
  csv,
];

export function getExporter(id: string): Exporter | undefined {
  return EXPORTERS.find((e) => e.id === id);
}

/** Exporters that can hold this image. */
export function exportersFor(image: MemoryImage): Exporter[] {
  return EXPORTERS.filter((e) => e.supports(image));
}
