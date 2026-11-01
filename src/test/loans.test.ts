import { describe, expect, it } from "vitest";
import { calcularEmprestimo, jurosRecebidos, movimentosEmprestimos, type Emprestimo } from "@/lib/loans";

const base: Emprestimo = { id: "1", pessoa: "Ana", valor: 1000, data: "2026-10-01", vencimento: "2026-10-31", juros: 5, multaDia: 1, conta: "banco", pagamentos: [] };
const contaDe = (c?: string) => c ?? "caixa";
const soma = (xs: { valor: number }[]) => xs.reduce((s, x) => s + x.valor, 0);

describe("empréstimos", () => {
  it("juros de 5% ao mês em 30 dias de prazo dão R$ 50", () => {
    const c = calcularEmprestimo(base, "2026-10-15");
    expect(c.prazo).toBe(30);
    expect(c.jurosPrazo).toBe(50);
    expect(c.total).toBe(1050);
    expect(c.status).toBe("Em dia");
  });
  it("2 dias de atraso a 1% ao dia somam R$ 20", () => {
    const c = calcularEmprestimo(base, "2026-11-02");
    expect(c.atraso).toBe(2);
    expect(c.jurosAtraso).toBe(20);
    expect(c.total).toBe(1070);
  });
  it("o valor emprestado sai da conta escolhida e não é lucro", () => {
    const m = movimentosEmprestimos([base], contaDe);
    expect(m).toEqual([expect.objectContaining({ conta: "banco", valor: -1000 })]);
    expect(jurosRecebidos([base])).toEqual([]);
  });
  it("pagamentos voltam à conta; só o que passa do principal conta como lucro", () => {
    const e = { ...base, pagamentos: [{ id: "a", data: "2026-10-20", valor: 600 }, { id: "b", data: "2026-10-31", valor: 450 }] };
    const m = movimentosEmprestimos([e], contaDe);
    const j = jurosRecebidos([e]);
    expect(soma(m)).toBe(0); // -1000 + 600 + 400 de principal
    expect(j).toHaveLength(1);
    expect(j[0]).toMatchObject({ preco: 50, custo: 0, conta: "banco", data: "2026-10-31" });
    expect(calcularEmprestimo(e, "2026-11-10").status).toBe("Quitado");
  });
});
