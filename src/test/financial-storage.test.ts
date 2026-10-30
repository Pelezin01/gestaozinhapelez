import { describe, expect, it } from "vitest";
import { carregarFinanceiro } from "@/lib/financial-storage";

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
});