export type CsvLine = { line: number; cells: string[] };

/**
 * Reads CSV text. Excel in Indonesia separates with semicolons, because a comma marks decimals there,
 * so the separator also tells how numbers are written. Null = a quote was opened and never closed.
 */
export function parseCsv(text: string): { separator: "," | ";"; lines: CsvLine[] } | null {
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const header = input.slice(0, input.indexOf("\n") < 0 ? undefined : input.indexOf("\n"));
  const separator = header.split(";").length > header.split(",").length ? ";" : ",";

  const lines: CsvLine[] = [];
  let cells: string[] = [];
  let cell = "";
  let isQuoted = false;
  let line = 1;
  let startedAt = 1;
  const endLine = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim())) lines.push({ line: startedAt, cells });
    cells = [];
    cell = "";
  };
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === "\n") line += 1;
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (input[i + 1] === '"') cell += input[++i];
      else isQuoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = "";
      isQuoted = true;
    } else if (char === separator) {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      endLine();
      startedAt = line;
    } else cell += char;
  }
  if (isQuoted) return null;
  endLine();
  return { separator, lines };
}
