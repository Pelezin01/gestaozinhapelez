import { describe, expect, it } from "vitest";
import { criarCambio, criarCambioDireto } from "@/lib/exchange";
import { COMPRA } from "@/lib/financial-storage";
import { movimentosDeContas, resumoDeContas, saldoTotal } from "@/lib/account-balances";

let n = 0;
const id = () => String(++n);
const op = criarCambio({ data: "2026-10-31", dolares: 1000, compra: 5.42, venda: 5.52, contaEntrada: "banco", contaRepasse: "banco" }, id);

describe("operação de câmbio", () => {
  it("lucro é só o spread: 1000 × (5,52 − 5,42) = 100", () => {
    expect(op.spread).toBe(100);
    expect(op.venda.qtd * (op.venda.preco - op.venda.custo)).toBeCloseTo(100);
  });
  it("repasse é compra de mercadoria de R$ 5.420", () => {
    expect(op.despesa.tipo).toBe(COMPRA);
    expect(op.despesa.valor).toBe(5420);
  });
  it("a conta termina com só o spread", () => {
    const contas = [{ id: "banco", nome: "Banco", tipo: "Banco", inicial: 0 }];
    const movs = movimentosDeContas({ contas, vendas: [op.venda], despesas: [op.despesa], transf: [] });
    expect(saldoTotal(resumoDeContas(contas, movs, []))).toBeCloseTo(100);
  });
});

describe("câmbio direto ao fornecedor", () => {
  const d = criarCambioDireto({ data: "2026-10-31", dolares: 1000, compra: 5.32, venda: 5.42, conta: "banco" }, id);
  it("só o spread de R$ 100 entra na conta e no lucro", () => {
    expect(d.spread).toBe(100);
    const contas = [{ id: "banco", nome: "Banco", tipo: "Banco", inicial: 0 }];
    const movs = movimentosDeContas({ contas, vendas: [d.venda], despesas: [], transf: [] });
    expect(saldoTotal(resumoDeContas(contas, movs, []))).toBeCloseTo(100);
    expect(d.venda.qtd * (d.venda.preco - d.venda.custo)).toBeCloseTo(100);
  });
  it("guarda quantidade e cotações", () => {
    expect(d.venda.qtd).toBe(1000);
    expect(d.venda.obs).toContain("5,32");
    expect(d.venda.obs).toContain("5,42");
  });
});
