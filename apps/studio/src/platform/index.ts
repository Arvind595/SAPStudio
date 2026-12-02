/**
 * Picks the platform at startup. The Tauri implementation is loaded lazily so
 * the web build never pulls in desktop code paths it cannot use.
 */
import type { Platform } from "./types";
import { webPlatform } from "./web";

export type { FileFilter, OpenedFile, Platform, SavedFile } from "./types";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let platformPromise: Promise<Platform> | undefined;

export function getPlatform(): Promise<Platform> {
  platformPromise ??= isDesktop ? import("./tauri").then((m) => m.tauriPlatform) : Promise.resolve(webPlatform);
  return platformPromise;
}

export const ASM_FILTER = { name: "SAP assembly", extensions: ["asm", "s", "txt"] };
export const PROFILE_FILTER = { name: "SAPStudio profile", extensions: ["json"] };
