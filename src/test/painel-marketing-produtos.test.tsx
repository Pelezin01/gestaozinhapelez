/** Painel and Saúde with marketing rows and a dollar account: quantities are sales, margin counts ads, cash is in reais. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const nuvem = vi.hoisted(() => ({
  lanc: [
    { id: "l1", data: "", produto: "Curso X", faturamento: 500, anuncios: 300, operacao: 50, obs: "Importado de a.xlsx ⟦contaAds=kast;ads=50;cot=6;vendas=10⟧", conta: "agp" },
    { id: "l2", data: "", produto: "Bump", faturamento: 100, anuncios: 0, operacao: 10, obs: "⟦vendas=4⟧", conta: "agp" },
  ] as Record<string, unknown>[],
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const tabela = (nome: string) => {
    const resposta = { data: nome === "mkt_lancamentos" ? nuvem.lanc : nome === "mkt_produtos" ? [{ nome: "Curso X" }, { nome: "Bump" }] : [], error: null };
    const chain: Record<string, unknown> = {};
    for (const m of ["select", "order", "range", "limit", "eq", "in", "delete", "update", "upsert", "insert", "maybeSingle", "single"]) chain[m] = () => chain;
    chain["then"] = (ok: (v: typeof resposta) => unknown) => Promise.resolve(resposta).then(ok);
    return chain;
  };
  return { supabase: { from: tabela, auth: { getUser: async () => ({ data: { user: { id: "u1", email: "dono@empresa.com" } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }), signOut: async () => ({}) } } };
});
vi.mock("@/hooks/usePurchaseOrders", () => {
  const mut = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
  return { usePurchaseOrders: () => ({ orders: [], isLoading: false, isSuccess: true, addOrder: mut, updateOrder: mut, updateStatus: mut, deleteOrder: mut }) };
});
vi.mock("@/lib/marketing-summary.functions", () => ({ gerarResumoSemanal: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@tanstack/react-router", async (orig) => ({ ...(await orig<object>()), useNavigate: () => vi.fn() }));

import { Route } from "@/routes/_authenticated/index";
import { hojeLocal } from "@/lib/formatar";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  window.scrollTo = () => {};
  for (const l of nuvem.lanc) l["data"] = hojeLocal();
});
const linha = (texto: string) => screen.getByText(texto, { selector: "td" }).closest("tr")!.textContent!.replace(/\s/g, " ");

describe("painel com marketing e conta em dólar", () => {
  it("quantidade = vendas, margem desconta anúncios e a Saúde soma o dólar em reais", async () => {
    localStorage.clear();
    for (const k of ["painel-exemplos-removidos-v1", "painel-exemplos-removidos-v1-estoque", "painel-compras-reclassificadas-v1"]) localStorage.setItem(k, "1");
    localStorage.setItem("painel-contas-v1", JSON.stringify({ contas: [
      { id: "agp", nome: "AGP PJ", tipo: "Banco", inicial: 1000 },
      { id: "kast", nome: "Kast", tipo: "Carteira Digital", inicial: 100, moeda: "USD", cotacao: 6 },
    ], transf: [] }));
    localStorage.setItem("painel-financeiro-v1", JSON.stringify({ vendas: [], despesas: [] }));
    const Painel = Route.options.component!;
    await act(async () => { render(<Painel />); await new Promise((r) => setTimeout(r, 120)); });

    // Painel: Curso X sold 10 (not "1 day"); ads and operation come out of its profit.
    const curso = linha("Curso X");
    expect(curso).toContain("10");
    expect(curso).toContain("R$ 350,00"); // anúncios 300 + operação 50
    expect(curso).toContain("R$ 150,00"); // 500 − 350
    expect(curso).toContain("30.0%");
    expect(linha("Bump")).toContain("4");

    // AGP 1000 + 600 − 60 = 1540; Kast US$ 100 − 50 = US$ 50 → R$ 300. Total R$ 1.840.
    expect(screen.getByText("Saldo total").closest("div.rounded-xl")!.textContent!.replace(/\s/g, " ")).toContain("R$ 1.840,00");
    const menu = screen.getByRole("navigation", { name: "Seções do painel" });
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: "Saúde da empresa" })); await new Promise((r) => setTimeout(r, 30)); });
    const caixa = screen.getAllByText("Caixa")[0]!.closest("div.rounded-xl")!.textContent!.replace(/\s/g, " ");
    expect(caixa).toContain("R$ 1.840,00");
  });
});
