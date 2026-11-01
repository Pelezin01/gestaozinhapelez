import { describe, expect, it } from "vitest";
import { calcularEmprestimo, type Emprestimo } from "@/lib/loans";

const base: Emprestimo = { id: "1", pessoa: "Ana", valor: 1000, data: "2026-10-01", vencimento: "2026-10-31", juros: 5, multaDia: 1, pago: 0 };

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
    expect(c.status).toBe("Atrasado");
  });
  it("valor pago abate do que resta e quitado zera atraso", () => {
    expect(calcularEmprestimo({ ...base, pago: 300 }, "2026-10-15").resta).toBe(750);
    const q = calcularEmprestimo({ ...base, quitado: true }, "2026-12-01");
    expect(q.atraso).toBe(0);
    expect(q.resta).toBe(0);
  });
});
