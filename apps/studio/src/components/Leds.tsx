/** LED rows and the 7-segment display used by the breadboard view. */

export type LedColor = "red" | "green" | "yellow" | "blue" | "white";

interface LedsProps {
  value: number;
  bits: number;
  color: LedColor;
  /** Optional colour for the low `splitAt` bits (e.g. IR operand in yellow). */
  lowColor?: LedColor;
  splitAt?: number;
  title?: string;
}

/** A row of LEDs, most significant bit on the left. */
export function Leds({ value, bits, color, lowColor, splitAt = 0, title }: LedsProps) {
  const leds = [];
  for (let bit = bits - 1; bit >= 0; bit--) {
    const on = Math.floor(value / 2 ** bit) % 2 === 1;
    const c = lowColor && bit < splitAt ? lowColor : color;
    leds.push(<span key={bit} className={`led led-${c}${on ? " on" : ""}`} title={`bit ${bit}`} />);
  }
  return (
    <span className="leds" title={title}>
      {leds}
    </span>
  );
}

export function Led({ on, color, label, title }: { on: boolean; color: LedColor; label?: string; title?: string }) {
  return (
    <span className="led-labeled" title={title}>
      <span className={`led led-${color}${on ? " on" : ""}`} />
      {label && <span className="led-label">{label}</span>}
    </span>
  );
}

/** Segment paths for a digit in a 20 x 34 box: a b c d e f g. */
const SEGMENTS: Array<[string, number]> = [
  ["M4 2 h12 l-2 3 h-8 z", 6], // a
  ["M17 3 l2 2 v11 l-2 1 l-2 -2 v-9 z", 5], // b
  ["M17 17 l2 1 v11 l-2 2 l-2 -3 v-9 z", 4], // c
  ["M4 32 h12 l-2 -3 h-8 z", 3], // d
  ["M3 17 l2 1 v9 l-2 3 l-2 -2 v-11 z", 2], // e
  ["M3 3 l2 2 v9 l-2 2 l-2 -1 v-11 z", 1], // f
  ["M4 17 l2 -1.5 h8 l2 1.5 l-2 1.5 h-8 z", 0], // g
];

/** One 7-segment digit; `pattern` bits 6..0 = segments a..g. */
export function SevenSegmentDigit({ pattern }: { pattern: number }) {
  return (
    <svg className="seg-digit" viewBox="0 0 20 34" role="img" aria-hidden="true">
      {SEGMENTS.map(([d, bit]) => (
        <path key={bit} d={d} className={(pattern >> bit) & 1 ? "seg on" : "seg"} />
      ))}
    </svg>
  );
}
