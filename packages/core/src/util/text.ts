/** Small formatting and string helpers used across packages. */

/** Binary string of `width` bits, grouped by `group` (0 = no grouping). toBin(30, 8) = "0001 1110". */
export function toBin(value: number, width: number, group = 4): string {
  const raw = (value >>> 0).toString(2).padStart(width, "0").slice(-width);
  if (group <= 0) return raw;
  const parts: string[] = [];
  for (let end = raw.length; end > 0; end -= group) parts.unshift(raw.slice(Math.max(0, end - group), end));
  return parts.join(" ");
}

/** Upper-case hex string of `digits` digits. toHex(30, 2) = "1E". */
export function toHex(value: number, digits: number): string {
  return (value >>> 0).toString(16).toUpperCase().padStart(digits, "0").slice(-digits);
}

/** Hex digits needed for values up to `max`. */
export function hexDigitsFor(max: number): number {
  return Math.max(1, Math.ceil(Math.log2(max + 1) / 4));
}

/** Two's-complement signed value of `value` in `bits` bits. */
export function toSigned(value: number, bits: number): number {
  const sign = 2 ** (bits - 1);
  return value >= sign ? value - 2 ** bits : value;
}

/** Levenshtein distance, for "did you mean" hints. */
export function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0] as number;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j] as number;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(above + 1, (prev[j - 1] as number) + 1, diagonal + cost);
      diagonal = above;
    }
  }
  return prev[b.length] as number;
}

/** Closest candidate within distance 2 (case-insensitive), or undefined. */
export function closest(word: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestDistance = 3;
  const w = word.toUpperCase();
  for (const c of candidates) {
    const d = editDistance(w, c.toUpperCase());
    if (d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}
