# Microcode editor

The **Microcode** tab shows the control-word table of the active machine and lets you change it. Changes take effect
immediately everywhere in SAPStudio: the assembler, the simulator, the listing and the EEPROM exports all run your
edited machine while you work, so you can try a change and watch it on the breadboard view straight away.

## Views

| View        | What it shows                                                                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Table**   | One row per step of every instruction, one column per control signal. Tick the flag boxes to see what runs in that flag state (JC and JZ change with C and Z). |
| **Timing**  | A logic-analyser style diagram of one instruction: clock, bus driver and a trace per signal. **Save SVG** exports it for documentation.                        |
| **Compare** | What differs between the current machine and any other profile, instruction by instruction and step by step.                                                   |

## Editing

1. Click **✎ Edit microcode**. Every cell becomes a switch.
2. Click a cell to turn that signal on or off in that step.
3. Hover a step label to **insert** an empty step there (later steps move down) or **delete** the step.
4. Use **✎** next to an instruction to change its mnemonic, opcode, operand kind, description, the flags it sets,
   and its conditional variants. **✕** deletes the instruction.
5. **+ Add instruction** creates a new instruction on a free opcode; then click its cells to give it microcode.

Things to know:

- **Fetch rows** (T0 and T1 on Ben's build, shaded) are shared by every instruction. Editing them in any instruction
  edits them for all.
- **Conditional variants** replace an instruction's steps in some flag states; that is how JC and JZ work. To edit a
  variant, tick the flag boxes so the variant is the one shown (the instruction cell then says "when C=1"), and edit
  the cells as usual.
- **Rows past the step limit** (T5 and later on Ben's build) are greyed: the step counter resets before they run.
- The linter checks every change. Rows with **bus contention** (two outputs on the bus) turn red, **floating bus**
  latches and jump-plus-count steps turn amber, and the problems are listed above the table.
- **Undo / Redo** cover every edit. **Revert** throws the edits away.
- If an edit makes the machine impossible to encode (for example too many steps for the EEPROM's step lines), the
  problem is listed and the IDE keeps running the last valid version until you fix it.

Unsaved edits survive reloading the app, but only on this computer and browser. Save them to keep them.

## Saving your machine

**Save as profile…** asks for an id and a name and stores your machine as a profile in the Machine menu. Only your
changes are stored: the file `extends` the profile you started from. For example, adding an `LDB` instruction to Ben's
build saves as:

```json
{
  "id": "sap1-ldb",
  "extends": "ben-eater-sap1",
  "name": "SAP-1 with LDB",
  "version": "1.0.0",
  "instructions": [{ "mnemonic": "LDB", "opcode": 9, "operand": "address", "steps": [["IO", "MI"], ["RO", "BI"]] }]
}
```

If the program open in the editor has a `.profile` line naming the old machine, SAPStudio offers to change it to the
new id so the program uses your machine.

**Export profile JSON** (at the bottom of the Table view) writes the profile document to a file. Use it to:

- keep the machine in your repository next to your programs,
- run it from the command line: `sapasm build prog.asm -p sap1-ldb.json`,
- check it: `sapasm check-profile sap1-ldb.json`,
- compare it: `sapasm diff-profiles ben-eater-sap1 sap1-ldb.json`,
- ship it with SAPStudio (see CONTRIBUTING.md, "Add a machine variant").

To edit a saved custom profile, select it in the Machine menu, edit, and save it under the same id to update it.

## Burning the result

The **Control EEPROM** buttons always export the microcode you are looking at, edited or not. Program the image (or
upload the Arduino sketch) exactly as for Ben's original microcode. The **Output display EEPROM** section also offers a
hex layout that shows the output register as two hex digits.

## Under the hood

- Editing operations: `packages/core/src/profile/edit.ts` (pure functions, each returns a new profile).
- Writing the smallest `extends` document: `packages/core/src/profile/variant.ts` (see ADR 0008).
- Comparing profiles: `packages/microcode/src/diff.ts`.
- The draft and its undo history: `apps/studio/src/lib/useDraftProfile.ts`.
