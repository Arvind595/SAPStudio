#!/usr/bin/env node
/**
 * sapasm: the SAPStudio command line.
 *
 * Everything here is a thin layer over the platform-free packages; the only
 * Node-specific code is reading arguments and files. Run `sapasm help`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  assemble,
  createBuiltinRegistry,
  DEFAULT_PROFILE_ID,
  type Diagnostic,
  disassemble,
  findProfileDirective,
  formatDiagnostic,
  formatListing,
  type MachineProfile,
  type ProfileRegistry,
  SAPSTUDIO_VERSION,
  toBin,
  toHex,
} from "@sapstudio/core";
import { EXPORTERS, getExporter, programSheet } from "@sapstudio/formats";
import {
  buildDisplayEeprom,
  buildEepromImages,
  diffProfiles,
  formatProfileDiff,
  generateArduinoSketch,
  lintMicrocode,
} from "@sapstudio/microcode";
import { Machine } from "@sapstudio/sim";

const HELP = `sapasm ${SAPSTUDIO_VERSION} - SAPStudio assembler, microcode compiler and simulator

Usage:
  sapasm build <file.asm> [-p profile] [-f format] [-o out]   Assemble a program
  sapasm run <file.asm|file.bin> [-p profile] [--max-cycles N] [--trace]
  sapasm disasm <file.bin> [-p profile] [--style ben|modern] [-o out]
  sapasm microcode [-p profile] [-f format] [-o out] [--lint]  Control-logic EEPROM image(s)
  sapasm display [-f format] [-o out] [--hex] [--common-anode]  Output-display EEPROM image
  sapasm check-profile <profile.json>                         Validate and lint a profile
  sapasm diff-profiles <a> <b>                                Compare two profiles (ids or .json files)
  sapasm profiles                                             List built-in profiles
  sapasm formats                                              List output formats

Options:
  -p, --profile <id|file.json>  Machine profile (default: .profile directive, else ${DEFAULT_PROFILE_ID})
  -f, --format <id>             Output format (see 'sapasm formats'); build also accepts
                                'listing' and 'sheet'; microcode/display also accept 'arduino'
  -o, --output <file>           Write to a file instead of standard output
  -q, --quiet                   Only print errors
  -h, --help                    Show this help
  -v, --version                 Show the version

Examples:
  sapasm build examples/multiply.asm -f listing
  sapasm build examples/multiply.asm -f logisim -o multiply.txt
  sapasm run examples/multiply.asm
  sapasm microcode -f arduino -o microcode.ino
`;

class UsageError extends Error {}

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      profile: { type: "string", short: "p" },
      format: { type: "string", short: "f" },
      output: { type: "string", short: "o" },
      style: { type: "string" },
      "max-cycles": { type: "string" },
      trace: { type: "boolean" },
      lint: { type: "boolean" },
      "common-anode": { type: "boolean" },
      hex: { type: "boolean" },
      quiet: { type: "boolean", short: "q" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (values.version) {
    console.log(SAPSTUDIO_VERSION);
    return 0;
  }
  const [command, ...args] = positionals;
  if (values.help || !command || command === "help") {
    console.log(HELP);
    return 0;
  }

  const registry = createBuiltinRegistry();
  const quiet = values.quiet ?? false;
  const log = (message: string) => {
    if (!quiet) console.error(message);
  };

  /** -p value, .profile directive, or default. -p may be a path to a JSON file. */
  const pickProfile = (source?: string): MachineProfile => {
    let id = values.profile ?? (source ? findProfileDirective(source) : undefined) ?? DEFAULT_PROFILE_ID;
    if (id.endsWith(".json")) id = loadProfileFile(registry, id);
    const result = registry.resolve(id);
    if (!result.profile) {
      printDiagnostics(result.diagnostics);
      throw new UsageError(`profile '${id}' cannot be used`);
    }
    return result.profile;
  };

  const write = (content: string | Uint8Array, output: string | undefined) => {
    if (output) {
      writeFileSync(output, content);
      log(`wrote ${output}`);
    } else if (typeof content === "string") {
      process.stdout.write(content);
    } else {
      throw new UsageError("this format is binary: give an output file with -o");
    }
  };

  switch (command) {
    case "build":
    case "assemble": {
      const file = requireFile(args[0], "build needs a source file");
      const source = readFileSync(file, "utf8");
      const profile = pickProfile(source);
      const result = assemble(source, profile, {
        file: basename(file),
        knownProfile: (id) => registry.has(id),
        resolveInclude: (path, from) => {
          const base = from === basename(file) ? dirname(file) : dirname(resolve(dirname(file), from));
          const full = resolve(base, path);
          return existsSync(full) ? { file: path, text: readFileSync(full, "utf8") } : undefined;
        },
      });
      printDiagnostics(result.diagnostics, quiet);
      if (!result.ok) return 1;
      const format = values.format ?? (values.output ? formatFromExtension(values.output) : "binary");
      const comment = `${basename(file)} - assembled by SAPStudio ${SAPSTUDIO_VERSION} for ${profile.id}`;
      if (format === "listing") write(formatListing(result, profile), values.output);
      else if (format === "sheet") write(programSheet(result, profile, basename(file)), values.output);
      else {
        const exporter = getExporter(format);
        if (!exporter) throw new UsageError(`unknown format '${format}' (see 'sapasm formats')`);
        write(exporter.export({ name: "program", width: profile.word.bits, words: result.image }, { comment }), values.output);
      }
      log(`${basename(file)}: ${result.wordsUsed}/${profile.memory.size} words used (${profile.id})`);
      return 0;
    }

    case "run": {
      const file = requireFile(args[0], "run needs a .asm or .bin file");
      let image: ArrayLike<number>;
      let profile: MachineProfile;
      if (extname(file).toLowerCase() === ".bin") {
        profile = pickProfile();
        image = readFileSync(file);
      } else {
        const source = readFileSync(file, "utf8");
        profile = pickProfile(source);
        const result = assemble(source, profile, { file: basename(file), knownProfile: (id) => registry.has(id) });
        printDiagnostics(result.diagnostics, true);
        if (!result.ok) return 1;
        image = result.image;
      }
      const machine = new Machine(profile);
      machine.load(image);
      const maxCycles = Number(values["max-cycles"] ?? 10000);
      const trace = values.trace ?? false;
      if (trace) console.log("cycle step  PC  bus       signals");
      const result = machine.run({
        maxCycles,
        onTick: (t) => {
          if (trace) {
            const sig = t.signals.join(" ") || "-";
            console.log(
              `${String(t.cycle).padStart(5)} T${t.step}  ${toHex(t.instructionAddress, 2)}  ${toBin(t.bus, profile.word.bits)}  ${sig}${t.contention ? "  !! bus contention" : ""}`,
            );
          }
          if (t.output !== undefined && !trace) console.log(`OUT ${t.output}`);
          return false;
        },
      });
      log(`${result.reason} after ${result.cycles} cycles; A=${machine.state.a} B=${machine.state.b} OUT=${machine.state.out}`);
      return 0;
    }

    case "disasm": {
      const file = requireFile(args[0], "disasm needs a binary file");
      const profile = pickProfile();
      const style = values.style === "modern" ? "modern" : "ben";
      write(disassemble(readFileSync(file), profile, { style }), values.output);
      return 0;
    }

    case "microcode": {
      const profile = pickProfile();
      const lint = lintMicrocode(profile);
      if (values.lint) {
        printDiagnostics(lint, false);
        return lint.some((d) => d.severity === "error") ? 1 : 0;
      }
      printDiagnostics(
        lint.filter((d) => d.severity !== "info"),
        quiet,
      );
      const format = values.format ?? (values.output ? formatFromExtension(values.output) : "hex");
      const images = buildEepromImages(profile);
      for (const img of images) {
        const output = values.output && images.length > 1 ? suffixed(values.output, img.name) : values.output;
        if (format === "arduino") {
          write(
            generateArduinoSketch(img.data, {
              title: `SAPStudio ${img.name} for ${profile.name}`,
              notes: [img.description],
              generator: `SAPStudio ${SAPSTUDIO_VERSION}`,
            }),
            output,
          );
        } else {
          const exporter = getExporter(format);
          if (!exporter) throw new UsageError(`unknown format '${format}'`);
          write(exporter.export({ name: img.name, width: 8, words: img.data }, { comment: img.description }), output);
        }
      }
      return 0;
    }

    case "display": {
      const data = buildDisplayEeprom({ commonAnode: values["common-anode"] ?? false, layout: values.hex ? "hex" : "decimal" });
      const format = values.format ?? (values.output ? formatFromExtension(values.output) : "hex");
      if (format === "arduino") {
        write(
          generateArduinoSketch(data, { title: "SAPStudio output display decoder", generator: `SAPStudio ${SAPSTUDIO_VERSION}` }),
          values.output,
        );
      } else {
        const exporter = getExporter(format);
        if (!exporter) throw new UsageError(`unknown format '${format}'`);
        write(exporter.export({ name: "display", width: 8, words: data }), values.output);
      }
      return 0;
    }

    case "diff-profiles": {
      const [a, b] = args;
      if (!a || !b) throw new UsageError("diff-profiles needs two profiles (ids or .json files)");
      const resolveArg = (arg: string) => {
        const id = arg.endsWith(".json") ? loadProfileFile(registry, arg) : arg;
        const result = registry.resolve(id);
        if (!result.profile) {
          printDiagnostics(result.diagnostics);
          throw new UsageError(`profile '${id}' cannot be used`);
        }
        return result.profile;
      };
      const pa = resolveArg(a);
      const pb = resolveArg(b);
      const diff = diffProfiles(pa, pb);
      process.stdout.write(formatProfileDiff(diff, pa.id, pb.id));
      return 0;
    }

    case "check-profile": {
      const file = requireFile(args[0], "check-profile needs a profile JSON file");
      const id = loadProfileFile(registry, file);
      const result = registry.resolve(id);
      printDiagnostics(result.diagnostics, false);
      if (!result.profile) return 1;
      const lint = lintMicrocode(result.profile);
      printDiagnostics(lint, false);
      console.log(`${id}: ${lint.some((d) => d.severity === "error") ? "has microcode errors" : "OK"}`);
      return lint.some((d) => d.severity === "error") ? 1 : 0;
    }

    case "profiles":
      for (const p of registry.list()) console.log(`${p.id.padEnd(28)} ${p.name}`);
      return 0;

    case "formats":
      for (const e of EXPORTERS) console.log(`${e.id.padEnd(10)} ${e.label}`);
      console.log(`${"listing".padEnd(10)} Assembly listing (build only)`);
      console.log(`${"sheet".padEnd(10)} DIP-switch programming sheet, Markdown (build only)`);
      console.log(`${"arduino".padEnd(10)} Arduino EEPROM programmer sketch (microcode/display only)`);
      return 0;

    default:
      throw new UsageError(`unknown command '${command}' (see 'sapasm help')`);
  }
}

