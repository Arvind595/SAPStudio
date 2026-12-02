/**
 * Example programs, bundled straight from the repository's examples/ folder,
 * so the IDE and the golden tests always use the same files.
 */
const files = import.meta.glob("../../../../examples/*.asm", { query: "?raw", import: "default", eager: true }) as Record<
  string,
  string
>;

export interface Example {
  file: string;
  title: string;
  source: string;
}

export const EXAMPLES: Example[] = Object.entries(files)
  .map(([path, source]) => {
    const file = path.split("/").pop() ?? path;
    const first = source.split("\n")[0] ?? "";
    const title = first.replace(/^;\s*/, "").split(" - ")[1] ?? file;
    return { file, title, source };
  })
  .sort((a, b) => a.file.localeCompare(b.file));

export const NEW_PROGRAM = `; New SAPStudio program
; Ben style:   0: LDA 14     (address: instruction)
; Modern style: labels, ORG, DB, EQU. Hover a mnemonic for its microcode.
        .profile ben-eater-sap1

start:  LDA  a
        ADD  b
        OUT
        HLT

        ORG  14
a:      DB   28
b:      DB   14
`;
