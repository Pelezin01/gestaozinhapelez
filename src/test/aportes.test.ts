import { describe, expect, it } from "vitest";
import { carregarAportes, criarAporte, movimentosAportes } from "@/lib/aportes";
import { contaDaLista, movimentosDeContas, resumoDeContas, saldoTotal } from "@/lib/account-balances";
import { dreDoMes } from "@/lib/relatorios";

const contas = [
  { id: "nu", nome: "Nubank", tipo: "Banco", inicial: 100 },
  { id: "kast", nome: "Kast", tipo: "Carteira Digital", inicial: 0, moeda: "USD" as const, cotacao: 5 },
];
const de = (c?: string) => contaDaLista(contas, c);

describe("entradas de capital", () => {
  it("sobem o saldo da conta escolhida sem virar receita", () => {
    const a = criarAporte({ id: "1", data: "2026-11-10", tipo: "investimento", origem: "Sócio Ana", valor: 1000, conta: "nu" });
    const b = criarAporte({ id: "2", data: "2026-11-12", tipo: "alavancagem", origem: "Banco X", valor: 200, conta: "kast" });
    const movs = [...movimentosDeContas({ contas, vendas: [], despesas: [], transf: [] }), ...movimentosAportes([a, b], contas, de)];
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "nu")!.saldo).toBe(1100);
    expect(resumo.find((r) => r.conta.id === "kast")!.saldo).toBe(200);
    expect(saldoTotal(resumo)).toBe(100 + 1000 + 200 * 5);
    expect(dreDoMes([], [], "2026-11").receita).toBe(0);
  });

  it("recusa valor zero ou sem origem", () => {
    expect(() => criarAporte({ id: "1", data: "2026-11-10", tipo: "investimento", origem: " ", valor: 10, conta: "nu" })).toThrow();
    expect(() => criarAporte({ id: "1", data: "2026-11-10", tipo: "alavancagem", origem: "Banco", valor: 0, conta: "nu" })).toThrow();
  });

  it("carrega dados salvos com tolerância a lixo", () => {
    expect(carregarAportes(null)).toEqual([]);
    expect(carregarAportes("{")).toEqual([]);
    expect(carregarAportes(JSON.stringify([{ id: "x", data: "2026-01-01", tipo: "?", origem: "A", valor: "50", conta: "nu" }]))[0]).toMatchObject({ tipo: "investimento", valor: 50 });
  });
});
