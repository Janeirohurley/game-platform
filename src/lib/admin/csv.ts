type Cell = string | number | null | undefined;

/** A cell starting like a formula is only text for the spreadsheet. */
function cell(value: Cell): string {
  if (typeof value === "number") return String(value);
  const text = value ?? "";
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

/** UTF-8 with its mark and « ; », as the French spreadsheets expect. */
export function toCsv(titles: string[], rows: Cell[][]): string {
  return `\uFEFF${[titles, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}

export const csvResponse = (name: string, titles: string[], rows: Cell[][]) =>
  new Response(toCsv(titles, rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
