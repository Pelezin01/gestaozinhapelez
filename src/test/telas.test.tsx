import { describe, expect, it, vi, beforeAll } from "vitest";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { useState } from "react";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { resetPasswordForEmail: vi.fn(async () => ({ error: null })), getUser: vi.fn(async () => ({ data: { user: null } })), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })) } },
}));
vi.mock("@tanstack/react-router", async (orig) => ({ ...(await orig<object>()), useNavigate: () => vi.fn() }));

import { CatsCtx, ContasCtx, FormasCtx } from "@/components/painel/contextos";
import { ContasPagarTab } from "@/components/painel/contas-pagar";
import { FluxoTab } from "@/components/painel/fluxo";
import { ConciliacaoTab } from "@/components/painel/conciliacao";
import { RelatoriosTab } from "@/components/painel/relatorios";
import { ContatosTab } from "@/components/painel/contatos";
import { DadosTab } from "@/components/painel/dados";
import { Avisos, MetasDoMes } from "@/components/painel/avisos";
import { Modal } from "@/components/painel/nova-transacao";
import { useAuditoria, useObservar } from "@/hooks/useAuditoria";
import { hojeLocal, somarDias } from "@/lib/formatar";
import type { ContaPagar, Recorrente } from "@/lib/contas-pagar";
import type { Conciliados } from "@/lib/conciliacao";
import type { Contato } from "@/lib/contatos";
import type { Metas, ConfigPE } from "@/lib/relatorios";
import type { ResumoConta } from "@/lib/account-balances";

beforeAll(() => {
  // jsdom lacks these browser APIs used by charts and file inputs.
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as ArrayBuffer); r.readAsArrayBuffer(this); }); };
  if (!Blob.prototype.text) Blob.prototype.text = function () { return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsText(this); }); };
  window.confirm = () => true;
});

const hoje = hojeLocal();
const contas = [{ id: "banco", nome: "Banco", tipo: "Banco", inicial: 0 }, { id: "caixa", nome: "Caixa", tipo: "Caixa", inicial: 0 }];
const Provedores = ({ children }: { children: React.ReactNode }) => (
  <CatsCtx.Provider value={{ receitas: ["Físico", "Serviço"], despesas: ["Aluguel", "Frete", "Outros"] }}>
    <ContasCtx.Provider value={contas}><FormasCtx.Provider value={["Pix", "Dinheiro"]}>{children}</FormasCtx.Provider></ContasCtx.Provider>
  </CatsCtx.Provider>
);

