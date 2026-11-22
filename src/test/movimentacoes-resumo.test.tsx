import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MovimentacoesTab } from "@/components/movimentacoes";
import { movimentacoes, resumoPorDia } from "@/lib/movements";

const vendas = [
  { id: "v1", data: "2026-11-20", produto: "ZapLens", qtd: 20, preco: 37.9, custo: 0 },
  { id: "v2", data: "2026-11-20", produto: "Tinder", qtd: 2, preco: 37.9, custo: 0 },
  { id: "v3", data: "2026-11-21", produto: "ZapLens", qtd: 1, preco: 100, custo: 0 },
];
const despesas = [
  { id: "d1", data: "2026-11-20", descricao: "Anúncios · ZapLens", tipo: "Anúncios (MKT)", valor: 658.32 },
  { id: "d2", data: "2026-11-20", descricao: "Operação · ZapLens", tipo: "Operação (MKT)", valor: 94.6 },
  { id: "d3", data: "2026-11-21", descricao: "Anúncios · ZapLens", tipo: "Anúncios (MKT)", valor: 150 },
];

describe("Movimentações por dia", () => {
  it("soma vendido, despesas e lucro de cada dia", () => {
    const [d21, d20] = resumoPorDia(movimentacoes(vendas, despesas));
    expect(d20).toMatchObject({ data: "2026-11-20", n: 4 });
    expect(d20!.vendido).toBeCloseTo(833.8, 2);
    expect(d20!.despesas).toBeCloseTo(752.92, 2);
    expect(d20!.lucro).toBeCloseTo(80.88, 2);
    expect(d21).toMatchObject({ data: "2026-11-21", n: 2, vendido: 100, despesas: 150, lucro: -50, margem: -0.5 });
  });

  it("abre no resumo por dia e mostra cada lançamento ao trocar de visão", () => {
    render(<MovimentacoesTab vendas={vendas} despesas={despesas} />);
    const linhas = () => screen.getAllByRole("row").map((r) => r.textContent!.replace(/\s/g, " "));
    expect(linhas().some((l) => l.startsWith("20/11/2026") && l.includes("R$ 833,80") && l.includes("R$ 752,92") && l.includes("R$ 80,88"))).toBe(true);
    expect(linhas().some((l) => l.startsWith("Total") && l.includes("R$ 30,88"))).toBe(true);
    expect(screen.queryByText(/Anúncios · ZapLens/)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Ver todas as movimentações" }));
    expect(screen.getAllByText(/Anúncios · ZapLens/).length).toBe(2);
  });
});
