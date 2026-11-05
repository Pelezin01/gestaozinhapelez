/**
 * Spreadsheet export. Sheets are built as plain rows first (easy to test), then written as
 * CSV (opens in Excel in Portuguese: ";" separator, comma decimals) or as a real .xlsx.
 */
export type Celula = string | number | null;
export type Planilha = { nome: string; colunas: string[]; linhas: Celula[][]; moeda?: number[] | undefined };

const csvCelula = (c: Celula) => {
  if (c === null) return "";
  const t = typeof c === "number" ? (Number.isFinite(c) ? String(Math.round(c * 100) / 100).replace(".", ",") : "") : c;
  return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** CSV with a BOM so Excel detects UTF-8 accents. */
export const paraCSV = (p: Planilha) => "\uFEFF" + [p.colunas, ...p.linhas].map((l) => l.map(csvCelula).join(";")).join("\r\n");

/** Excel sheet names: max 31 chars, no []:*?/\ */
export const nomeAba = (s: string) => s.replace(/[[\]:*?/\\]/g, " ").slice(0, 31);

export async function paraXLSX(planilhas: Planilha[]): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gastos & Lucros";
  wb.created = new Date();
  for (const p of planilhas) {
    const ws = wb.addWorksheet(nomeAba(p.nome), { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow(p.colunas).font = { bold: true };
    for (const l of p.linhas) ws.addRow(l.map((c) => (c === null ? "" : c)));
    p.colunas.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      const maior = Math.max(c.length, ...p.linhas.slice(0, 500).map((l) => String(l[i] ?? "").length));
      col.width = Math.min(50, Math.max(10, maior + 2));
      if (p.moeda?.includes(i)) col.numFmt = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
    });
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Starts a download of a Blob in the browser. */
export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
