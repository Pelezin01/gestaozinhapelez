/**
 * Whole dashboard with a real account (Catira 2) and a dollar account (Kast): clicks through every
 * currency feature the way the owner uses it and checks balances, P&L, alerts and what was saved.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const nuvem = vi.hoisted(() => ({ inserts: [] as { tabela: string; dados: unknown }[], n: 0 }));
const tabela = (nome: string) => {
  let resposta: { data: unknown; error: null } = { data: nome === "mkt_produtos" ? [{ nome: "Curso" }] : [], error: null };
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "order", "range", "limit", "eq", "delete", "update", "upsert", "maybeSingle"]) chain[m] = () => chain;
  chain["insert"] = (dados: unknown) => { nuvem.inserts.push({ tabela: nome, dados }); resposta = { data: { id: `m${++nuvem.n}` }, error: null }; return chain; };
  chain["single"] = () => chain;
  chain["then"] = (ok: (v: typeof resposta) => unknown) => Promise.resolve(resposta).then(ok);
  return chain;
};
const toasts = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => tabela(t),
    auth: {
      getUser: async () => ({ data: { user: { id: "u1", email: "dono@empresa.com" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({}),
    },
  },
}));
vi.mock("@/hooks/usePurchaseOrders", () => {
  const mut = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
  return { usePurchaseOrders: () => ({ orders: [], isLoading: false, isSuccess: true, addOrder: mut, updateOrder: mut, updateStatus: mut, deleteOrder: mut }) };
});
vi.mock("@/lib/marketing-summary.functions", () => ({ gerarResumoSemanal: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@tanstack/react-router", async (orig) => ({ ...(await orig<object>()), useNavigate: () => vi.fn() }));

import { Route } from "@/routes/_authenticated/index";
import { hojeLocal } from "@/lib/formatar";

const errosNoConsole: unknown[][] = [];
const consoleError = console.error;
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  window.confirm = () => true;
  window.alert = (m?: unknown) => { throw new Error(`alert inesperado: ${String(m)}`); };
  console.error = (...args: unknown[]) => { errosNoConsole.push(args); consoleError(...args); };
});
afterAll(() => { console.error = consoleError; });

const hoje = hojeLocal();
const espera = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const clicar = (el: Element) => act(async () => { fireEvent.click(el); await new Promise((r) => setTimeout(r, 10)); });
const nomeAba = (aba: string) => (n: string) => n.replace(/\s*\(?\d+\)?$/, "").trim() === aba;
const card = (titulo: string) => screen.getByRole("heading", { name: titulo }).parentElement!;
const cartaoConta = (nome: string) => screen.getByText(nome, { selector: "p" }).closest("div.rounded-xl") as HTMLElement;
const saldoDe = (nome: string) => cartaoConta(nome).querySelector("p.text-3xl")!.textContent!.replace(/\s/g, " ");
const salvo = <T,>(k: string) => JSON.parse(localStorage.getItem(k)!) as T;
type Fin = { despesas: { descricao: string; valor: number; valorMoeda?: number; conta?: string; tipo: string }[] };

function dadosSalvos() {
  localStorage.clear();
  localStorage.setItem("painel-exemplos-removidos-v1", "1");
  localStorage.setItem("painel-exemplos-removidos-v1-estoque", "1");
  localStorage.setItem("painel-compras-reclassificadas-v1", "1");
  localStorage.setItem("painel-contas-v1", JSON.stringify({ contas: [
    { id: "catira", nome: "Catira 2", tipo: "Banco", inicial: 5000 },
    { id: "kast", nome: "Kast (marketing)", tipo: "Carteira Digital", inicial: 0, moeda: "USD", cotacao: 5.5 },
  ], transf: [] }));
  localStorage.setItem("painel-financeiro-v1", JSON.stringify({ vendas: [], despesas: [] }));
}

describe("contas em dólar no painel inteiro", () => {
  it("transfere com taxa, gasta em dólar, lança anúncios, paga assinatura e avisa ROAS baixo", async () => {
    dadosSalvos();
    const Painel = Route.options.component!;
    await act(async () => { render(<Painel />); await new Promise((r) => setTimeout(r, 80)); });
    const menu = screen.getByRole("navigation", { name: "Seções do painel" });
    const ir = (aba: string) => clicar(within(menu).getByRole("button", { name: nomeAba(aba) }));

    /* 1. Contas: Kast em dólar e a cotação comercial do dia (API simulada: 5,80). */
    await ir("Contas");
    expect(saldoDe("Kast (marketing)")).toBe("US$ 0,00");
    expect(saldoDe("Catira 2")).toBe("R$ 5.000,00");
    expect(screen.getByText(/Dólar comercial:/).textContent).toContain("5,80");

    /* 2. Catira 2 → Kast: R$ 1.000 a 5,99 deveria dar US$ 166,94; chegaram US$ 166 → taxa de R$ 5,66. */
    const transf = card("Transferir entre contas");
    fireEvent.change(within(transf).getByLabelText("De"), { target: { value: "catira" } });
    fireEvent.change(within(transf).getByLabelText("Para"), { target: { value: "kast" } });
    fireEvent.change(within(transf).getByLabelText(/^Valor enviado/), { target: { value: "1000" } });
    const cot = within(transf).getByLabelText(/^Cotação/) as HTMLInputElement;
    expect(cot.value).toBe("5.5"); // sugere a cotação da conta
    fireEvent.change(cot, { target: { value: "5.99" } });
    const recebido = within(transf).getByLabelText(/^Valor recebido/) as HTMLInputElement;
    expect(recebido.value).toBe("166.94");
    fireEvent.change(recebido, { target: { value: "166" } });
    const taxa = within(transf).getByRole("checkbox");
    expect((taxa as HTMLInputElement).checked).toBe(true);
    expect(taxa.closest("label")!.textContent).toMatch(/R\$\s5,66/);
    await clicar(within(transf).getByRole("button", { name: "Transferir" }));

    expect(salvo<{ transf: unknown[] }>("painel-contas-v1").transf).toEqual([expect.objectContaining({ de: "catira", para: "kast", valor: 1000, valorDestino: 166, cotacao: 5.99 })]);
    expect(saldoDe("Catira 2")).toBe("R$ 4.000,00");
    expect(saldoDe("Kast (marketing)")).toBe("US$ 166,00");
    // Total: 4.000 + 166 × 5,99 = 4.994,34 (caiu exatamente a taxa).
    expect(screen.getByText(/Saldo consolidado:/).textContent!.replace(/\s/g, " ")).toContain("R$ 4.994,34");
    expect(cartaoConta("Kast (marketing)").textContent!.replace(/\s/g, " ")).toContain("No comercial de hoje (R$ 5,80): ≈ R$ 962,80");

    /* 3. Painel: a taxa entra como despesa; o saldo total bate com a aba Contas. */
    await ir("Painel");
    const kpi = (l: string) => screen.getByText(l, { selector: "span" }).closest("div.rounded-xl")!.querySelector("p.font-display")!.textContent!.replace(/\s/g, " ");
    expect(kpi("Despesas")).toBe("R$ 5,66");
    expect(kpi("Saldo total")).toBe("R$ 4.994,34");

    /* 4. Nova transação: despesa de US$ 10 paga pela Kast entra no resultado como R$ 59,90. */
    await clicar(screen.getAllByRole("button", { name: /Nova transação/ })[0]!);
    const modal = screen.getByRole("heading", { name: "Nova transação" }).closest("form")!;
    fireEvent.change(within(modal).getByLabelText("Tipo"), { target: { value: "despesa" } });
    fireEvent.change(within(modal).getByLabelText("Conta"), { target: { value: "kast" } });
    fireEvent.change(within(modal).getByLabelText("Descrição"), { target: { value: "Domínio" } });
    fireEvent.change(within(modal).getByLabelText("Valor (US$)"), { target: { value: "10" } });
    expect(modal.textContent!.replace(/\s/g, " ")).toContain("R$ 59,90");
    await clicar(within(modal).getByRole("button", { name: "Salvar transação" }));
    expect(salvo<Fin>("painel-financeiro-v1").despesas).toEqual([expect.objectContaining({ descricao: "Domínio", valor: 59.9, valorMoeda: 10, conta: "kast" })]);

    /* 5. Marketing: faturamento na Catira, anúncios de US$ 50 pela Kast, 3 vendas. */
    await ir("Marketing digital");
    const lanc = card("Lançamento do dia");
    fireEvent.change(within(lanc).getByLabelText("Faturamento entra na conta"), { target: { value: "catira" } });
    fireEvent.change(within(lanc).getByLabelText("Faturamento (R$)"), { target: { value: "600" } });
    fireEvent.change(within(lanc).getByLabelText("Vendas (qtd)"), { target: { value: "3" } });
    expect((within(lanc).getByLabelText("Anúncios pagos pela conta") as HTMLSelectElement).value).toBe("kast");
    fireEvent.change(within(lanc).getByLabelText("Anúncios (US$)"), { target: { value: "50" } });
    expect((within(lanc).getByLabelText(/^Cotação/) as HTMLInputElement).value).toBe("5.99");
    await clicar(within(lanc).getByRole("button", { name: "Registrar dia" }));
    expect(nuvem.inserts.at(-1)).toEqual({ tabela: "mkt_lancamentos", dados: expect.objectContaining({ faturamento: 600, anuncios: 299.5, conta: "catira", obs: "⟦contaAds=kast;ads=50;cot=5.99;vendas=3⟧" }) });
    expect(screen.getByText("Custo por venda").closest("div.rounded-xl")!.textContent!.replace(/\s/g, " ")).toContain("R$ 99,83");
    // ROAS 600 / 299,5 = 2,00x; meta 3 → alerta.
    const meta = screen.getByLabelText("ROAS mínimo para todos os produtos");
    fireEvent.change(meta, { target: { value: "3" } });
    await act(async () => { fireEvent.blur(meta); });
    expect(screen.getByText("ROAS abaixo da meta nos últimos 7 dias")).toBeTruthy();
    expect(salvo<{ roasMinimo: number }>("painel-mkt-metas-v1").roasMinimo).toBe(3);

    /* 6. Contas a pagar: assinatura recorrente de US$ 20, paga pela Kast. */
    await ir("Contas a pagar");
    await clicar(screen.getByRole("button", { name: "Nova recorrente" }));
    const dlg = screen.getByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Descrição"), { target: { value: "Ferramenta IA" } });
    fireEvent.change(within(dlg).getByLabelText("Moeda"), { target: { value: "USD" } });
    fireEvent.change(within(dlg).getByLabelText(/^Valor \(US\$\)/), { target: { value: "20" } });
    fireEvent.change(within(dlg).getByLabelText("Pagar pela conta"), { target: { value: "kast" } });
    await clicar(within(dlg).getByRole("button", { name: "Salvar" }));
    await espera(50);
    const conta = salvo<{ descricao: string; moeda?: string; valorMoeda?: number; valor: number }[]>("painel-contas-pagar-v1").find((c) => c.descricao === "Ferramenta IA");
    expect(conta).toMatchObject({ moeda: "USD", valorMoeda: 20, valor: 119.8 });
    const linha = screen.getAllByText("Ferramenta IA").map((e) => e.closest("tr")).find(Boolean)!;
    expect(linha.textContent!.replace(/\s/g, " ")).toContain("US$ 20,00");
    await clicar(within(linha).getByRole("button", { name: "Pagar" }));
    const pg = screen.getByRole("dialog");
    fireEvent.change(within(pg).getByLabelText("Saiu da conta"), { target: { value: "kast" } });
    expect(pg.textContent!.replace(/\s/g, " ")).toContain("Saem US$ 20,00 de Kast (marketing)");
    await clicar(within(pg).getByRole("button", { name: "Confirmar pagamento" }));
    expect(salvo<Fin>("painel-financeiro-v1").despesas).toContainEqual(expect.objectContaining({ descricao: "Ferramenta IA", valor: 119.8, valorMoeda: 20, conta: "kast" }));

    /* 7. Saldo da Kast: 166 − 10 (domínio) − 50 (anúncios) − 20 (assinatura) = US$ 86. */
    await ir("Contas");
    expect(saldoDe("Kast (marketing)")).toBe("US$ 86,00");
    expect(saldoDe("Catira 2")).toBe("R$ 4.600,00");

    /* 8. Painel: aviso de ROAS e fluxo de caixa abrem sem erro. */
    await ir("Painel");
    expect(screen.getByText(/produto\(s\) com ROAS abaixo da meta/)).toBeTruthy();
    await ir("Fluxo de caixa");
    await ir("Saúde da empresa");
    await ir("Relatórios");
    await ir("Movimentações");

    /* 9. Apagar a transferência leva a taxa junto. */
    await ir("Transações");
    await clicar(screen.getByRole("tab", { name: "Ver todas as transações" }));
    const tr = screen.getByText(/Catira 2 → Kast \(marketing\)/).closest("tr")!;
    await clicar(within(tr).getByRole("button", { name: "Excluir transação" }));
    expect(salvo<{ transf: unknown[] }>("painel-contas-v1").transf).toEqual([]);
    await ir("Painel");
    expect(kpi("Despesas")).not.toContain("5,66");
    expect(screen.queryByText("Taxa de câmbio")).toBeNull();

    await espera();
    expect(errosNoConsole).toEqual([]);
    expect(hoje).toBeTruthy();
  }, 60000);
});
