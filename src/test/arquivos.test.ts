// @vitest-environment node
import { describe, expect, it } from "vitest";
import { paraXLSX } from "@/lib/exportar";
import { gerarPDF } from "@/lib/pdf";
import { montarPlanilhas } from "@/lib/planilhas";
import { dreDoMes } from "@/lib/relatorios";

const vendas = [{ data: "2026-11-01", produto: "Vela", categoria: "Físico", qtd: 2, preco: 30, custo: 10, cliente: "Ana" }];
const despesas = [{ data: "2026-11-02", descricao: "Aluguel", tipo: "Aluguel", valor: 15 }];

describe("arquivos gerados", () => {
  it("Excel abre com uma aba por parte do painel e os valores certos", async () => {
    const planilhas = montarPlanilhas({
      nomeConta: () => "Banco", vendas, despesas, transf: [], saldos: [{ nome: "Banco", tipo: "Banco", inicial: 0, entrou: 60, saiu: 15, saldo: 45 }],
      receber: [], pagar: [], estoque: [], emprestimos: [], marketing: [], pedidos: [], contatos: [], dre: [dreDoMes(vendas, despesas, "2026-11")],
    });
    const blob = await paraXLSX(planilhas);
    const buf = Buffer.from(await blob.arrayBuffer());
    expect(buf.subarray(0, 2).toString()).toBe("PK"); // .xlsx is a zip file
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(planilhas.map((p) => p.nome));
    const v = wb.getWorksheet("Vendas e receitas")!;
    expect(v.getRow(1).getCell(1).value).toBe("Data");
    expect(v.getRow(2).getCell(4).value).toBe("Ana");
    expect(v.getRow(2).getCell(8).value).toBe(60);
    expect(wb.getWorksheet("DRE mensal")!.getRow(2).getCell(6).value).toBe(25); // 60 - 20 - 15
  });

  it("PDF é um arquivo PDF válido com o relatório", async () => {
    const blob = await gerarPDF({
      mes: "2026-11", geradoEm: "05/11/2026 10:00", usuario: "dono@empresa.com",
      dre: [dreDoMes(vendas, despesas, "2026-10"), dreDoMes(vendas, despesas, "2026-11")], anoAnterior: null,
      ranking: [{ produto: "Vela", categoria: "Físico", qtd: 2, receita: 60, lucro: 40, margem: 2 / 3 }],
      saldos: [{ nome: "Banco", saldo: 45 }], pagar: [{ descricao: "Luz", vencimento: "2026-11-10", valor: 90 }], receber: [],
    });
    const txt = Buffer.from(await blob.arrayBuffer()).toString("latin1");
    expect(txt.startsWith("%PDF-")).toBe(true);
    expect(txt.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(txt).toContain("Relat"); // title text is in the content stream
    expect(blob.size).toBeGreaterThan(3000);
  });
});
