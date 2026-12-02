/**
 * Output-display decoder EEPROM (the 7-segment driver on Ben's output module).
 *
 * Address layout (compatible with Ben Eater's display EEPROM):
 *   A0..A7  value from the output register
 *   A8..A9  digit: 0 = ones, 1 = tens, 2 = hundreds, 3 = sign
 *   A10     0 = unsigned, 1 = two's complement
 *
 * Segment byte: bit 6..0 = segments a b c d e f g (common cathode, 1 = lit).
 */

export interface DisplayOptions {
  /** Invert every byte (common-anode displays). Default false. */
  commonAnode?: boolean;
  /** Override the segment pattern for digits 0..9. */
  digits?: readonly number[];
  /** Pattern for the minus sign. Default segment g only. */
  minus?: number;
}

/** a b c d e f g -> bits 6..0 */
export const SEGMENT_DIGITS: readonly number[] = [0x7e, 0x30, 0x6d, 0x79, 0x33, 0x5b, 0x5f, 0x70, 0x7f, 0x7b];
export const SEGMENT_MINUS = 0x01;
export const SEGMENT_BLANK = 0x00;

export function buildDisplayEeprom(options: DisplayOptions = {}): Uint8Array {
  const digits = options.digits ?? SEGMENT_DIGITS;
  const minus = options.minus ?? SEGMENT_MINUS;
  const data = new Uint8Array(2048);
  const put = (address: number, pattern: number) => {
    data[address] = options.commonAnode ? ~pattern & 0xff : pattern;
  };
  for (let value = 0; value < 256; value++) {
    put(value, digits[value % 10] as number);
    put(256 + value, digits[Math.floor(value / 10) % 10] as number);
    put(512 + value, digits[Math.floor(value / 100) % 10] as number);
    put(768 + value, SEGMENT_BLANK);
    const signed = value >= 128 ? value - 256 : value;
    const magnitude = Math.abs(signed);
    put(1024 + value, digits[magnitude % 10] as number);
    put(1280 + value, digits[Math.floor(magnitude / 10) % 10] as number);
    put(1536 + value, digits[Math.floor(magnitude / 100) % 10] as number);
    put(1792 + value, signed < 0 ? minus : SEGMENT_BLANK);
  }
  return data;
}

/** The four segment patterns shown for a value (sign, hundreds, tens, ones). Used by the UI. */
export function displayDigits(value: number, signed: boolean): { sign: number; hundreds: number; tens: number; ones: number } {
  const v = value & 0xff;
  const n = signed && v >= 128 ? v - 256 : v;
  const m = Math.abs(n);
  return {
    sign: signed && n < 0 ? SEGMENT_MINUS : SEGMENT_BLANK,
    hundreds: SEGMENT_DIGITS[Math.floor(m / 100) % 10] as number,
    tens: SEGMENT_DIGITS[Math.floor(m / 10) % 10] as number,
    ones: SEGMENT_DIGITS[m % 10] as number,
  };
}