describe("Contas a pagar", () => {
  function Tela({ onPagar }: { onPagar: (c: ContaPagar, d: string, conta: string, forma: string) => void }) {
    const [itens, setItens] = useState<ContaPagar[]>([{ id: "c1", descricao: "Conta de luz", valor: 250, vencimento: somarDias(hoje, -2), tipo: "Outros" }]);
    const [recs, setRecs] = useState<Recorrente[]>([]);
    return <Provedores><ContasPagarTab itens={itens} setItens={setItens} recorrentes={recs} setRecorrentes={setRecs} fornecedores={["Enel"]} onPagar={onPagar} onDesfazer={() => {}} /><p data-testid="n">{itens.length}/{recs.length}</p></Provedores>;
  }
  it("mostra vencidas, cadastra conta e recorrente e paga", () => {
    const onPagar = vi.fn();
    render(<Tela onPagar={onPagar} />);
    expect(screen.getAllByText("Vencida").length).toBeGreaterThan(0);
    fireEvent.change(screen.getAllByLabelText("Descrição")[0]!, { target: { value: "Internet" } });
    fireEvent.change(screen.getAllByLabelText("Valor (R$)")[0]!, { target: { value: "99.9" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(screen.getByTestId("n").textContent).toBe("2/0");
    fireEvent.change(screen.getAllByLabelText("Descrição")[0]!, { target: { value: "Aluguel" } });
    fireEvent.change(screen.getAllByLabelText("Valor (R$)")[0]!, { target: { value: "1200" } });
    fireEvent.click(screen.getByLabelText(/Repetir todo mês/));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(screen.getByTestId("n").textContent).toBe("2/1");
    fireEvent.click(screen.getAllByRole("button", { name: "Pagar" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }));
    expect(onPagar).toHaveBeenCalledWith(expect.objectContaining({ descricao: "Conta de luz" }), hoje, "banco", "Pix", undefined);
  });
});

describe("Fluxo de caixa", () => {
  it("avisa quando o caixa fica negativo", () => {
    render(<FluxoTab saldoAtual={100} receber={[]} recorrentes={[]} emprestimos={[]} pagar={[{ id: "a", descricao: "Aluguel", valor: 500, vencimento: somarDias(hoje, 5), tipo: "Aluguel" }]} />);
    expect(screen.getByRole("alert").textContent).toContain("fica negativo");
    expect(screen.getByText("Aluguel")).toBeTruthy();
  });
});

describe("Conciliação", () => {
  it("lê um extrato OFX e mostra o que falta lançar", async () => {
    const onLancar = vi.fn();
    const resumo: ResumoConta[] = [{ conta: contas[0]!, movimentos: [{ id: "v1", conta: "banco", data: "2026-11-03", nome: "Venda", valor: 150 }], entrou: 150, saiu: 0, saldo: 150, saldoBRL: 150, pendente: 0, nPendentes: 0 }];
    function Tela() { const [c, setC] = useState<Conciliados>({}); return <Provedores><ConciliacaoTab resumo={resumo} conciliados={c} setConciliados={setC} onLancar={onLancar} /></Provedores>; }
    const { container } = render(<Tela />);
    const ofx = "<OFX><STMTTRN><DTPOSTED>20261103<TRNAMT>150.00<FITID>1<MEMO>PIX</STMTTRN><STMTTRN><DTPOSTED>20261104<TRNAMT>-12.00<FITID>2<MEMO>TARIFA</STMTTRN></OFX>";
    const input = container.querySelector('input[type="file"]')!;
    await act(async () => { fireEvent.change(input, { target: { files: [new File([ofx], "extrato.ofx")] } }); await new Promise((r) => setTimeout(r, 50)); });
    expect(await screen.findByText("TARIFA")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lançar" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Confirmar" })[0]!);
    expect(onLancar).toHaveBeenCalledWith(expect.objectContaining({ valor: -12 }), "banco", "Aluguel");
    // The R$ 150 sale matches the PIX line; confirming saves the pair.
    expect(screen.getByText("Banco: 03/11/2026 · PIX")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Confirmar" }).at(-1)!);
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeTruthy();
  });
});

describe("Relatórios", () => {
  it("mostra DRE, metas, ranking e ponto de equilíbrio", () => {
    const mes = hoje.slice(0, 7);
    const vendas = [{ data: `${mes}-01`, produto: "Vela", categoria: "Físico", qtd: 10, preco: 30, custo: 10 }];
    const despesas = [{ data: `${mes}-02`, tipo: "Aluguel", valor: 50 }];
    function Tela() {
      const [metas, setMetas] = useState<Metas>({ padrao: {}, meses: {} });
      const [cfg, setCfg] = useState<ConfigPE>({ tiposFixos: ["Aluguel"], meses: 1 });
      return <RelatoriosTab vendas={vendas} despesas={despesas} estoque={[{ id: "1", produto: "Difusor", qtd: 3, custo: 20 }]} metas={metas} setMetas={setMetas} configPE={cfg} setConfigPE={setCfg} tiposDespesa={["Aluguel"]} extrasPDF={{ usuario: "", saldos: [], pagar: [], receber: [] }} />;
    }
    render(<Tela />);
    expect(screen.getAllByText("R$ 300,00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("R$ 150,00").length).toBeGreaterThan(0); // lucro líquido 300 - 100 - 50
    fireEvent.click(screen.getByRole("button", { name: "Metas" }));
    const padrao = screen.getByText("Meta padrão (todo mês)").parentElement!;
    fireEvent.change(within(padrao).getByLabelText("Faturamento (R$)"), { target: { value: "600" } });
    fireEvent.click(within(padrao).getByRole("button", { name: /Salvar meta padrão/ }));
    expect(screen.getAllByText(/R\$ 300,00 de R\$ 600,00/).length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Ranking de produtos" }));
    expect(screen.getAllByText("Vela").length).toBeGreaterThan(0);
    expect(screen.getByText("Difusor")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ponto de equilíbrio" }));
    expect(screen.getByText("Margem de contribuição")).toBeTruthy();
  });
});

describe("Clientes e fornecedores", () => {
  it("sugere nomes dos lançamentos e cadastra", () => {
    function Tela() { const [c, setC] = useState<Contato[]>([]); return <ContatosTab contatos={c} setContatos={setC} vendas={[{ id: "v", data: hoje, produto: "Vela", categoria: "Físico", qtd: 2, preco: 30, custo: 10, cliente: "Ana" }]} receber={[]} pagar={[]} pedidos={[{ id: "p", supplier: "Atacado Sul", order_date: hoje, total: 100, status: "pending" }]} />; }
    render(<Tela />);
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar todos" }));
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByText("Atacado Sul")).toBeTruthy();
    expect(screen.getByText("R$ 60,00")).toBeTruthy();
  });
});

describe("Dados e backup", () => {
  it("lista planilhas, lixeira e histórico", async () => {
    const onRestaurar = vi.fn();
    await act(async () => {
      render(<DadosTab usuario="eu@x.com" extras={() => ({})} planilhas={() => [{ nome: "Vendas", colunas: ["A"], linhas: [[1]] }]}
        lixeira={[{ id: "l", area: "vendas", item: { id: "v" }, descricao: "Vela ×1", valor: 30, excluidoEm: new Date().toISOString(), usuario: "eu@x.com" }]}
        historico={[{ id: "h", quando: new Date().toISOString(), usuario: "eu@x.com", acao: "editou", area: "estoque", itemId: "p", descricao: "Vela", detalhe: "estoque: 10 → 7" }]}
        onRestaurar={onRestaurar} onExcluirDeVez={() => {}} onEsvaziar={() => {}} />);
    });
    expect(screen.getByRole("button", { name: /Baixar backup/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Exportar planilhas/ }));
    expect(screen.getByRole("button", { name: /Baixar Excel/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Lixeira/ }));
    fireEvent.click(screen.getByRole("button", { name: "Restaurar" }));
    expect(onRestaurar).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Histórico/ }));
    expect(screen.getByText("estoque: 10 → 7")).toBeTruthy();
  });
});

describe("Avisos e metas no painel", () => {
  it("mostra avisos clicáveis e some quando não há nada", () => {
    const onIr = vi.fn();
    const { rerender } = render(<Avisos hoje={hoje} pagar={[{ id: "a", descricao: "Luz", vencimento: somarDias(hoje, -1), valor: 10 }]} receberVencidos={[]} estoqueBaixo={[{ id: "p", produto: "Vela", qtd: 1 }]} caixaNegativo={null} onIr={onIr} />);
    fireEvent.click(screen.getByText(/conta\(s\) a pagar vencida/));
    expect(onIr).toHaveBeenCalledWith("pagar");
    rerender(<Avisos hoje={hoje} pagar={[]} receberVencidos={[]} estoqueBaixo={[]} caixaNegativo={null} onIr={onIr} />);
    expect(screen.queryByText("Avisos")).toBeNull();
    render(<MetasDoMes faturamento={{ meta: 100, atual: 50, pct: 0.5, falta: 50, porDia: 5, atingida: false }} lucro={null} onIr={() => {}} />);
    expect(screen.getByText("Metas do mês")).toBeTruthy();
  });
});

describe("Nova transação", () => {
  it("despesa a pagar vai para contas a pagar e receita guarda o cliente", () => {
    const onContaPagar = vi.fn(), onDespesa = vi.fn(), onVenda = vi.fn();
    const { container } = render(<Provedores><Modal onClose={() => {}} produtos={[]} estoque={[]} onVenda={onVenda} onDespesa={onDespesa} onTransf={() => {}} clientes={["Ana"]} fornecedores={[]} onContaPagar={onContaPagar} /></Provedores>);
    const form = container.querySelector("form")!;
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "despesa" } });
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "pagar" } });
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Boleto fornecedor" } });
    fireEvent.change(screen.getByLabelText("Valor (R$)"), { target: { value: "300" } });
    fireEvent.submit(form);
    expect(onContaPagar).toHaveBeenCalledWith(expect.objectContaining({ descricao: "Boleto fornecedor", valor: 300, vencimento: hoje }));
    expect(onDespesa).not.toHaveBeenCalled();
  });
  it("receita com cliente", () => {
    const onVenda = vi.fn();
    const { container } = render(<Provedores><Modal onClose={() => {}} produtos={[]} estoque={[]} onVenda={onVenda} onDespesa={() => {}} onTransf={() => {}} clientes={["Ana"]} onContaPagar={() => {}} /></Provedores>);
    fireEvent.change(screen.getByLabelText(/Cliente/), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("Valor total (R$)"), { target: { value: "50" } });
    fireEvent.submit(container.querySelector("form")!);
    expect(onVenda).toHaveBeenCalledWith(expect.objectContaining({ cliente: "Ana", preco: 50 }), undefined);
  });
});

