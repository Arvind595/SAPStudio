/**
 * Small wrapper over localStorage. Storage can be missing or throw (private
 * windows, sandboxed iframes), so every call is guarded and failures are ignored:
 * persistence here is a convenience, never required.
 */
const PREFIX = "sapstudio.";

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(PREFIX + key);
    return raw === null || raw === undefined ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore quota or availability errors.
  }
}
