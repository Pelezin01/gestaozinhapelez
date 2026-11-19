import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
const toasts = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));
import { SaudeTab } from "@/components/painel/saude";
import { hojeLocal, somarDias } from "@/lib/formatar";
import { COMPRA } from "@/lib/financial-storage";
import { LIMITES_PADRAO, type Limites } from "@/lib/saude";
import type { ResumoConta } from "@/lib/account-balances";

beforeAll(() => { globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });

const hoje = hojeLocal(), mes = hoje.slice(0, 7);
// Month: sold R$ 1.000 (cost R$ 400), paid R$ 300 rent and bought R$ 900 of stock. Profit 300, cash −200.
const vendas = [{ data: `${mes}-01`, produto: "Vela", categoria: "Físico", qtd: 20, preco: 50, custo: 20 }];
const despesas = [{ data: `${mes}-01`, tipo: "Aluguel", valor: 300 }, { data: `${mes}-01`, tipo: COMPRA, valor: 900 }];
const movimentos = [
  { id: "v1", conta: "b", data: `${mes}-01`, nome: "Vela", valor: 1000 },
  { id: "d1", conta: "b", data: `${mes}-01`, nome: "Aluguel", valor: -300 },
  { id: "d2", conta: "b", data: `${mes}-01`, nome: "Compra de estoque", valor: -900 },
];
const resumo: ResumoConta[] = [{ conta: { id: "b", nome: "Banco", tipo: "Banco", inicial: 2000 }, movimentos, entrou: 1000, saiu: 1200, saldo: 1800, saldoBRL: 1800, pendente: 0, nPendentes: 0 }];

function Tela({ onIr = () => {} }: { onIr?: (a: string) => void }) {
  const [limites, setLimites] = useState<Limites>({ ...LIMITES_PADRAO });
  return <SaudeTab resumo={resumo} vendas={vendas} despesas={despesas} receber={[{ cliente: "Bruno", vencimento: somarDias(hoje, -5), resta: 200 }]} emprestimosAReceber={0}
    estoque={[{ id: "p", produto: "Vela", qtd: 25, custo: 20 }]} pagar={[{ descricao: "Fornecedor", vencimento: somarDias(hoje, 10), valor: 100 }]} primeiroNegativo={null}
    limites={limites} setLimites={setLimites} onIr={onIr} />;
}

describe("Saúde da empresa", () => {
  it("mostra caixa, lucro e capital de giro com os números certos", () => {
    render(<Tela />);
    expect(screen.getAllByText("R$ 1.800,00").length).toBeGreaterThan(0); // caixa
    expect(screen.getAllByText("R$ 300,00").length).toBeGreaterThan(0); // lucro do mês
    // capital de giro = 1800 + 200 + 500 (estoque) − 100
    expect(screen.getAllByText("R$ 2.400,00").length).toBeGreaterThan(0);
    // preso na operação = 200 + 500 − 100; folga = 2400 − 600
    expect(screen.getAllByText("R$ 600,00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("R$ 1.800,00").length).toBeGreaterThan(1);
  });

  it("a ponte explica por que o caixa caiu apesar do lucro", () => {
    render(<Tela />);
    const ponte = screen.getByText("Para onde foi o lucro").parentElement!;
    expect(within(ponte).getByText("(+) Custo dos produtos vendidos")).toBeTruthy();
    expect(within(ponte).getByText("(−) Compras de estoque")).toBeTruthy();
    expect(within(ponte).getByText("-R$ 200,00")).toBeTruthy();
    expect(within(ponte).getByText(/Teve lucro, mas o caixa diminuiu/).textContent).toContain("compras de estoque");
    expect(within(ponte).queryByText(/Outros ajustes/)).toBeNull();
  });

  it("sugere ações e salvar limites muda os semáforos", () => {
    const onIr = vi.fn();
    render(<Tela onIr={onIr} />);
    fireEvent.click(screen.getByText(/Cobrar 1 cliente/));
    expect(onIr).toHaveBeenCalledWith("receber");
    expect(screen.queryByText("Caixa abaixo do mínimo que você definiu")).toBeNull();
    fireEvent.change(screen.getByLabelText("Reserva mínima de caixa (R$)"), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar limites/ }));
    expect(screen.getByText("Caixa abaixo do mínimo que você definiu")).toBeTruthy();
    // The save is confirmed on screen, so it never looks like the button did nothing.
    expect(toasts.success).toHaveBeenCalledWith("Limites salvos", expect.objectContaining({ description: expect.stringMatching(/5.000,00/) }));
    expect(screen.getAllByText("Crítico").length).toBeGreaterThan(0);
  });
});
