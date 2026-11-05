import { describe, expect, it } from "vitest";
import { COMPRA } from "@/lib/financial-storage";
import { carregarMetas, dreDoMes, metaDoMes, pontoEquilibrio, produtosParados, progressoMeta, rankingProdutos, ultimosMeses, variacao } from "@/lib/relatorios";

const venda = (data: string, produto: string, qtd: number, preco: number, custo: number) => ({ data, produto, categoria: "Físico", qtd, preco, custo });
const desp = (data: string, tipo: string, valor: number) => ({ data, tipo, valor });

describe("DRE", () => {
  const vendas = [venda("2026-10-02", "Vela", 10, 30, 10), venda("2026-11-01", "Vela", 2, 30, 10)];
  const despesas = [desp("2026-10-05", "Aluguel", 100), desp("2026-10-06", COMPRA, 999), desp("2026-10-07", "Frete", 20)];
  it("calcula receita, custo, lucro bruto, despesas e líquido sem contar compra de estoque", () => {
    const d = dreDoMes(vendas, despesas, "2026-10");
    expect(d).toMatchObject({ receita: 300, cmv: 100, bruto: 200, despesas: 120, liquido: 80 });
    expect(d.porTipo).toEqual({ Aluguel: 100, Frete: 20 });
    expect(d.margem).toBeCloseTo(80 / 300);
  });
  it("mês sem receita tem margem vazia", () => expect(dreDoMes([], [], "2026-01").margem).toBeNull());
  it("distribuição de lucros não diminui o lucro: aparece como distribuído e o resto como retido", () => {
    const d = dreDoMes(vendas, [...despesas, desp("2026-10-20", "distribuição de lucros", 50), desp("2026-10-21", "pro labore", 30)], "2026-10");
    expect(d).toMatchObject({ despesas: 150, liquido: 50, distribuido: 50, retido: 0 });
    expect(d.porTipo).toEqual({ Aluguel: 100, Frete: 20, "pro labore": 30 });
  });
  it("meses em ordem e variação", () => {
    expect(ultimosMeses("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(variacao(150, 100)).toBeCloseTo(0.5);
    expect(variacao(-50, -100)).toBeCloseTo(0.5);
    expect(variacao(10, 0)).toBeNull();
  });
});

describe("metas", () => {
  it("meta do mês vence a padrão", () => {
    const m = carregarMetas(JSON.stringify({ padrao: { faturamento: 1000, lucro: 200 }, meses: { "2026-11": { faturamento: 5000 } } }));
    expect(metaDoMes(m, "2026-11")).toEqual({ faturamento: 5000, lucro: 200 });
    expect(metaDoMes(m, "2026-12")).toEqual({ faturamento: 1000, lucro: 200 });
    expect(carregarMetas("x")).toEqual({ padrao: {}, meses: {} });
  });
  it("progresso e ritmo diário necessário", () => {
    const p = progressoMeta(3000, 1000, "2026-11-21", "2026-11")!;
    expect(p.pct).toBeCloseTo(1 / 3);
    expect(p.falta).toBe(2000);
    expect(p.porDia).toBeCloseTo(200); // 10 dias: 21 a 30
    expect(progressoMeta(0, 10, "2026-11-01", "2026-11")).toBeNull();
    expect(progressoMeta(100, 150, "2026-11-01", "2026-10")?.atingida).toBe(true);
  });
});

describe("ranking e produtos parados", () => {
  const vendas = [venda("2026-11-01", "Vela", 5, 30, 10), venda("2026-11-02", "Sabonete", 20, 8, 6), venda("2026-11-03", "Vela", 1, 30, 10), venda("2026-08-01", "Difusor", 1, 50, 20)];
  it("agrupa por produto no período", () => {
    const r = rankingProdutos(vendas, "2026-11-01", "2026-11-30");
    expect(r.find((x) => x.produto === "Vela")).toMatchObject({ qtd: 6, receita: 180, lucro: 120 });
    expect(r.find((x) => x.produto === "Difusor")).toBeUndefined();
  });
  it("aponta produtos com estoque e sem venda recente", () => {
    const est = [{ id: "1", produto: "Vela", qtd: 5, custo: 10 }, { id: "2", produto: "Difusor", qtd: 2, custo: 20 }, { id: "3", produto: "Novo", qtd: 1, custo: 5 }, { id: "4", produto: "Zerado", qtd: 0, custo: 5 }];
    const p = produtosParados(est, vendas, "2026-11-05", 60);
    expect(p.map((x) => x.produto)).toEqual(["Difusor", "Novo"]);
    expect(p[0]).toMatchObject({ ultimaVenda: "2026-08-01", diasParado: 96, valorParado: 40 });
  });
});

describe("ponto de equilíbrio", () => {
  it("custo fixo dividido pela margem de contribuição", () => {
    const vendas = [venda("2026-10-10", "Vela", 100, 10, 4)]; // receita 1000, cmv 400
    const despesas = [desp("2026-10-05", "Aluguel", 300), desp("2026-10-06", "Frete", 100)];
    const r = pontoEquilibrio(vendas, despesas, "2026-11", { tiposFixos: ["Aluguel"], meses: 1 });
    expect(r.meses).toEqual(["2026-10"]);
    expect(r.custoFixo).toBe(300);
    expect(r.margemContribuicao).toBeCloseTo(0.5); // (1000 - 400 - 100) / 1000
    expect(r.pe).toBeCloseTo(600);
  });
  it("sem venda não há ponto de equilíbrio", () => {
    expect(pontoEquilibrio([], [desp("2026-10-05", "Aluguel", 300)], "2026-11", { tiposFixos: ["Aluguel"], meses: 3 }).pe).toBeNull();
  });
});