describe("histórico e lixeira ligados às listas", () => {
  it("registra criação, edição, exclusão e restauração", () => {
    localStorage.clear();
    const { result } = renderHook(() => {
      const [lista, setLista] = useState([{ id: "a", produto: "Vela", qtd: 1, preco: 10, custo: 4, data: hoje, categoria: "Físico" }]);
      const aud = useAuditoria("eu@x.com");
      useObservar("vendas", lista, true, aud);
      return { lista, setLista, aud };
    });
    act(() => result.current.setLista((s) => [...s, { ...s[0]!, id: "b" }]));
    act(() => result.current.setLista((s) => s.map((x) => (x.id === "a" ? { ...x, qtd: 3 } : x))));
    act(() => result.current.setLista((s) => s.filter((x) => x.id !== "b")));
    expect(result.current.aud.historico.map((h) => h.acao)).toEqual(["excluiu", "editou", "criou"]);
    expect(result.current.aud.lixeira).toHaveLength(1);
    const item = result.current.aud.lixeira[0]!;
    act(() => { result.current.aud.tirarDaLixeira(item); result.current.setLista((s) => [...s, item.item as never]); });
    expect(result.current.aud.historico[0]?.acao).toBe("restaurou");
    expect(result.current.aud.lixeira).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem("painel-historico-v1") ?? "[]")).toHaveLength(4);
  });
});