function requireFile(file: string | undefined, message: string): string {
  if (!file) throw new UsageError(message);
  if (!existsSync(file)) throw new UsageError(`file not found: ${file}`);
  return file;
}

function loadProfileFile(registry: ProfileRegistry, file: string): string {
  const raw: unknown = JSON.parse(readFileSync(requireFile(file, "profile file missing"), "utf8"));
  const added = registry.add(raw);
  if (!added.id) {
    printDiagnostics(added.diagnostics);
    throw new UsageError(`cannot load profile ${file}`);
  }
  return added.id;
}

function formatFromExtension(file: string): string {
  const ext = extname(file).toLowerCase().slice(1);
  const byExt: Record<string, string> = {
    lst: "listing",
    md: "sheet",
    ino: "arduino",
    h: "c-array",
    coe: "coe-bin",
    mem: "mem-bin",
  };
  return byExt[ext] ?? EXPORTERS.find((e) => e.extension === ext)?.id ?? "binary";
}

function suffixed(file: string, name: string): string {
  const ext = extname(file);
  return `${file.slice(0, file.length - ext.length)}-${name}${ext}`;
}

function printDiagnostics(diagnostics: readonly Diagnostic[], quiet = false) {
  for (const d of diagnostics) {
    if (quiet && d.severity !== "error") continue;
    console.error(formatDiagnostic(d));
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (error instanceof UsageError) {
    console.error(`sapasm: ${error.message}`);
    process.exitCode = 2;
  } else {
    throw error;
  }
}
