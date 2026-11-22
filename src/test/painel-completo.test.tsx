/**
 * Opens the whole dashboard with realistic saved data (no network) and walks through every tab,
 * so wiring mistakes between the tabs and the main page show up as test failures.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const tabela = () => {
  const r = { data: [] as unknown[], error: null };
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "order", "range", "limit", "eq", "insert", "delete", "update", "upsert", "single", "maybeSingle"]) chain[m] = () => chain;
  chain["then"] = (ok: (v: typeof r) => unknown) => Promise.resolve(r).then(ok);
  return chain;
};
const toasts = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => tabela(),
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
import { hojeLocal, somarDias } from "@/lib/formatar";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  window.confirm = () => true;
});

const hoje = hojeLocal(), mes = hoje.slice(0, 7);
function dadosSalvos() {
  localStorage.clear();
  localStorage.setItem("painel-exemplos-removidos-v1", "1");
  localStorage.setItem("painel-exemplos-removidos-v1-estoque", "1");
  localStorage.setItem("painel-compras-reclassificadas-v1", "1");
  localStorage.setItem("painel-contas-v1", JSON.stringify({ contas: [{ id: "banco", nome: "Banco PJ", tipo: "Banco", inicial: 1000 }, { id: "caixa", nome: "Caixa", tipo: "Caixa", inicial: 0 }], transf: [] }));
  localStorage.setItem("painel-financeiro-v1", JSON.stringify({
    vendas: [{ id: "v1", data: `${mes}-01`, produto: "Vela aromática", categoria: "Físico", qtd: 10, preco: 40, custo: 15, conta: "banco", cliente: "Ana" }],
    despesas: [{ id: "d1", data: `${mes}-02`, descricao: "Aluguel", tipo: "Aluguel", valor: 120, conta: "banco" }],
  }));
  localStorage.setItem("painel-estoque-receber-v1", JSON.stringify({
    estoque: [{ id: "p1", produto: "Vela aromática", qtd: 2, custo: 15, preco: 40, minimo: 5 }, { id: "p2", produto: "Difusor", qtd: 4, custo: 30, preco: 80, minimo: 1 }],
    receber: [{ id: "r1", cliente: "Bruno", descricao: "3 velas", valor: 120, vencimento: somarDias(hoje, -3), pagamentos: [] }],
  }));
  localStorage.setItem("painel-emprestimos-v1", JSON.stringify([{ id: "e1", pessoa: "Carla", valor: 200, data: somarDias(hoje, -10), vencimento: somarDias(hoje, 20), juros: 2, multaDia: 0, conta: "banco", pagamentos: [] }]));
  localStorage.setItem("painel-contas-pagar-v1", JSON.stringify([{ id: "c1", descricao: "Conta de luz", valor: 90, vencimento: somarDias(hoje, -1), tipo: "Outros", conta: "banco" }]));
  localStorage.setItem("painel-recorrentes-v1", JSON.stringify([{ id: "rc1", descricao: "Internet", valor: 100, dia: 28, tipo: "Ferramentas", inicio: mes, ativo: true, gerados: [] }]));
}

/** Menu buttons may end with a counter: "Contas a receber (1)" or "Contas a pagar1". */
const nomeAba = (aba: string) => (n: string) => n.replace(/\s*\(?\d+\)?$/, "").trim() === aba;
const ABAS = ["Saúde da empresa", "Movimentações", "Transações", "Contas", "Contas a pagar", "Contas a receber", "Fluxo de caixa", "Conciliação", "Produtos", "Pedidos", "Clientes e fornecedores", "Empréstimos", "Marketing digital", "Relatórios", "Categorias", "Dados e backup", "Painel"];

