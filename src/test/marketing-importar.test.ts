import { describe, expect, it } from "vitest";
import { acharCabecalho, chavesExistentes, detectarMapaMkt, lerPlanilha, montarLinhas } from "@/lib/marketing-importar";
import { lerCSV } from "@/lib/conciliacao";

const meta = `Relatório de anúncios
Dia;Nome da campanha;Valor usado (BRL);Compras;Valor de conversão da compra;Custo por compra;ROAS de resultados
2026-11-10;Curso X;100,50;3;450,00;33,50;4,48
2026-11-10;Curso X;49,50;1;150,00;49,50;3,03
2026-11-11;Ebook Y;80,00;2;194,00;40,00;2,43
;Total;230,00;6;794,00;;`;

describe("importar métricas de marketing", () => {
  it("reconhece um relatório do gerenciador de anúncios e soma as linhas do mesmo dia e produto", () => {
    const t = lerCSV(meta);
    const ini = acharCabecalho(t);
    expect(ini).toBe(1);
    const mapa = detectarMapaMkt(t[ini]!);
    expect(mapa).toMatchObject({ data: 0, produto: 1, anuncios: 2, vendas: 3, faturamento: 4, operacao: -1 });
    const r = montarLinhas(t, ini, mapa, { produtoFixo: "", dataFixa: "" });
    expect(r.ignoradas).toBe(1); // linha de total, sem data
    expect(r.linhas).toEqual([
      { chave: "2026-11-10|Curso X", data: "2026-11-10", produto: "Curso X", faturamento: 600, anuncios: 150, operacao: 0, vendas: 4, linhas: 2 },
      { chave: "2026-11-11|Ebook Y", data: "2026-11-11", produto: "Ebook Y", faturamento: 194, anuncios: 80, operacao: 0, vendas: 2, linhas: 1 },
    ]);
  });

  it("entende cabeçalhos em inglês e ignora colunas de lucro/ROAS", () => {
    const mapa = detectarMapaMkt(["Reporting starts", "Campaign name", "Amount spent (USD)", "Purchases", "Purchases conversion value", "Profit"]);
    expect(mapa).toMatchObject({ data: 0, produto: 1, anuncios: 2, vendas: 3, faturamento: 4 });
  });

  it("planilha própria sem produto: usa o produto escolhido; lucro do arquivo é ignorado", () => {
    const t = lerCSV("Data,Gastos com anúncios,Valor em vendas,Lucro,Operação\n10/11/2026,100,300,200,10\n11/11/2026,50,0,-50,0");
    const mapa = detectarMapaMkt(t[0]!);
    expect(mapa).toMatchObject({ data: 0, produto: -1, anuncios: 1, faturamento: 2, operacao: 4, vendas: -1 });
    const r = montarLinhas(t, 0, mapa, { produtoFixo: "Mentoria", dataFixa: "" });
    expect(r.linhas.map((l) => [l.data, l.produto, l.faturamento, l.anuncios, l.operacao])).toEqual([["2026-11-10", "Mentoria", 300, 100, 10], ["2026-11-11", "Mentoria", 0, 50, 0]]);
  });

  it("marca dias já lançados para não contar duas vezes", () => {
    const ch = chavesExistentes([{ data: "2026-11-10", produto: "Curso X" }]);
    expect(ch.has("2026-11-10|Curso X")).toBe(true);
    expect(ch.has("2026-11-11|Curso X")).toBe(false);
  });

  it("lê arquivos Excel (.xlsx) com datas e números", async () => {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Métricas");
    ws.addRow(["Data", "Produto", "Investimento", "Faturamento", "Vendas"]);
    ws.addRow([new Date(Date.UTC(2026, 10, 12)), "Curso X", 120.5, 480, 4]);
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const t = await lerPlanilha("metricas.xlsx", buf);
    const r = montarLinhas(t, 0, detectarMapaMkt(t[0]!), { produtoFixo: "", dataFixa: "" });
    expect(r.linhas[0]).toMatchObject({ data: "2026-11-12", produto: "Curso X", anuncios: 120.5, faturamento: 480, vendas: 4 });
  });

  it("recusa .xls antigo com uma mensagem clara", async () => {
    await expect(lerPlanilha("velho.xls", new ArrayBuffer(4))).rejects.toThrow(/xlsx ou \.csv/);
  });
});

describe("formatos reais de exportação", () => {
  it("lista de vendas da plataforma (cabeçalhos colados): só aprovadas, 1 venda por linha, taxa vira operação", () => {
    const t = [
      ["CódigoTransação", "DataVenda", "DataAprovação", "Status", "Produto", "ValorVenda", "ValorComissão", "ValorComissãoCoProdutor", "ValorComissãoAfiliado", "Status do envio"],
      ["A1", "19/11/2026 09:10:20", "19/11/2026 09:11:25", "Aprovado", "Curso X", "37,90", "33,91", "0,00", "0,00", ""],
      ["A2", "19/11/2026 08:55:57", "19/11/2026 08:57:15", "Aprovado", "Curso X", "37,90", "33,91", "0,00", "0,00", ""],
      ["A3", "19/11/2026 00:31:59", "", "Aguardando pagamento", "Curso X", "37,90", "33,91", "0,00", "0,00", ""],
    ];
    const mapa = detectarMapaMkt(t[0]!);
    expect(mapa).toMatchObject({ data: 2, status: 3, produto: 4, faturamento: 5, liquido: 6, anuncios: -1, vendas: -1 });
    const r = montarLinhas(t, 0, mapa, { produtoFixo: "", dataFixa: "" });
    expect(r.naoAprovadas).toBe(1);
    expect(r.linhas).toEqual([{ chave: "2026-11-19|Curso X", data: "2026-11-19", produto: "Curso X", faturamento: 75.8, anuncios: 0, operacao: 7.98, vendas: 2, linhas: 2 }]);
  });

  it("relatório diário do rastreador (UTMify): gastos, despesas, faturamento e vendas; dias zerados e N/A ignorados", () => {
    const t = [
      ["Data", "Dia", "Vendas", "CPA", "Gastos", "Despesas", "Faturamento", "Lucro", "ROAS", "Margem", "ROI", "Vendas Pendentes", "CPP"],
      ["01/11/2026", "Domingo", "0", "N/A", "R$ 0,00", "R$ 0,00", "R$ 0,00", "R$ 0,00", "N/A", "N/A", "N/A", "0", "N/A"],
      ["21/11/2026", "Sexta-feira", "35", "R$ 35,60", "R$ 1.245,88", "R$ 10,00", "R$ 1.100,75", "-R$ 155,13", "0,88", "-14%", "N/A", "2", "N/A"],
    ];
    const mapa = detectarMapaMkt(t[0]!);
    expect(mapa).toMatchObject({ data: 0, produto: -1, vendas: 2, anuncios: 4, operacao: 5, faturamento: 6, status: -1, liquido: -1 });
    const r = montarLinhas(t, 0, mapa, { produtoFixo: "Curso X", dataFixa: "" });
    expect(r.ignoradas).toBe(1);
    expect(r.linhas).toEqual([{ chave: "2026-11-21|Curso X", data: "2026-11-21", produto: "Curso X", faturamento: 1100.75, anuncios: 1245.88, operacao: 10, vendas: 35, linhas: 1 }]);
  });
});
