import { describe, expect, it } from "vitest";
import { projetarFluxo } from "@/lib/fluxo-caixa";

const base = { saldoAtual: 1000, hoje: "2026-11-05", dias: 30, receber: [], pagar: [], recorrentes: [], emprestimos: [] };

describe("fluxo de caixa previsto", () => {
  it("sem nada previsto, o saldo fica igual", () => {
    const f = projetarFluxo(base);
    expect(f.serie).toHaveLength(31);
    expect(f.saldoEm(30)).toBe(1000);
  });
  it("soma recebimentos e desconta contas na data certa", () => {
    const f = projetarFluxo({ ...base,
      receber: [{ cliente: "Ana", descricao: "Vela", vencimento: "2026-11-10", resta: 200 }],
      pagar: [{ id: "c", descricao: "Aluguel", valor: 1500, vencimento: "2026-11-15", tipo: "Aluguel" }] });
    expect(f.serie.find((p) => p.data === "2026-11-09")?.saldo).toBe(1000);
    expect(f.serie.find((p) => p.data === "2026-11-10")?.saldo).toBe(1200);
    expect(f.serie.find((p) => p.data === "2026-11-15")?.saldo).toBe(-300);
    expect(f.primeiroNegativo?.data).toBe("2026-11-15");
    expect(f.menor.saldo).toBe(-300);
  });
  it("atrasados entram hoje, marcados como atrasados", () => {
    const f = projetarFluxo({ ...base, pagar: [{ id: "c", descricao: "Luz", valor: 100, vencimento: "2026-10-20", tipo: "Outros" }] });
    expect(f.eventos[0]).toMatchObject({ data: "2026-11-05", atrasado: true, valor: -100 });
    expect(f.saldoEm(0)).toBe(900);
  });
  it("ignora contas pagas, o que está fora do horizonte e inclui recorrentes futuras", () => {
    const f = projetarFluxo({ ...base,
      pagar: [{ id: "a", descricao: "Paga", valor: 50, vencimento: "2026-11-08", tipo: "x", pagoEm: "2026-11-01" }, { id: "b", descricao: "Longe", valor: 50, vencimento: "2027-03-01", tipo: "x" }],
      recorrentes: [{ id: "r", descricao: "Internet", valor: 100, dia: 20, tipo: "x", inicio: "2026-11", ativo: true, gerados: ["2026-11"] }],
      emprestimos: [{ pessoa: "João", vencimento: "2026-11-25", resta: 300 }] });
    expect(f.eventos.map((e) => e.descricao)).toEqual(["Empréstimo · João"]);
    const f60 = projetarFluxo({ ...base, dias: 60, recorrentes: [{ id: "r", descricao: "Internet", valor: 100, dia: 20, tipo: "x", inicio: "2026-11", ativo: true, gerados: ["2026-11"] }] });
    expect(f60.eventos.map((e) => e.data)).toEqual(["2026-12-20"]);
    expect(f60.saldoEm(60)).toBe(900);
  });
});
