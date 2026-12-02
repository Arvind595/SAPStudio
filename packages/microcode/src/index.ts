/**
 * @sapstudio/microcode: turns a profile's microcode into control words,
 * lints it for hardware problems and builds EEPROM images and Arduino sketches.
 * No platform dependencies.
 */

export { generateArduinoSketch, type SketchOptions } from "./arduino.js";
export { diffProfiles, formatProfileDiff, type InstructionDifference, type ProfileDiff, type StepDifference } from "./diff.js";
export {
  buildDisplayEeprom,
  type DisplayMode,
  type DisplayOptions,
  displayDigits,
  SEGMENT_BLANK,
  SEGMENT_DIGITS,
  SEGMENT_HEX,
  SEGMENT_MINUS,
} from "./display.js";
export { buildEepromImages, type EepromImage } from "./eeprom.js";
export { lintMicrocode } from "./lint.js";
export {
  buildMicrocodeTable,
  controlWordOf,
  flagsIndexOf,
  flagValues,
  type MicrocodeTable,
  signalMasks,
  signalsIn,
  stepsFor,
} from "./table.js";
