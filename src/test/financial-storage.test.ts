import { describe, expect, it } from "vitest";
import { carregarFinanceiro, limparEstoqueExemplo } from "@/lib/financial-storage";

describe("Dados financeiros sem exemplos", () => {
  it("inicia sem vendas e despesas quando não existem dados salvos", () => {
    expect(carregarFinanceiro(null)).toEqual({ vendas: [], despesas: [] });
  });

  it("preserva lançamentos existentes mesmo com nomes e valores iguais aos antigos exemplos", () => {
    const dados = {
      vendas: [{ id: "real-1", produto: "Curso Online", qtd: 3, preco: 297, custo: 25, conta: "banco" }],
      despesas: [{ id: "real-2", descricao: "Aluguel escritório", valor: 1500 }, { id: "real-3", tipo: "pro labore", valor: 300, conta: "banco" }],
    };
    expect(carregarFinanceiro(JSON.stringify(dados))).toEqual(dados);
  });
  it("remove todos os exemplos confirmados e preserva lançamentos reais e pro labore", () => {
    const vendaReal = { produto: "Velas", conta: "banco" };
    const retirada = { descricao: "pro labore · Ana", conta: "banco", valor: 300 };
    const dados = {
      vendas: ["Venda de Dólar (USD)", "Curso Online", "E-book", "Fone Bluetooth", "Smartwatch", "Consultoria"].map((produto) => ({ produto })).concat([vendaReal]),
      despesas: ["Anúncios", "Aluguel escritório", "Softwares", "Impostos (Simples)"].map((descricao) => ({ descricao })).concat([retirada]),
    };
    expect(carregarFinanceiro(JSON.stringify(dados), true)).toEqual({ vendas: [vendaReal], despesas: [retirada] });
  });
  it("preserva registros com conta mesmo quando usam os nomes dos exemplos", () => {
    const dados = { vendas: [{ produto: "Curso Online", conta: "banco" }], despesas: [{ descricao: "Anúncios", conta: "banco" }] };
    expect(carregarFinanceiro(JSON.stringify(dados), true)).toEqual(dados);
  });
  it("remove estoque de exemplo e preserva produtos reais", () => {
    const real = { produto: "Vela", custo: 10, preco: 30 };
    expect(limparEstoqueExemplo([{ produto: "Fone Bluetooth", custo: 92, preco: 189 }, { produto: "Smartwatch", custo: 210, preco: 349 }, real])).toEqual([real]);
  });
});
import { COMPRA, reclassificarCompras } from "@/lib/financial-storage";
describe("reclassificar compras antigas", () => {
  it("marca compra de dólar e devolução como compra e preserva o resto", () => {
    const r = reclassificarCompras([
      { descricao: "Compra de dólar", tipo: "Outros", valor: 5637.22 },
      { descricao: "Devolucao skim", tipo: "Outros", valor: 515 },
      { descricao: "Aluguel", tipo: "Aluguel", valor: 100 },
    ]);
    expect(r.map((d) => d.tipo)).toEqual([COMPRA, COMPRA, "Aluguel"]);
    expect(r[0]?.valor).toBe(5637.22);
  });
});
