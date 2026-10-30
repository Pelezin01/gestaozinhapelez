import { describe, expect, it } from "vitest";
import { criarRetirada, movimentoDespesa } from "@/lib/partner-withdrawals";

const dados = { id: "retirada-1", data: "2026-10-30", socio: "Ana", valor: 300, conta: "banco" };

describe("Retiradas de sócios", () => {
  it("registra a retirada como despesa operacional pro labore", () => {
    const despesa = criarRetirada(dados);
    expect(despesa.tipo).toBe("pro labore");
    expect(despesa.valor).toBe(300);
    expect(despesa.data).toBe("2026-10-30");
    expect(despesa.descricao).toBe("pro labore · Ana");
  });

  it("debita o valor apenas na conta escolhida", () => {
    const despesa = criarRetirada(dados);
    const movimento = movimentoDespesa(despesa, despesa.conta ?? "caixa");
    const saldo = (conta: string) => 1000 + (movimento.conta === conta ? movimento.valor : 0);
    expect(saldo("banco")).toBe(700);
    expect(saldo("caixa")).toBe(1000);
  });

  it("não aceita retiradas inválidas", () => {
    for (const valor of [0, -300, NaN, Infinity]) expect(() => criarRetirada({ ...dados, valor })).toThrow();
    expect(() => criarRetirada({ ...dados, conta: "" })).toThrow();
    expect(() => criarRetirada({ ...dados, socio: " " })).toThrow();
  });
});