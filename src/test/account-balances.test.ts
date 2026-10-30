import { describe, expect, it } from "vitest";
import { contaDaLista, movimentosDeContas, resumoDeContas, saldoTotal } from "@/lib/account-balances";

const caixa = { id: "caixa", nome: "Caixa", tipo: "Caixa", inicial: 100 };
const banco = { id: "banco", nome: "Banco", tipo: "Banco", inicial: 0 };
const contas = [caixa, banco];

describe("saldo total das contas", () => {
  it("soma o saldo inicial de todas as contas quando não há lançamentos", () => {
    const resumo = resumoDeContas(contas, [], []);
    expect(saldoTotal(resumo)).toBe(100);
  });

  it("soma entrada menos saída de cada conta", () => {
    const movs = movimentosDeContas({
      contas,
      vendas: [{ id: "v1", data: "2026-10-01", produto: "Venda", qtd: 2, preco: 50, conta: "banco" }],
      despesas: [{ id: "d1", data: "2026-10-02", descricao: "Aluguel", tipo: "Aluguel", valor: 30, conta: "caixa" }],
      transf: [],
    });
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "banco")?.saldo).toBe(100);
    expect(resumo.find((r) => r.conta.id === "caixa")?.saldo).toBe(70);
    expect(saldoTotal(resumo)).toBe(170);
  });

  it("transferência muda o saldo das duas contas sem alterar o total", () => {
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [], transf: [{ id: "t1", data: "2026-10-03", de: "caixa", para: "banco", valor: 40 }] });
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "caixa")?.saldo).toBe(60);
    expect(resumo.find((r) => r.conta.id === "banco")?.saldo).toBe(40);
    expect(saldoTotal(resumo)).toBe(100);
  });

  it("não deixa um lançamento de conta removida sumir do total", () => {
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [{ id: "d1", data: "2026-10-02", descricao: "Frete", tipo: "Frete", valor: 25, conta: "sumiu" }], transf: [] });
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "caixa")?.saldo).toBe(75);
    expect(saldoTotal(resumo)).toBe(75);
  });

  it("fiado ainda não pago não entra no saldo, mas aparece como pendente", () => {
    const receber = [{ id: "r1", valor: 500, pagamentos: [{ valor: 120 }], conta: "banco" }];
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [], transf: [] });
    const resumo = resumoDeContas(contas, movs, receber);
    expect(saldoTotal(resumo)).toBe(100);
    expect(resumo.find((r) => r.conta.id === "banco")?.pendente).toBe(380);
    expect(resumo.find((r) => r.conta.id === "banco")?.nPendentes).toBe(1);
  });

  it("resolve a conta de um lançamento sem marca para a primeira conta", () => {
    expect(contaDaLista(contas, undefined)).toBe("caixa");
    expect(contaDaLista(contas, "banco")).toBe("banco");
  });
});
