/** Assembled listing (address, binary, hex, source) and the symbol table. */
import { type AssemblyResult, hexDigitsFor, type MachineProfile, toBin, toHex } from "@sapstudio/core";

interface Props {
  result: AssemblyResult;
  profile: MachineProfile;
  fileName: string;
  currentAddress: number | null;
  onGotoLine(line: number): void;
}

export function ListingPanel({ result, profile, fileName, currentAddress, onGotoLine }: Props) {
  const ad = hexDigitsFor(profile.memory.size - 1);
  const wd = hexDigitsFor(2 ** profile.word.bits - 1);
  const rows = result.listing.filter((e) => e.words.length > 0 && e.file === fileName);
  return (
    <div className="panel-scroll">
      <table className="grid listing">
        <thead>
          <tr>
            <th>Addr</th>
            <th>Binary</th>
            <th>Hex</th>
            <th>Line</th>
            <th className="wide">Source</th>
          </tr>
        </thead>
        <tbody>
          {rows.flatMap((entry) =>
            entry.words.map((word, i) => {
              const address = (entry.address ?? 0) + i;
              return (
                <tr
                  key={`${entry.line}-${address}`}
                  className={address === currentAddress ? "current" : undefined}
                  onClick={() => onGotoLine(entry.line)}
                  title="Go to line"
                >
                  <td className="mono">{toHex(address, ad)}</td>
                  <td className="mono bits">{toBin(word, profile.word.bits)}</td>
                  <td className="mono">{toHex(word, wd)}</td>
                  <td className="mono muted">{i === 0 ? entry.line : ""}</td>
                  <td className="mono src">{i === 0 ? entry.source.trim() : ""}</td>
                </tr>
              );
            }),
          )}
        </tbody>
      </table>
      {rows.length === 0 && <p className="empty">Nothing assembled yet.</p>}

      {result.symbols.length > 0 && (
        <>
          <h3 className="panel-heading">Symbols</h3>
          <table className="grid">
            <thead>
              <tr>
                <th>Name</th>
                <th>Value</th>
                <th>Hex</th>
                <th>Kind</th>
                <th>Uses</th>
              </tr>
            </thead>
            <tbody>
              {[...result.symbols]
                .sort((a, b) => a.value - b.value)
                .map((s) => (
                  <tr key={s.name} onClick={() => onGotoLine(s.line)} title="Go to definition">
                    <td className="mono">{s.name}</td>
                    <td className="mono">{s.value}</td>
                    <td className="mono">{toHex(s.value, 2)}</td>
                    <td>{s.kind}</td>
                    <td>{s.references}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
