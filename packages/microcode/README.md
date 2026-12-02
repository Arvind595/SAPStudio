# @sapstudio/microcode

Turns a profile's microcode into control words and everything built from them. No platform dependencies.

- `buildMicrocodeTable(profile)`: control word for every (flags, opcode, step)
- `lintMicrocode(profile)`: bus contention, floating bus, step overrun, ... (codes M5xx)
- `buildEepromImages(profile)`: control EEPROM image(s) following `microcode.eeprom`
- `buildDisplayEeprom()`: 7-segment output decoder image
- `generateArduinoSketch(image, options)`: sketch that writes and verifies an EEPROM
- `diffProfiles(a, b)` / `formatProfileDiff`: what differs between two machines (IDE Compare view, `sapasm diff-profiles`)