describe("painel completo", () => {
  it("abre com os dados salvos e todas as abas funcionam", async () => {
    dadosSalvos();
    const Painel = Route.options.component!;
    await act(async () => { render(<Painel />); await new Promise((r) => setTimeout(r, 50)); });

    // Painel: real numbers, alerts and the recurring bill created for this month.
    expect(screen.getAllByText("R$ 400,00").length).toBeGreaterThan(0);
    expect(screen.getByText("Avisos")).toBeTruthy();
    expect(screen.getByText(/conta\(s\) a pagar vencida/)).toBeTruthy();
    expect(screen.getByText(/produto\(s\) com estoque baixo/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("painel-contas-pagar-v1")!).some((c: { descricao: string }) => c.descricao === "Internet")).toBe(true);

    // Opening the panel (and the recurring bill created on load) shows no confirmation.
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(toasts.success).not.toHaveBeenCalled();
    expect(toasts.info).not.toHaveBeenCalled();

    const menu = screen.getByRole("navigation", { name: "Seções do painel" });
    for (const aba of ABAS) {
      await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba(aba) })); await new Promise((r) => setTimeout(r, 10)); });
      expect(screen.getAllByRole("heading", { level: 1, name: aba }).length).toBeGreaterThan(0);
    }

    // Selling a product takes it from stock; deleting the sale gives it back; restoring takes it again.
    const estoqueDe = (id: string) => (JSON.parse(localStorage.getItem("painel-estoque-receber-v1")!) as { estoque: { id: string; qtd: number }[] }).estoque.find((p) => p.id === id)!.qtd;
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Painel") })); });
    fireEvent.click(screen.getAllByRole("button", { name: /Nova transação/ })[0]!);
    fireEvent.change(screen.getByLabelText("Produto"), { target: { value: "p2" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Salvar transação" })); });
    expect(estoqueDe("p2")).toBe(3);
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Transações") })); });
    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: "Ver todas as transações" })); });
    const venda = screen.getByText("Difusor").closest("tr")!;
    await act(async () => { fireEvent.click(within(venda).getByRole("button", { name: "Excluir transação" })); });
    expect(estoqueDe("p2")).toBe(4);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(toasts.info).toHaveBeenLastCalledWith("Excluído", expect.objectContaining({ description: expect.stringContaining("Estoque de Difusor: 3 → 4") }));
    // "Desfazer" on the notification brings the sale back and takes the unit again.
    await act(async () => { (toasts.info.mock.calls.at(-1)![1] as { action: { onClick: () => void } }).action.onClick(); });
    expect(estoqueDe("p2")).toBe(3);
    expect(screen.getByText("Difusor")).toBeTruthy();

    // Profit distribution leaves the account but does not lower net profit; switching it to pró-labore does.
    const lucroNoPainel = () => screen.getByText("Lucro líquido").closest("div.rounded-xl")!.querySelector("p.font-display")!.textContent;
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Painel") })); });
    const lucroAntes = lucroNoPainel();
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Contas") })); });
    const retiradas = screen.getByRole("heading", { name: "Retiradas de sócios" }).closest("section")!;
    fireEvent.change(within(retiradas).getByLabelText("Tipo"), { target: { value: "distribuicao" } });
    fireEvent.change(within(retiradas).getByLabelText("Sócio"), { target: { value: "Gabriel" } });
    fireEvent.change(within(retiradas).getByLabelText("Valor (R$)"), { target: { value: "50" } });
    await act(async () => { fireEvent.click(within(retiradas).getByRole("button", { name: /Registrar retirada/ })); });
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Painel") })); });
    expect(lucroNoPainel()).toBe(lucroAntes);
    expect(screen.getByText(/Distribuído: R\$\s50,00 · Retido:/)).toBeTruthy();
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Contas") })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Mudar para pró-labore" })); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(toasts.success).toHaveBeenLastCalledWith("Retirada reclassificada", expect.anything());
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Painel") })); });
    expect(lucroNoPainel()).not.toBe(lucroAntes);
    expect(screen.queryByText(/Distribuído:/)).toBeNull();

    // Paying a bill becomes an expense; deleting it sends it to the trash and the history.
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Contas a pagar") })); });
    fireEvent.click(screen.getAllByRole("button", { name: "Pagar" })[0]!);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" })); });
    const fin = () => JSON.parse(localStorage.getItem("painel-financeiro-v1")!) as { despesas: { descricao: string; id: string }[] };
    expect(fin().despesas.some((d) => d.descricao === "Conta de luz")).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(toasts.success).toHaveBeenLastCalledWith("Pagamento registrado", expect.anything());

    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Transações") })); });
    await act(async () => { fireEvent.click(screen.getByRole("tab", { name: "Ver todas as transações" })); });
    const linha = screen.getByText("Conta de luz").closest("tr")!;
    await act(async () => { fireEvent.click(within(linha).getByRole("button", { name: "Excluir transação" })); });
    expect(fin().despesas.some((d) => d.descricao === "Conta de luz")).toBe(false);
    // ...and the bill it paid is open again.
    expect(JSON.parse(localStorage.getItem("painel-contas-pagar-v1")!).find((c: { id: string }) => c.id === "c1").pagoEm).toBeUndefined();
    const lixeira = JSON.parse(localStorage.getItem("painel-lixeira-v1")!);
    expect(lixeira.some((i: { descricao: string }) => i.descricao === "Conta de luz")).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    // Deleting shows "Excluído" with an undo button; it is tested for real below via the trash, so here we only check the message.
    const ultimo = toasts.info.mock.calls.at(-1)!;
    expect(ultimo[1]).toMatchObject({ action: { label: "Desfazer" } });

    // Restore from the trash.
    await act(async () => { fireEvent.click(within(menu).getByRole("button", { name: nomeAba("Dados e backup") })); });
    fireEvent.click(screen.getByRole("button", { name: /Lixeira/ }));
    const item = screen.getAllByText("Conta de luz").map((e) => e.closest("li")!).find((li) => li.textContent?.includes("Despesa"))!;
    await act(async () => { fireEvent.click(within(item).getByRole("button", { name: "Restaurar" })); });
    expect(fin().despesas.some((d) => d.descricao === "Conta de luz")).toBe(true);
    // The bill is paid again by the restored expense (no double payment).
    expect(JSON.parse(localStorage.getItem("painel-contas-pagar-v1")!).find((c: { id: string }) => c.id === "c1").pagoEm).toBe(hoje);
    const hist = JSON.parse(localStorage.getItem("painel-historico-v1")!) as { acao: string; descricao: string }[];
    expect(hist.filter((h) => h.descricao === "Conta de luz").map((h) => h.acao)).toEqual(expect.arrayContaining(["criou", "excluiu", "restaurou"]));
  }, 30000);
});
