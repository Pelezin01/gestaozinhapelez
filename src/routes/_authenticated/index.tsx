import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { useTema } from "@/lib/theme";
import { gerarResumoSemanal } from "@/lib/marketing-summary.functions";
import { Button } from "@/components/ui/button";
import { criarRetirada, PRO_LABORE, type Despesa } from "@/lib/partner-withdrawals";
import { ProdutosTab } from "@/components/produtos";
import { TransacoesTab } from "@/components/transacoes";
import { MovimentacoesTab } from "@/components/movimentacoes";
import Pedidos from "@/components/pedidos/Pedidos";
import { usePurchaseOrders } from "@/hooks/usePurchaseOrders";
import { reconciliarEstoque } from "@/lib/order-stock";
import { criarCambio, criarCambioDireto } from "@/lib/exchange";
import { carregarFinanceiro, limparEstoqueExemplo, LIMPEZA_EXEMPLOS, COMPRA, RECLASSIFICA_COMPRAS, reclassificarCompras } from "@/lib/financial-storage";
import { FORMAS_KEY, FORMAS_PADRAO, carregarFormas } from "@/lib/payment-methods";
import { DatePeriodFilter } from "@/components/date-period-filter";
import { intervaloPeriodo, dentroPeriodo, type Periodo, type Intervalo } from "@/lib/date-period";
import { contaDaLista, movimentosDeContas, resumoDeContas, saldoTotal, type ResumoConta } from "@/lib/account-balances";
import { BotoesRelatoriosContas } from "@/components/contas-relatorios";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { TrendingUp, TrendingDown, Wallet, Percent, Plus, Trash2, X, LayoutDashboard, ArrowLeftRight, Repeat, Package, HandCoins, Megaphone, ShoppingCart, Tags, LogOut, Sun, Moon, Landmark } from "lucide-react";
import { BotaoOcultar, useOculto } from "@/lib/hide-values";
import { EmprestimosTab } from "@/components/emprestimos";
import { carregarEmprestimos, EMPRESTIMOS_KEY, jurosRecebidos, movimentosEmprestimos, type Emprestimo } from "@/lib/loans";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Painel Financeiro — Gastos e Lucros" },
      { name: "description", content: "Controle receitas, custos, despesas e margem de lucro por produto." },
      { property: "og:title", content: "Painel Financeiro — Gastos e Lucros" },
      { property: "og:description", content: "Controle receitas, custos, despesas e margem de lucro por produto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

type Categoria = string;
type Mkt = { id: string; data: string; produto: string; faturamento: number; anuncios: number; operacao: number; obs: string; conta: string };
type Conta = { id: string; nome: string; tipo: string; inicial: number };
type Transf = { id: string; data: string; de: string; para: string; valor: number };
const TIPOS_CONTA = ["Banco", "Caixa", "Carteira Digital", "Corretora", "Outro"];
const KEY4 = "painel-contas-v1";
const KEY5 = "painel-categorias-v1";
type Cats = { receitas: string[]; despesas: string[] };
const CatsCtx = createContext<Cats>({ receitas: [], despesas: [] });
const ContasCtx = createContext<Conta[]>([]);
function ContaSelect(props: { name?: string; value?: string; defaultValue?: string | undefined; onChange?: (v: string) => void; className?: string }) {
  const contas = useContext(ContasCtx);
  return <select name={props.name} value={props.value} defaultValue={props.defaultValue} onChange={(e) => props.onChange?.(e.target.value)} className={props.className ?? "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>;
}
const FormasCtx = createContext<string[]>([]);
function FormaSelect(props: { name?: string; value?: string; defaultValue?: string | undefined; onChange?: (v: string) => void; className?: string }) {
  const formas = useContext(FormasCtx);
  return <select name={props.name} value={props.value} defaultValue={props.defaultValue} onChange={(e) => props.onChange?.(e.target.value)} className={props.className ?? "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"}>{formas.map((f) => <option key={f}>{f}</option>)}</select>;
}
type Venda = { id: string; data: string; produto: string; categoria: Categoria; qtd: number; preco: number; custo: number; conta?: string | undefined; forma?: string | undefined; obs?: string | undefined; bruto?: number | undefined };
type Estoque = { id: string; produto: string; qtd: number; custo: number; preco: number; minimo?: number | undefined; sku?: string | undefined };
type Pagamento = { id: string; data: string; valor: number; conta?: string | undefined; forma?: string | undefined };
type Receber = { id: string; cliente: string; descricao: string; valor: number; vencimento: string; pagamentos: Pagamento[]; conta?: string | undefined; forma?: string | undefined;
  venda?: { produto: string; categoria: Categoria; qtd: number; preco: number; custo: number } };
const pagoDe = (r: Receber) => r.pagamentos.reduce((s, p) => s + p.valor, 0);
const restaDe = (r: Receber) => Math.max(0, r.valor - pagoDe(r));

const CATS: Categoria[] = ["Dólar", "Físico", "Digital", "Serviço", "Marketing Digital"];
// System categories used by automatic launches; they cannot be removed.
const CATS_FIXAS = ["Marketing Digital"];
const TIPOS_FIXOS = [COMPRA, PRO_LABORE, "Anúncios (MKT)", "Operação (MKT)"];
const TIPOS = [COMPRA, "Anúncios (MKT)", "Operação (MKT)", "Marketing", "Aluguel", "Salários", PRO_LABORE, "Ferramentas", "Impostos", "Frete", "Outros"];
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const hojeLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const uid = () => Math.random().toString(36).slice(2, 10);

const KEY = "painel-financeiro-v1";
const KEY3 = "painel-marketing-v1";
const KEY2 = "painel-estoque-receber-v1";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--muted-foreground)", "var(--primary)"];
const tip = { contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }, formatter: (v: unknown) => brl(Number(v)) };
// Tabs where launching a new entry makes sense; the others have their own forms.
const NOVA_ABA = new Set(["painel", "transacoes"]);

function Dashboard() {
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [ready, setReady] = useState(false);
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [personalizado, setPersonalizado] = useState<Intervalo>({ inicio: "", fim: "" });
  const [modal, setModal] = useState(false);
  const [aba, setAba] = useState<"painel" | "movimentacoes" | "transacoes" | "contas" | "estoque" | "receber" | "emprestimos" | "marketing" | "categorias" | "pedidos">("painel");
  const [cats, setCats] = useState<Cats>({ receitas: CATS, despesas: TIPOS });
  const [catsOk, setCatsOk] = useState(false);
  useEffect(() => { const r = localStorage.getItem(KEY5); if (r) setCats(JSON.parse(r)); setCatsOk(true); }, []);
  useEffect(() => { if (catsOk) localStorage.setItem(KEY5, JSON.stringify(cats)); }, [cats, catsOk]);
  const [mkt, setMkt] = useState<Mkt[]>([]);
  const [mktProds, setMktProds] = useState<string[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const navigate = useNavigate();
  const [mktErro, setMktErro] = useState("");
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data } = supabase.auth.onAuthStateChange((ev, sess) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "USER_UPDATED" || ev === "INITIAL_SESSION") setUser(sess?.user ?? null); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!user) { setMkt([]); setMktProds([]); return; }
    (async () => {
      const load = async () => {
        const [p, l] = await Promise.all([
          supabase.from("mkt_produtos").select("nome").order("created_at"),
          supabase.from("mkt_lancamentos").select("*").order("data", { ascending: false }).range(0, 4999),
        ]);
        if (p.error || l.error) { setMktErro("Não foi possível carregar os dados de marketing."); return null; }
        return { prods: p.data.map((x) => x.nome), lanc: l.data.map((x): Mkt => ({ id: x.id, data: x.data, produto: x.produto, faturamento: Number(x.faturamento), anuncios: Number(x.anuncios), operacao: Number(x.operacao), obs: x.obs, conta: x.conta })) };
      };
      let d = await load(); if (!d) return;
      // Import data saved in this browser before online sync existed (once, only into an empty account).
      const raw = localStorage.getItem(KEY3);
      if (raw && !d.prods.length && !d.lanc.length) {
        const old = JSON.parse(raw) as { mkt: Mkt[]; prods: string[] };
        const prods = [...new Set([...(old.prods ?? []), ...(old.mkt ?? []).map((m) => m.produto)])];
        if (prods.length) await supabase.from("mkt_produtos").insert(prods.map((nome) => ({ nome })));
        if (old.mkt?.length) await supabase.from("mkt_lancamentos").insert(old.mkt.map(({ id: _id, ...m }) => ({ ...m, conta: m.conta ?? "" })));
        d = await load(); if (!d) return;
      }
      if (raw) localStorage.removeItem(KEY3);
      setMktProds(d.prods); setMkt(d.lanc);
    })();
  }, [user]);
  const mktAcoes = {
    addLanc: async (m: Omit<Mkt, "id">) => {
      const { data, error } = await supabase.from("mkt_lancamentos").insert(m).select("id").single();
      if (error) { setMktErro("Não foi possível salvar o lançamento."); return; }
      setMkt((s) => [{ ...m, id: data.id }, ...s]);
    },
    delLanc: async (id: string) => {
      const { error } = await supabase.from("mkt_lancamentos").delete().eq("id", id);
      if (error) { setMktErro("Não foi possível excluir."); return; }
      setMkt((s) => s.filter((x) => x.id !== id));
    },
    addProd: async (nome: string) => {
      const { error } = await supabase.from("mkt_produtos").insert({ nome });
      if (error) { setMktErro("Não foi possível salvar o produto."); return; }
      setMktProds((s) => [...s, nome]);
    },
    delProd: async (nome: string) => {
      const { error } = await supabase.from("mkt_produtos").delete().eq("nome", nome);
      if (error) { setMktErro("Não foi possível remover."); return; }
      setMktProds((s) => s.filter((x) => x !== nome));
    },
  };
  const [contas, setContas] = useState<Conta[]>([]);
  const [transf, setTransf] = useState<Transf[]>([]);
  const [contasOk, setContasOk] = useState(false);
  useEffect(() => {
    const raw = localStorage.getItem(KEY4);
    if (raw) { const d = JSON.parse(raw); setContas(d.contas); setTransf(d.transf ?? []); }
    else setContas([{ id: "caixa", nome: "Caixa", tipo: "Caixa", inicial: 0 }]);
    setContasOk(true);
  }, []);
  useEffect(() => { if (contasOk) localStorage.setItem(KEY4, JSON.stringify({ contas, transf })); }, [contas, transf, contasOk]);
  const [emprestimos, setEmprestimos] = useState<Emprestimo[]>([]);
  const [empOk, setEmpOk] = useState(false);
  useEffect(() => { setEmprestimos(carregarEmprestimos(localStorage.getItem(EMPRESTIMOS_KEY))); setEmpOk(true); }, []);
  useEffect(() => { if (empOk) localStorage.setItem(EMPRESTIMOS_KEY, JSON.stringify(emprestimos)); }, [emprestimos, empOk]);
  const [formas, setFormas] = useState<string[]>(FORMAS_PADRAO);
  const [formasOk, setFormasOk] = useState(false);
  useEffect(() => { setFormas(carregarFormas(localStorage.getItem(FORMAS_KEY))); setFormasOk(true); }, []);
  useEffect(() => { if (formasOk) localStorage.setItem(FORMAS_KEY, JSON.stringify(formas)); }, [formas, formasOk]);
  const [estoque, setEstoque] = useState<Estoque[]>([]);
  const [receber, setReceber] = useState<Receber[]>([]);
  useEffect(() => {
    const raw = localStorage.getItem(KEY2);
    if (raw) { const d = JSON.parse(raw); const limpar = !localStorage.getItem(LIMPEZA_EXEMPLOS + "-estoque"); if (limpar) { localStorage.setItem(KEY2 + "-backup-antes-limpeza", raw); d.estoque = limparEstoqueExemplo<Estoque>(d.estoque); localStorage.setItem(KEY2, JSON.stringify(d)); localStorage.setItem(LIMPEZA_EXEMPLOS + "-estoque", "1"); } setEstoque(d.estoque); setReceber(d.receber.map((x: Receber & { pago?: boolean }) => ({ ...x, pagamentos: x.pagamentos ?? (x.pago ? [{ id: uid(), data: x.vencimento, valor: x.valor }] : []) }))); }
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEY2, JSON.stringify({ estoque, receber })); }, [estoque, receber, ready]);
  const { orders: pedidos, isSuccess: pedidosOk } = usePurchaseOrders();
  useEffect(() => {
    if (!ready || !pedidosOk) return;
    const K = "painel-pedidos-baixa-v1";
    const r = reconciliarEstoque(pedidos, estoque, JSON.parse(localStorage.getItem(K) || "{}"));
    if (!r) return;
    localStorage.setItem(K, JSON.stringify(r.aplicado));
    setEstoque(r.estoque);
  }, [pedidos, pedidosOk, ready, estoque]);

  useEffect(() => {
    const raw = localStorage.getItem(KEY);
    const limpar = !localStorage.getItem(LIMPEZA_EXEMPLOS);
    if (limpar && raw) localStorage.setItem(KEY + "-backup-antes-limpeza", raw);
    const d = carregarFinanceiro<Venda, Despesa>(raw, limpar);
    if (limpar) { localStorage.setItem(KEY, JSON.stringify(d)); localStorage.setItem(LIMPEZA_EXEMPLOS, "1"); }
    if (!localStorage.getItem(RECLASSIFICA_COMPRAS)) { const atual = localStorage.getItem(KEY); if (atual) localStorage.setItem(KEY + "-backup-antes-compras", atual); d.despesas = reclassificarCompras(d.despesas); localStorage.setItem(KEY, JSON.stringify(d)); localStorage.setItem(RECLASSIFICA_COMPRAS, "1"); }
    setVendas(d.vendas); setDespesas(d.despesas); setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEY, JSON.stringify({ vendas, despesas })); }, [vendas, despesas, ready]);

  const intervalo = intervaloPeriodo(periodo, new Date(), personalizado);
  const vendasRecebidas = useMemo(() => receber.flatMap((r) => r.pagamentos.map((p): Venda => {
    const f = r.valor ? p.valor / r.valor : 0;
    const v = r.venda;
    const conta = p.conta ?? r.conta;
    return v ? { id: p.id, data: p.data, produto: v.produto, categoria: v.categoria, qtd: v.qtd * f, preco: v.preco, custo: v.custo, conta, forma: p.forma ?? r.forma }
      : { id: p.id, data: p.data, produto: "Fiado: " + r.descricao, categoria: "Físico", qtd: 1, preco: p.valor, custo: 0, conta, forma: p.forma ?? r.forma };
  })), [receber]);
  const vendasMkt = mkt.filter((m) => m.faturamento > 0).map((m): Venda => ({ id: m.id, data: m.data, produto: m.produto, categoria: "Marketing Digital", qtd: 1, preco: m.faturamento, custo: 0, conta: m.conta }));
  const despMkt = mkt.flatMap((m): Despesa[] => [
    ...(m.anuncios ? [{ id: m.id + "a", data: m.data, descricao: `Anúncios · ${m.produto}`, tipo: "Anúncios (MKT)", valor: m.anuncios, conta: m.conta }] : []),
    ...(m.operacao ? [{ id: m.id + "o", data: m.data, descricao: `Operação · ${m.produto}`, tipo: "Operação (MKT)", valor: m.operacao, conta: m.conta }] : []),
  ]);
  const todasV: Venda[] = [...vendas, ...vendasRecebidas, ...vendasMkt, ...jurosRecebidos(emprestimos)];
  const todasD = [...despesas, ...despMkt];
  const V = todasV.filter((v) => dentroPeriodo(v.data, intervalo));
  const futuro = receber.filter((r) => restaDe(r) > 0);
  // Purchases leave the account but are already counted as product cost at sale time.
  const Dp = todasD.filter((d) => dentroPeriodo(d.data, intervalo));
  const D = Dp.filter((d) => d.tipo !== COMPRA);
  const resumoContas = resumoDeContas(contas, [...movimentosDeContas({ contas, vendas: todasV, despesas: todasD, transf }), ...movimentosEmprestimos(emprestimos, (c) => contaDaLista(contas, c))].sort((a, b) => b.data.localeCompare(a.data)), receber);
  const saldoContas = saldoTotal(resumoContas);

  const receita = V.reduce((s, v) => s + v.qtd * v.preco, 0);
  const cmv = V.reduce((s, v) => s + v.qtd * v.custo, 0);
  const desp = D.reduce((s, d) => s + d.valor, 0);
  const bruto = receita - cmv;
  const liquido = bruto - desp;

  const porMes = useMemo(() => {
    const m = new Map<string, { mes: string; Receita: number; Gastos: number; Lucro: number }>();
    const k = (d: string) => d.slice(0, 7);
    for (const v of V) { const e = m.get(k(v.data)) ?? { mes: k(v.data), Receita: 0, Gastos: 0, Lucro: 0 }; e.Receita += v.qtd * v.preco; e.Gastos += v.qtd * v.custo; m.set(k(v.data), e); }
    for (const d of D) { const e = m.get(k(d.data)) ?? { mes: k(d.data), Receita: 0, Gastos: 0, Lucro: 0 }; e.Gastos += d.valor; m.set(k(d.data), e); }
    return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes)).map((e) => ({ ...e, Lucro: e.Receita - e.Gastos, mes: MESES[Number(e.mes.slice(5)) - 1] + "/" + e.mes.slice(2, 4) }));
  }, [V, D]);

  const produtos = useMemo(() => {
    const m = new Map<string, { produto: string; categoria: Categoria; qtd: number; receita: number; custo: number }>();
    for (const v of V) { const e = m.get(v.produto) ?? { produto: v.produto, categoria: v.categoria, qtd: 0, receita: 0, custo: 0 }; e.qtd += v.qtd; e.receita += v.qtd * v.preco; e.custo += v.qtd * v.custo; m.set(v.produto, e); }
    return [...m.values()].map((p) => ({ ...p, lucro: p.receita - p.custo, margem: p.receita ? (p.receita - p.custo) / p.receita : 0 })).sort((a, b) => b.lucro - a.lucro);
  }, [V]);

  const porCat = [...new Set([...cats.receitas, ...produtos.map((p) => p.categoria)])].map((c) => ({ name: c, value: produtos.filter((p) => p.categoria === c).reduce((s, p) => s + p.lucro, 0) })).filter((c) => c.value > 0);
  const porTipo = [...new Set([...cats.despesas, ...D.map((d) => d.tipo)])].map((t) => ({ name: t, value: D.filter((d) => d.tipo === t).reduce((s, d) => s + d.valor, 0) })).filter((c) => c.value > 0);
  const recentes = [...V.map((v) => ({ id: v.id, data: v.data, nome: `${v.produto} ×${v.qtd}`, valor: v.qtd * v.preco, tipo: "venda" as const })),
    ...Dp.map((d) => ({ id: d.id, data: d.data, nome: d.descricao, valor: -d.valor, tipo: "despesa" as const }))].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 12);

  const { alternar } = useTema();
  const sair = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const secoes = [
    ["painel", "Painel", LayoutDashboard],
    ["movimentacoes", "Movimentações", Repeat],
    ["transacoes", "Transações", ArrowLeftRight],
    ["contas", "Contas", Wallet],
    ["estoque", "Produtos", Package],
    ["receber", "Contas a receber", HandCoins],
    ["emprestimos", "Empréstimos", Landmark],
    ["marketing", "Marketing digital", Megaphone],
    ["pedidos", "Pedidos", ShoppingCart],
    ["categorias", "Categorias", Tags],
  ] as const;

  return (
    <CatsCtx.Provider value={cats}><ContasCtx.Provider value={contas}><FormasCtx.Provider value={formas}>
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex flex-col md:flex-row">
        <aside className="shrink-0 border-b border-border bg-card/60 md:sticky md:top-0 md:flex md:h-screen md:w-56 md:flex-col md:border-b-0 md:border-r">
          <div className="hidden px-5 pb-2 pt-6 md:block">
            <p className="text-xs uppercase tracking-widest text-primary">Gestão financeira</p>
            <h1 className="font-display text-xl font-bold">Gastos & Lucros</h1>
          </div>
          <nav className="flex max-w-full gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col md:overflow-visible md:p-4">
            {secoes.map(([k, l, Icone]) => (
              <button key={k} onClick={() => setAba(k)} className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold ${aba === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                <Icone size={17} className="shrink-0" />
                {l}{k === "receber" && futuro.length ? ` (${futuro.length})` : ""}
              </button>
            ))}
          </nav>
          <div className="hidden p-4 md:block">
            <button onClick={alternar} aria-label="Alternar entre tema claro e escuro" className="mb-1 flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
              <Sun size={17} className="shrink-0 dark:hidden" />
              <Moon size={17} className="hidden shrink-0 dark:block" />
              <span className="dark:hidden">Tema escuro</span>
              <span className="hidden dark:inline">Tema claro</span>
            </button>
            <button onClick={sair} title={user?.email ?? ""} className="flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
              <LogOut size={17} className="shrink-0" />Sair
            </button>
          </div>
        </aside>
        <div className="mx-auto min-w-0 w-full max-w-[1600px] flex-1 px-4 py-8 md:px-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm uppercase tracking-widest text-primary md:hidden">Gestão financeira</p>
            <h1 className="truncate font-display text-3xl font-bold md:text-4xl">{secoes.find(([k]) => k === aba)?.[1] ?? "Painel"}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <DatePeriodFilter periodo={periodo} intervalo={intervalo} onChange={(p, custom) => { if (custom) setPersonalizado(custom); setPeriodo(p); }} />
            {NOVA_ABA.has(aba) && <button onClick={() => setModal(true)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={16} />Nova transação</button>}
            <button onClick={alternar} aria-label="Alternar entre tema claro e escuro" className="rounded-lg border border-input px-3 py-2 text-muted-foreground hover:text-foreground md:hidden"><Sun size={16} className="dark:hidden" /><Moon size={16} className="hidden dark:block" /></button>
            <button onClick={sair} className="rounded-lg border border-input px-3 py-2 text-sm text-muted-foreground hover:text-foreground md:hidden" title={user?.email ?? ""}>Sair</button>
          </div>
        </header>

        {aba === "movimentacoes" && <MovimentacoesTab vendas={V} despesas={D} />}
        {aba === "contas" && <ContasTab contas={contas} setContas={setContas} transf={transf} setTransf={setTransf} despesas={todasD} resumo={resumoContas} onRetirada={(d) => setDespesas((s) => [...s, d])} onExcluirRetirada={(id) => setDespesas((s) => s.filter((d) => d.id !== id))} />}
        {aba === "estoque" && <ProdutosTab itens={estoque} setItens={setEstoque} contas={contas} formas={formas} hoje={hojeLocal} compra={COMPRA} onCompra={(d) => setDespesas((x) => [d, ...x])} />}
        {aba === "transacoes" && <TransacoesTab vendas={vendas} recebidas={vendasRecebidas} vendasMkt={vendasMkt} despesas={despesas} despMkt={despMkt} transf={transf}
          contas={contas} contaPadrao={contas[0]?.id ?? ""} categorias={cats.receitas} tipos={cats.despesas} formas={formas} noPeriodo={(d) => dentroPeriodo(d, intervalo)}
          onEditVenda={(v) => setVendas((s) => s.map((x) => x.id === v.id ? v : x))} onDelVenda={(id) => setVendas((s) => s.filter((x) => x.id !== id))}
          onEditDespesa={(d) => setDespesas((s) => s.map((x) => x.id === d.id ? d : x))} onDelDespesa={(id) => setDespesas((s) => s.filter((x) => x.id !== id))}
          onDelTransf={(id) => setTransf((s) => s.filter((x) => x.id !== id))} />}
        {aba === "marketing" && <>
          {mktErro && <p className="mb-4 text-sm text-destructive">{mktErro}</p>}
          <MarketingTab itens={mkt} prods={mktProds} acoes={mktAcoes} />
        </>}
        {aba === "pedidos" && <Pedidos products={estoque.map((e) => ({ id: e.id, name: e.produto, cost_price: e.custo, price: e.preco }))} />}
        {aba === "categorias" && <CategoriasTab cats={cats} setCats={setCats} formas={formas} setFormas={setFormas} />}
        {aba === "receber" && <ReceberTab itens={receber} setItens={setReceber} />}
        {aba === "emprestimos" && <EmprestimosTab hoje={hojeLocal()} itens={emprestimos} setItens={setEmprestimos} contas={contas} />}
        {aba === "painel" && <>
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <Kpi ocultavel="painel:Saldo total" label="Saldo total" value={brl(saldoContas)} sub={`${contas.length} conta(s) · tudo que já entrou`} icon={<Wallet size={18} />} tone={saldoContas >= 0 ? "text-primary" : "text-destructive"} />
          <Kpi ocultavel="painel:Receita" label="Receita" value={brl(receita)} icon={<TrendingUp size={18} />} tone="text-primary" />
          <Kpi ocultavel="painel:Custo dos produtos" label="Custo dos produtos" value={brl(cmv)} icon={<TrendingDown size={18} />} tone="text-accent" />
          <Kpi ocultavel="painel:Despesas" label="Despesas" value={brl(desp)} icon={<TrendingDown size={18} />} tone="text-destructive" />
          <Kpi ocultavel="painel:Lucro líquido" label="Lucro líquido" value={brl(liquido)} icon={<Wallet size={18} />} tone={liquido >= 0 ? "text-primary" : "text-destructive"} />
          <Kpi ocultavel="painel:Margem líquida" label="Margem líquida" value={receita ? pct(liquido / receita) : "—"} sub={`Bruta: ${receita ? pct(bruto / receita) : "—"}`} icon={<Percent size={18} />} tone="text-chart-3" />
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          <Card title="Receita × Gastos × Lucro por mês" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={porMes}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="mes" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip {...tip} />
                <Area dataKey="Receita" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.15} />
                <Area dataKey="Gastos" stroke="var(--chart-4)" fill="var(--chart-4)" fillOpacity={0.12} />
                <Area dataKey="Lucro" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
          <Card title="Lucro bruto por categoria"><Donut data={porCat} /></Card>
        </section>

        <section className="mt-6 rounded-xl border border-dashed border-accent/60 bg-accent/5 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-accent">Recebimento futuro</h2>
            <span className="font-display text-2xl font-bold text-accent">{brl(futuro.reduce((s, r) => s + restaDe(r), 0))}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Valores no fiado ainda não pagos. Não entram no fechamento do mês — só contam conforme o cliente for pagando.</p>
          {futuro.length > 0 && <ul className="mt-3 grid gap-2 text-sm md:grid-cols-3">
            {futuro.slice(0, 6).map((r) => <li key={r.id} className="flex justify-between rounded-lg bg-card px-3 py-2"><span>{r.cliente}</span><span className="text-muted-foreground">{brl(restaDe(r))}</span></li>)}
          </ul>}
          <button onClick={() => setAba("receber")} className="mt-3 text-sm font-semibold text-accent underline">Ver contas a receber</button>
        </section>

        <section className="mt-6">
          <Card title="Margem de lucro por produto">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2">Produto</th><th>Categoria</th><th className="text-right">Qtd</th><th className="text-right">Receita</th><th className="text-right">Custo</th><th className="text-right">Lucro</th><th className="w-48 pl-6">Margem</th>
                  </tr>
                </thead>
                <tbody>
                  {produtos.map((p) => (
                    <tr key={p.produto} className="border-b border-border/50">
                      <td className="py-3 font-medium">{p.produto}</td>
                      <td><span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{p.categoria}</span></td>
                      <td className="text-right">{p.qtd.toLocaleString("pt-BR")}</td>
                      <td className="text-right">{brl(p.receita)}</td>
                      <td className="text-right text-muted-foreground">{brl(p.custo)}</td>
                      <td className={`text-right font-semibold ${p.lucro >= 0 ? "text-primary" : "text-destructive"}`}>{brl(p.lucro)}</td>
                      <td className="pl-6">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded-full bg-muted"><div className={`h-2 rounded-full ${p.margem < 0.1 ? "bg-destructive" : p.margem < 0.4 ? "bg-accent" : "bg-primary"}`} style={{ width: `${Math.max(0, Math.min(100, p.margem * 100))}%` }} /></div>
                          <span className="w-12 text-right text-xs">{pct(p.margem)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Verde ≥ 40% · Amarelo 10–40% · Vermelho &lt; 10%. Venda de dólar costuma ter margem baixa e alto volume.</p>
          </Card>
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          <Card title="Despesas por tipo"><Donut data={porTipo} /></Card>
          <Card title="Lucro por produto">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={produtos} layout="vertical" margin={{ left: 20 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="produto" width={110} stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip {...tip} cursor={{ fill: "var(--muted)" }} />
                <Bar dataKey="lucro" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
          <Card title="Movimentações recentes">
            <ul className="max-h-[260px] space-y-1 overflow-y-auto pr-1">
              {recentes.map((r) => (
                <li key={r.id} className="group flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                  <div><p className="font-medium">{r.nome}</p><p className="text-xs text-muted-foreground">{r.data.split("-").reverse().join("/")}</p></div>
                  <div className="flex items-center gap-2">
                    <span className={r.valor >= 0 ? "text-primary" : "text-destructive"}>{brl(r.valor)}</span>
                    <button aria-label="Excluir" onClick={() => r.tipo === "venda" ? setVendas((v) => v.filter((x) => x.id !== r.id)) : setDespesas((d) => d.filter((x) => x.id !== r.id))} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        </>}
        <footer className="mt-8 flex justify-between text-xs text-muted-foreground">
          <span>Dados salvos neste navegador.</span>
        </footer>
        </div>
      </div>

      {modal && <Modal onClose={() => setModal(false)} produtos={[...new Set(vendas.map((v) => v.produto))]}
        estoque={estoque} onVenda={(v, fiado) => {
          if (!fiado) setVendas((s) => [...s, v]);
          setEstoque((s) => s.map((e) => e.produto === v.produto ? { ...e, qtd: Math.max(0, e.qtd - v.qtd) } : e));
          if (fiado) setReceber((s) => [...s, { id: uid(), cliente: fiado.cliente, descricao: `${v.produto} ×${v.qtd}`, valor: v.qtd * v.preco, vencimento: fiado.vencimento, conta: v.conta, forma: fiado.forma,
            pagamentos: fiado.entrada > 0 ? [{ id: uid(), data: v.data, valor: Math.min(fiado.entrada, v.qtd * v.preco), conta: v.conta, forma: fiado.forma }] : [], venda: { produto: v.produto, categoria: v.categoria, qtd: v.qtd, preco: v.preco, custo: v.custo } }]);
        }} onDespesa={(d) => setDespesas((s) => [...s, d])} onTransf={(t) => setTransf((s) => [...s, t])} />}
    </div>
    </FormasCtx.Provider></ContasCtx.Provider></CatsCtx.Provider>
  );
}

function Kpi({ label, value, sub, icon, tone, ocultavel }: { label: string; value: string; sub?: string | undefined; icon: React.ReactNode; tone: string; ocultavel?: string }) {
  const [oculto, alternar] = useOculto(ocultavel ?? "");
  const esconder = !!ocultavel && oculto;
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className={`flex items-center justify-between gap-2 text-sm text-muted-foreground`}><span>{label}</span><span className="flex items-center gap-2">{ocultavel && <BotaoOcultar oculto={oculto} onClick={alternar} nome={label} />}<span className={tone}>{icon}</span></span></div>
      <p className={`font-display mt-2 text-2xl font-bold ${tone}`}>{esconder ? "••••••" : value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{esconder ? "••••" : sub}</p>}
    </div>
  );
}

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border bg-card p-5 ${className}`}><h2 className="font-display mb-4 text-lg font-semibold">{title}</h2>{children}</div>;
}

function Donut({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div>
      <ResponsiveContainer width="100%" height={180}>
        <PieChart><Pie data={data} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={2} stroke="none">{data.map((_, i) => <Cell key={i} fill={(COLORS[i % COLORS.length] ?? "")} />)}</Pie><Tooltip {...tip} /></PieChart>
      </ResponsiveContainer>
      <ul className="mt-2 space-y-1 text-sm">
        {data.map((d, i) => <li key={d.name} className="flex justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: (COLORS[i % COLORS.length] ?? "") }} />{d.name}</span><span className="text-muted-foreground">{total ? pct(d.value / total) : "—"}</span></li>)}
      </ul>
    </div>
  );
}

function Modal({ onClose, produtos, estoque, onVenda, onDespesa, onTransf }: { onClose: () => void; produtos: string[]; estoque: Estoque[]; onVenda: (v: Venda, fiado?: { cliente: string; vencimento: string; entrada: number; forma?: string | undefined }) => void; onDespesa: (d: Despesa) => void; onTransf: (t: Transf) => void }) {
  const hoje = hojeLocal();
  const cats = useContext(CatsCtx);
  const contas = useContext(ContasCtx);
  const [tipo, setTipo] = useState<"receita" | "despesa" | "transferencia" | "cambio">("receita");
  const [cb, setCb] = useState({ dolares: "", compra: "", venda: "" });
  const [direto, setDireto] = useState(false);
  const spread = (Number(cb.dolares) || 0) * ((Number(cb.venda) || 0) - (Number(cb.compra) || 0));
  const [status, setStatus] = useState<"pago" | "pendente">("pago");
  const [prodId, setProdId] = useState("");
  const [qtd, setQtd] = useState("1");
  const [erro, setErro] = useState("");
  const [valorTxt, setValorTxt] = useState("");
  const [valorManual, setValorManual] = useState(false);
  const sel = estoque.find((x) => x.id === prodId);
  // Total follows product price × quantity until the user types their own amount.
  useEffect(() => { if (sel && !valorManual) setValorTxt(String(+(sel.preco * (Number(qtd) || 0)).toFixed(2))); }, [sel, qtd, valorManual]);
  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "");
    const valor = Number(g("valor"));
    if (tipo === "cambio") {
      const dolares = Number(cb.dolares), compra = Number(cb.compra), venda = Number(cb.venda);
      if (!(dolares > 0 && compra > 0 && venda > 0)) { setErro("Preencha dólares e cotações."); return; }
      if (direto) { onVenda(criarCambioDireto({ data: g("data"), dolares, compra, venda, conta: g("entrada_conta"), forma: g("forma") || undefined }, uid).venda); onClose(); return; }
      const op = criarCambio({ data: g("data"), dolares, compra, venda, contaEntrada: g("entrada_conta"), contaRepasse: g("repasse_conta"), forma: g("forma") || undefined }, uid);
      onVenda(op.venda); onDespesa(op.despesa);
    } else if (tipo === "transferencia") {
      if (g("de") === g("para")) { setErro("Escolha contas diferentes."); return; }
      onTransf({ id: uid(), data: g("data"), de: g("de"), para: g("para"), valor });
    } else if (tipo === "despesa") {
      onDespesa({ id: uid(), data: g("data"), descricao: g("descricao"), tipo: g("categoria"), valor, conta: g("conta"), forma: g("forma") || undefined });
    } else {
      const q = Number(qtd) || 1;
      const produto = sel?.produto || g("nome") || g("descricao") || "Receita";
      // Registered products take their unit cost from the Produtos tab.
      const custo = sel ? sel.custo : Number(g("custo") || 0);
      onVenda({ id: uid(), data: g("data"), produto, categoria: g("categoria"), qtd: q, preco: valor / q, custo, conta: g("conta"), forma: g("forma") || undefined },
        status === "pendente" ? { cliente: g("cliente"), vencimento: g("vencimento"), entrada: Number(g("entrada") || 0), forma: g("forma") || undefined } : undefined);
    }
    onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-xl border border-border bg-card p-6">
        <div className="flex items-center justify-between"><h3 className="font-display text-xl font-bold">Nova transação</h3><button type="button" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Tipo<select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={inp}><option value="receita">Receita</option><option value="despesa">Despesa</option><option value="transferencia">Transferência</option><option value="cambio">Operação de câmbio</option></select></label>
          {tipo === "receita" ? <label className="block text-sm">Status<select name="status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inp}><option value="pago">Pago</option><option value="pendente">Pendente (fiado)</option></select></label>
            : <label className="block text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp} /></label>}
        </div>
        {tipo === "cambio" && <>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-sm">Dólares (US$)<input type="number" min="0.01" step="any" required value={cb.dolares} onChange={(e) => setCb({ ...cb, dolares: e.target.value })} className={inp} /></label>
            <label className="block text-sm">Cotação compra<input type="number" min="0.0001" step="any" required placeholder="5,42" value={cb.compra} onChange={(e) => setCb({ ...cb, compra: e.target.value })} className={inp} /></label>
            <label className="block text-sm">Cotação venda<input type="number" min="0.0001" step="any" required placeholder="5,52" value={cb.venda} onChange={(e) => setCb({ ...cb, venda: e.target.value })} className={inp} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={direto} onChange={(e) => setDireto(e.target.checked)} />Cliente pagou direto ao fornecedor</label>
          {direto ? <label className="block text-sm">Spread entra na conta<ContaSelect name="entrada_conta" /></label> : <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">Cliente paga na conta<ContaSelect name="entrada_conta" /></label>
            <label className="block text-sm">Repasse sai da conta<ContaSelect name="repasse_conta" /></label>
          </div>}
          <div className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            {direto ? <p>Só o spread entra na sua conta. Cliente pagou {brl((Number(cb.dolares) || 0) * (Number(cb.venda) || 0))} direto ao fornecedor.</p> : <>
            <p>Entrada do cliente: <b className="text-foreground">{brl((Number(cb.dolares) || 0) * (Number(cb.venda) || 0))}</b></p>
            <p>Repasse ao vendedor: <b className="text-foreground">{brl((Number(cb.dolares) || 0) * (Number(cb.compra) || 0))}</b></p></>}
            <p>Seu lucro (spread): <b className={spread >= 0 ? "text-primary" : "text-destructive"}>{brl(spread)}</b></p>
          </div>
        </>}
        {tipo !== "transferencia" && tipo !== "cambio" && <label className="block text-sm">Descrição<input name="descricao" required={tipo === "despesa"} placeholder={tipo === "receita" ? "Ex: Venda produto A" : "Ex: Aluguel"} className={inp} /></label>}
        {tipo === "receita" && <>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2 text-sm">Produto
              <select aria-label="Produto" value={prodId} onChange={(e) => { setProdId(e.target.value); setValorManual(false); }} className={inp}><option value="">Sem produto</option>{estoque.map((x) => <option key={x.id} value={x.id}>{x.produto} ({x.qtd} un.)</option>)}</select>
              {!sel && <><input name="nome" list="prods" placeholder="Ou digite o nome" className={inp} /><datalist id="prods">{produtos.map((p) => <option key={p} value={p} />)}</datalist></>}
            </div>
            <label className="block text-sm">Quantidade<input name="qtd" type="number" min="0.01" step="any" required value={qtd} onChange={(e) => setQtd(e.target.value)} className={inp} /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">Valor total (R$)<input name="valor" value={valorTxt} onChange={(e) => { setValorTxt(e.target.value); setValorManual(true); }} type="number" min="0" step="any" required placeholder="0,00" className={inp} /></label>
            <label className="block text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp} /></label>
          </div>
          {sel ? <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Custo calculado pela aba Produtos: <b className="text-foreground">{brl(sel.custo * (Number(qtd) || 0))}</b> ({brl(sel.custo)} por un.) · Em estoque: {sel.qtd} un.</p>
            : <label className="block text-sm">Custo por unidade (R$)<input name="custo" type="number" min="0" step="any" defaultValue={0} className={inp} /></label>}
        </>}
        {tipo === "despesa" && <label className="block text-sm">Valor (R$)<input name="valor" type="number" min="0" step="any" required placeholder="0,00" className={inp} /></label>}
        {tipo === "cambio" ? null : tipo === "transferencia" ? <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">De<ContaSelect name="de" /></label>
          <label className="block text-sm">Para<ContaSelect name="para" defaultValue={contas[1]?.id} /></label>
          <label className="col-span-2 block text-sm">Valor (R$)<input name="valor" type="number" min="0.01" step="any" required placeholder="0,00" className={inp} /></label>
        </div> : <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Categoria<select name="categoria" key={tipo + (sel ? "f" : "")} defaultValue={tipo === "receita" && sel ? "Físico" : undefined} className={inp}>{(tipo === "receita" ? cats.receitas : cats.despesas).map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="block text-sm">Conta<ContaSelect name="conta" /></label>
        </div>}
        {tipo !== "transferencia" && <label className="block text-sm">Forma de pagamento<FormaSelect name="forma" /></label>}
        {tipo === "receita" && status === "pendente" && <div className="grid grid-cols-3 gap-2">
          <label className="block text-sm">Cliente<input name="cliente" required className={inp} /></label>
          <label className="block text-sm">Vencimento<input name="vencimento" type="date" required className={inp} /></label>
          <label className="block text-sm">Entrada paga<input name="entrada" type="number" min="0" step="any" defaultValue={0} className={inp} /></label>
        </div>}
        {erro && <p className="text-sm text-destructive">{erro}</p>}
        <button className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground hover:opacity-90">Salvar transação</button>
      </form>
    </div>
  );
}

const inp2 = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";

function ReceberTab({ itens, setItens }: { itens: Receber[]; setItens: React.Dispatch<React.SetStateAction<Receber[]>> }) {
  const hoje = hojeLocal();
  const abertos = itens.filter((i) => restaDe(i) > 0);
  const vencidos = abertos.filter((i) => i.vencimento < hoje);
  const [valores, setValores] = useState<Record<string, string>>({});
  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const valor = Number(f.get("valor")); const entrada = Math.min(valor, Number(f.get("entrada") || 0));
    setItens((s) => [...s, { id: uid(), cliente: String(f.get("cliente")), descricao: String(f.get("descricao")), valor, vencimento: String(f.get("vencimento")),
      conta: String(f.get("conta")), forma: String(f.get("forma")), pagamentos: entrada > 0 ? [{ id: uid(), data: hoje, valor: entrada, conta: String(f.get("conta")), forma: String(f.get("forma")) }] : [] }]);
    e.currentTarget.reset();
  }
  const contas = useContext(ContasCtx);
  const formas = useContext(FormasCtx);
  const [contaPg, setContaPg] = useState<Record<string, string>>({});
  const [formaPg, setFormaPg] = useState<Record<string, string>>({});
  const contaDe = (r: Receber) => contaPg[r.id] ?? r.conta ?? contas[0]?.id ?? "";
  const formaDe = (r: Receber) => formaPg[r.id] ?? r.forma ?? formas[0] ?? "";
  const pagar = (r: Receber, valor: number) => {
    const v = Math.min(valor, restaDe(r)); if (!(v > 0)) return;
    setItens((s) => s.map((x) => x.id === r.id ? { ...x, pagamentos: [...x.pagamentos, { id: uid(), data: hoje, valor: v, conta: contaDe(r), forma: formaDe(r) }] } : x));
    setValores((s) => ({ ...s, [r.id]: "" }));
  };
  const lista = [...itens].sort((a, b) => Number(restaDe(a) === 0) - Number(restaDe(b) === 0) || a.vencimento.localeCompare(b.vencimento));
  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Kpi label="Ainda a receber" value={brl(abertos.reduce((s, i) => s + restaDe(i), 0))} sub={`${abertos.length} conta(s) em aberto`} icon={<Wallet size={18} />} tone="text-accent" />
        <Kpi label="Vencido" value={brl(vencidos.reduce((s, i) => s + restaDe(i), 0))} sub={`${vencidos.length} conta(s)`} icon={<TrendingDown size={18} />} tone="text-destructive" />
        <Kpi label="Já recebido" value={brl(itens.reduce((s, i) => s + pagoDe(i), 0))} sub="Já entrou no painel" icon={<TrendingUp size={18} />} tone="text-primary" />
      </section>
      <Card title="Nova venda no fiado">
        <form onSubmit={add} className="grid gap-2 md:grid-cols-6 md:items-end">
          <label className="text-sm">Cliente<input name="cliente" required className={inp2} /></label>
          <label className="text-sm">O que comprou<input name="descricao" required className={inp2} /></label>
          <label className="text-sm">Valor total (R$)<input name="valor" type="number" min="0" step="any" required className={inp2} /></label>
          <label className="text-sm">Já pagou (R$)<input name="entrada" type="number" min="0" step="any" defaultValue={0} className={inp2} /></label>
          <label className="text-sm">Vencimento<input name="vencimento" type="date" required defaultValue={hoje} className={inp2} /></label>
          <label className="text-sm">Recebe na conta<ContaSelect name="conta" /></label>
          <label className="text-sm">Forma de pagamento<FormaSelect name="forma" /></label>
          <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground md:col-span-6">Adicionar</button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">Só o valor efetivamente pago entra no painel, na data em que foi recebido.</p>
      </Card>
      <Card title="Contas">
        <ul className="divide-y divide-border">
          {lista.map((i) => {
            const pago = pagoDe(i), resta = restaDe(i), quitada = resta === 0;
            const venc = !quitada && i.vencimento < hoje;
            return (
              <li key={i.id} className={`space-y-2 py-4 text-sm ${quitada ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-medium">{i.cliente}</p><p className="text-xs text-muted-foreground">{i.descricao} · vence {i.vencimento.split("-").reverse().join("/")}</p></div>
                  <div className="flex items-center gap-2">
                    {venc && <span className="rounded-full bg-destructive/20 px-2 py-0.5 text-xs text-destructive">Vencida</span>}
                    {quitada && <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs text-primary">Quitada</span>}
                    <button aria-label="Excluir" onClick={() => confirm("Excluir esta conta e seus pagamentos?") && setItens((s) => s.filter((x) => x.id !== i.id))} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${i.valor ? (pago / i.valor) * 100 : 0}%` }} /></div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>Total {brl(i.valor)} · <span className="text-primary">Pago {brl(pago)}</span> · <span className="text-accent">Resta {brl(resta)}</span></span>
                  {!quitada && <div className="flex items-center gap-2">
                    <ContaSelect value={contaDe(i)} onChange={(v) => setContaPg((s) => ({ ...s, [i.id]: v }))} className="rounded-lg border border-input bg-background px-2 py-1" />
                    <FormaSelect value={formaDe(i)} onChange={(v) => setFormaPg((s) => ({ ...s, [i.id]: v }))} className="rounded-lg border border-input bg-background px-2 py-1" />
                    <input type="number" min="0" step="any" placeholder="Valor recebido" value={valores[i.id] ?? ""} onChange={(e) => setValores((s) => ({ ...s, [i.id]: e.target.value }))} className="w-32 rounded-lg border border-input bg-background px-2 py-1" />
                    <button onClick={() => pagar(i, Number(valores[i.id]))} className="rounded-lg bg-secondary px-3 py-1 font-semibold hover:bg-muted">Registrar pagamento</button>
                    <button onClick={() => pagar(i, resta)} className="rounded-lg bg-primary px-3 py-1 font-semibold text-primary-foreground">Quitar</button>
                  </div>}
                </div>
                {i.pagamentos.length > 0 && <p className="text-xs text-muted-foreground">Pagamentos: {i.pagamentos.map((p) => `${p.data.split("-").reverse().join("/")} ${brl(p.valor)}${p.forma ? ` (${p.forma})` : ""}`).join(" · ")}</p>}
              </li>
            );
          })}
        </ul>
        {!itens.length && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta a receber.</p>}
      </Card>
    </div>
  );
}

type MktAcoes = { addLanc: (m: Omit<Mkt, "id">) => Promise<void>; delLanc: (id: string) => Promise<void>; addProd: (n: string) => Promise<void>; delProd: (n: string) => Promise<void> };
function MarketingTab({ itens, prods, acoes }: { itens: Mkt[]; prods: string[]; acoes: MktAcoes }) {
  const hoje = hojeLocal();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [novoProd, setNovoProd] = useState("");
  const doMes = itens.filter((i) => i.data.startsWith(mes)).sort((a, b) => b.data.localeCompare(a.data));
  const fat = doMes.reduce((s, i) => s + i.faturamento, 0), ads = doMes.reduce((s, i) => s + i.anuncios, 0), op = doMes.reduce((s, i) => s + i.operacao, 0);
  const lucro = fat - ads - op;
  const porProd = prods.concat(doMes.map((i) => i.produto).filter((p) => !prods.includes(p))).filter((v, i, a) => a.indexOf(v) === i).map((p) => {
    const l = doMes.filter((i) => i.produto === p);
    const f = l.reduce((s, i) => s + i.faturamento, 0), a = l.reduce((s, i) => s + i.anuncios, 0), o = l.reduce((s, i) => s + i.operacao, 0);
    return { p, f, a, o, lucro: f - a - o, roas: a ? f / a : 0 };
  });
  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const n = (k: string) => Number(f.get(k) || 0);
    void acoes.addLanc({ data: String(f.get("data")), produto: String(f.get("produto")), faturamento: n("faturamento"), anuncios: n("anuncios"), operacao: n("operacao"), obs: String(f.get("obs") ?? ""), conta: String(f.get("conta")) });
    const form = e.currentTarget; ["faturamento", "anuncios", "operacao", "obs"].forEach((k) => { (form.elements.namedItem(k) as HTMLInputElement).value = ""; });
  }
  const tone = (v: number) => (v >= 0 ? "text-primary" : "text-destructive");
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Mês:</span><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="rounded-lg border border-input bg-card px-3 py-2" /></div>
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Kpi label="Faturamento" value={brl(fat)} icon={<TrendingUp size={18} />} tone="text-primary" />
        <Kpi label="Gasto em anúncios" value={brl(ads)} icon={<TrendingDown size={18} />} tone="text-accent" />
        <Kpi label="Gasto de operação" value={brl(op)} icon={<TrendingDown size={18} />} tone="text-destructive" />
        <Kpi label={lucro >= 0 ? "Lucro" : "Prejuízo"} value={brl(lucro)} sub={fat ? `Margem ${pct(lucro / fat)}` : undefined} icon={<Wallet size={18} />} tone={tone(lucro)} />
        <Kpi label="ROAS" value={ads ? `${(fat / ads).toFixed(2)}x` : "—"} sub="Faturamento ÷ anúncios" icon={<Percent size={18} />} tone="text-chart-3" />
      </section>
      <ResumoIA itens={itens} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Produtos">
          <form onSubmit={(e) => { e.preventDefault(); const v = novoProd.trim(); if (v && !prods.includes(v)) void acoes.addProd(v); setNovoProd(""); }} className="flex gap-2">
            <input value={novoProd} onChange={(e) => setNovoProd(e.target.value)} placeholder="Nome do produto" className={inp2} />
            <button className="rounded-lg bg-primary px-3 font-semibold text-primary-foreground"><Plus size={16} /></button>
          </form>
          <ul className="mt-3 space-y-1 text-sm">
            {prods.map((p) => <li key={p} className="flex items-center justify-between rounded-md px-2 py-1 hover:bg-muted">{p}<button aria-label="Remover" onClick={() => void acoes.delProd(p)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></li>)}
            {!prods.length && <li className="text-muted-foreground">Cadastre os produtos que você anuncia.</li>}
          </ul>
        </Card>
        <Card title="Lançamento do dia" className="lg:col-span-2">
          <form onSubmit={add} className="grid gap-2 md:grid-cols-3 md:items-end">
            <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
            <label className="text-sm">Conta<ContaSelect name="conta" /></label>
            <label className="text-sm">Produto
              <select name="produto" required className={inp2}>{prods.map((p) => <option key={p}>{p}</option>)}</select></label>
            <label className="text-sm">Faturamento (R$)<input name="faturamento" type="number" min="0" step="any" className={inp2} /></label>
            <label className="text-sm">Anúncios (R$)<input name="anuncios" type="number" min="0" step="any" className={inp2} /></label>
            <label className="text-sm">Operação (R$)<input name="operacao" type="number" min="0" step="any" className={inp2} /></label>
            <label className="text-sm md:col-span-3">Observação<input name="obs" placeholder="Ex.: campanha nova, criativo X" className={inp2} /></label>
            <button disabled={!prods.length} className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground disabled:opacity-40 md:col-span-3">{prods.length ? "Registrar dia" : "Cadastre um produto primeiro"}</button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Os totais entram no Painel: faturamento como receita de "Marketing Digital" e os gastos como despesas.</p>
        </Card>
      </div>
      <Card title="Resultado por produto no mês">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Produto</th><th className="text-right">Faturamento</th><th className="text-right">Anúncios</th><th className="text-right">Operação</th><th className="text-right">Lucro/Prejuízo</th><th className="text-right">ROAS</th></tr></thead>
          <tbody>{porProd.map((x) => <tr key={x.p} className="border-b border-border/50"><td className="py-2 font-medium">{x.p}</td><td className="text-right">{brl(x.f)}</td><td className="text-right text-muted-foreground">{brl(x.a)}</td><td className="text-right text-muted-foreground">{brl(x.o)}</td><td className={`text-right font-semibold ${tone(x.lucro)}`}>{brl(x.lucro)}</td><td className="text-right">{x.a ? `${x.roas.toFixed(2)}x` : "—"}</td></tr>)}</tbody>
        </table></div>
      </Card>
      <Card title="Diário do mês">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>Produto</th><th className="text-right">Faturamento</th><th className="text-right">Anúncios</th><th className="text-right">Operação</th><th className="text-right">Resultado do dia</th><th></th></tr></thead>
          <tbody>{doMes.map((i) => { const l = i.faturamento - i.anuncios - i.operacao; return (
            <tr key={i.id} className="border-b border-border/50"><td className="py-2">{i.data.split("-").reverse().join("/")}</td><td>{i.produto}{i.obs && <span className="block text-xs text-muted-foreground">{i.obs}</span>}</td><td className="text-right">{brl(i.faturamento)}</td><td className="text-right text-muted-foreground">{brl(i.anuncios)}</td><td className="text-right text-muted-foreground">{brl(i.operacao)}</td>
              <td className={`text-right font-semibold ${tone(l)}`}>{l >= 0 ? "Lucro " : "Prejuízo "}{brl(Math.abs(l))}</td>
              <td className="pl-2"><button aria-label="Excluir" onClick={() => void acoes.delLanc(i.id)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></td></tr>); })}</tbody>
        </table>{!doMes.length && <p className="py-6 text-center text-sm text-muted-foreground">Nenhum lançamento neste mês.</p>}</div>
      </Card>
    </div>
  );
}

const somaDia = (l: Mkt[]) => ({ faturamento: l.reduce((s, i) => s + i.faturamento, 0), anuncios: l.reduce((s, i) => s + i.anuncios, 0), operacao: l.reduce((s, i) => s + i.operacao, 0) });
const diaMenos = (base: string, n: number) => { const d = new Date(base + "T12:00:00"); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

function ResumoIA({ itens }: { itens: Mkt[] }) {
  const gerar = useServerFn(gerarResumoSemanal);
  const [texto, setTexto] = useState("");
  const [quando, setQuando] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  useEffect(() => { supabase.from("mkt_resumos").select("texto, created_at").order("created_at", { ascending: false }).limit(1).then(({ data }) => { const d = data?.[0]; if (d) { setTexto(d.texto); setQuando(new Date(d.created_at).toLocaleString("pt-BR")); } }); }, []);
  const hoje = hojeLocal(), ini = diaMenos(hoje, 6), iniAnt = diaMenos(hoje, 13);
  const semana = itens.filter((i) => i.data >= ini && i.data <= hoje);
  const anterior = itens.filter((i) => i.data >= iniAnt && i.data < ini);
  async function run() {
    setCarregando(true); setErro("");
    const nomes = [...new Set(semana.map((i) => i.produto))];
    try {
      const r = await gerar({ data: {
        periodo: `${ini} a ${hoje}`,
        produtos: nomes.map((p) => { const t = somaDia(semana.filter((i) => i.produto === p)); const lucro = t.faturamento - t.anuncios - t.operacao; return { produto: p, ...t, lucro, margem: t.faturamento ? +(lucro / t.faturamento).toFixed(3) : 0 }; }),
        dias: semana.map((i) => ({ data: i.data, produto: i.produto, faturamento: i.faturamento, anuncios: i.anuncios, operacao: i.operacao, resultado: i.faturamento - i.anuncios - i.operacao })),
        semanaAnterior: somaDia(anterior),
      } });
      if (r.erro) setErro(r.erro);
      else { const q = new Date().toLocaleString("pt-BR"); setTexto(r.texto); setQuando(q); await supabase.from("mkt_resumos").insert({ periodo: `${ini} a ${hoje}`, texto: r.texto }); }
    } catch { setErro("Não foi possível gerar o resumo agora."); }
    setCarregando(false);
  }
  return (
    <div className="rounded-xl border border-chart-3/40 bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display flex items-center gap-2 text-lg font-semibold"><Sparkles size={18} className="text-chart-3" />Resumo semanal com IA</h2>
          <p className="text-xs text-muted-foreground">Últimos 7 dias ({ini.split("-").reverse().join("/")} a {hoje.split("-").reverse().join("/")}) · {semana.length} lançamento(s){quando && ` · gerado em ${quando}`}</p>
        </div>
        <button onClick={run} disabled={carregando || !semana.length} className="rounded-lg bg-chart-3 px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">
          {carregando ? "Analisando…" : texto ? "Atualizar resumo" : "Gerar resumo"}
        </button>
      </div>
      {!semana.length && <p className="mt-3 text-sm text-muted-foreground">Sem lançamentos nos últimos 7 dias.</p>}
      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
      {texto && <div className="mt-4 space-y-1 text-sm leading-relaxed">{texto.split("\n").map((l, i) => {
        const t = l.replace(/\*\*/g, "");
        if (/^#{1,3} /.test(t)) return <h3 key={i} className="font-display pt-3 text-base font-semibold text-chart-3">{t.replace(/^#+ /, "")}</h3>;
        if (/^\s*[-*] /.test(t)) return <p key={i} className="pl-4 before:mr-2 before:content-['•']">{t.replace(/^\s*[-*] /, "")}</p>;
        return t.trim() ? <p key={i}>{t}</p> : null;
      })}</div>}
    </div>
  );
}

function ContasTab({ contas, setContas, transf, setTransf, despesas, resumo, onRetirada, onExcluirRetirada }: { contas: Conta[]; setContas: React.Dispatch<React.SetStateAction<Conta[]>>; transf: Transf[]; setTransf: React.Dispatch<React.SetStateAction<Transf[]>>; despesas: Despesa[]; resumo: ResumoConta[]; onRetirada: (d: Despesa) => void; onExcluirRetirada: (id: string) => void }) {
  const hoje = hojeLocal();
  const [aberta, setAberta] = useState<string | null>(null);
  const [erroRetirada, setErroRetirada] = useState("");
  const retiradas = despesas.filter((d) => d.tipo === PRO_LABORE).sort((a, b) => b.data.localeCompare(a.data));
  const de = (c?: string) => contaDaLista(contas, c); // untagged/old entries fall into the first account
  function addConta(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setContas((s) => [...s, { id: uid(), nome: String(f.get("nome")), tipo: String(f.get("tipo")), inicial: Number(f.get("inicial") || 0) }]); e.currentTarget.reset();
  }
  function transferir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const t = { id: uid(), data: String(f.get("data")), de: String(f.get("de")), para: String(f.get("para")), valor: Number(f.get("valor")) };
    if (t.de === t.para || !(t.valor > 0)) return alert("Escolha contas diferentes e um valor maior que zero.");
    setTransf((s) => [...s, t]); (e.currentTarget.elements.namedItem("valor") as HTMLInputElement).value = "";
  }
  function retirar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const conta = String(f.get("conta") ?? "");
    try {
      if (!contas.some((c) => c.id === conta)) throw new Error("Escolha uma conta válida.");
      onRetirada(criarRetirada({ id: uid(), data: String(f.get("data") ?? ""), socio: String(f.get("socio") ?? ""), valor: Number(f.get("valor")), conta }));
      setErroRetirada("");
      form.reset();
    } catch (error) {
      setErroRetirada(error instanceof Error ? error.message : "Não foi possível registrar a retirada.");
    }
  }
  const remover = (c: Conta) => {
    if (contas.length === 1) return alert("Mantenha pelo menos uma conta.");
    if (confirm(`Remover a conta "${c.nome}"? Lançamentos dela passam para a primeira conta da lista.`)) setContas((s) => s.filter((x) => x.id !== c.id));
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-bold">Contas financeiras</h2>
        <p className="text-sm text-muted-foreground">Saldo consolidado: <span className="font-semibold text-foreground">{brl(saldoTotal(resumo))}</span></p>
      </div>
      <BotoesRelatoriosContas resumo={resumo} hoje={hoje} />
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {resumo.map(({ conta: c, movimentos: m, entrou, saiu, saldo, pendente: pend, nPendentes: nPend }) => (
          <div key={c.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Wallet size={18} /></span><div><p className="font-semibold">{c.nome}</p><p className="text-xs text-muted-foreground">{c.tipo}</p></div></div>
              <button aria-label="Remover conta" onClick={() => remover(c)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
            </div>
            <SaldoConta id={c.id} nome={c.nome} saldo={saldo} entrou={entrou} saiu={saiu} inicial={c.inicial} />
            {pend > 0 && <div className="mt-3 flex justify-between rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-xs text-accent"><span>PENDENTE ({nPend})</span><span className="font-semibold">+{brl(pend)}</span></div>}
            <button onClick={() => setAberta(aberta === c.id ? null : c.id)} className="mt-3 text-xs font-semibold text-primary underline">{aberta === c.id ? "Ocultar extrato" : `Ver extrato (${m.length})`}</button>
            {aberta === c.id && <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-sm">
              {m.map((x) => <li key={x.id} className="flex justify-between gap-2 rounded px-1 py-0.5 hover:bg-muted"><span className="truncate">{x.data.split("-").reverse().join("/")} · {x.nome}</span><span className={x.valor >= 0 ? "text-primary" : "text-destructive"}>{brl(x.valor)}</span></li>)}
              {!m.length && <li className="text-muted-foreground">Sem movimentações.</li>}
            </ul>}
          </div>
        ))}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Nova conta">
          <form onSubmit={addConta} className="grid gap-2 md:grid-cols-3 md:items-end">
            <label className="text-sm">Nome<input name="nome" required placeholder="Ex.: Nubank" className={inp2} /></label>
            <label className="text-sm">Tipo<select name="tipo" className={inp2}>{TIPOS_CONTA.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="text-sm">Saldo inicial (R$)<input name="inicial" type="number" step="any" defaultValue={0} className={inp2} /></label>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground md:col-span-3">Adicionar conta</button>
          </form>
        </Card>
        <Card title="Transferir entre contas">
          <form onSubmit={transferir} className="grid gap-2 md:grid-cols-2 md:items-end">
            <label className="text-sm">De<ContaSelect name="de" /></label>
            <label className="text-sm">Para<ContaSelect name="para" defaultValue={contas[1]?.id} /></label>
            <label className="text-sm">Valor (R$)<input name="valor" type="number" min="0" step="any" required className={inp2} /></label>
            <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
            <button className="rounded-lg bg-secondary py-2 font-semibold hover:bg-muted md:col-span-2">Transferir</button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Transferências mudam só o saldo das contas — não contam como receita nem despesa.</p>
        </Card>
      </div>
      <section aria-labelledby="retiradas-titulo" className="space-y-4 border-t border-border pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="retiradas-titulo" className="font-display text-xl font-bold">Retiradas de sócios</h2>
          <span className="text-sm text-muted-foreground">Total pro labore: <span className="font-semibold text-destructive">{brl(retiradas.reduce((s, d) => s + d.valor, 0))}</span></span>
        </div>
        <form onSubmit={retirar} className="grid gap-3 md:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <label className="text-sm">Sócio<input name="socio" required className={inp2} /></label>
          <label className="text-sm">Sai da conta<ContaSelect name="conta" /></label>
          <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
          <label className="text-sm">Valor (R$)<input name="valor" type="number" min="0.01" step="0.01" required className={inp2} /></label>
          <Button type="submit" disabled={!contas.length}><TrendingDown />Registrar retirada</Button>
        </form>
        {erroRetirada && <p role="alert" className="text-sm text-destructive">{erroRetirada}</p>}
        {retiradas.length ? <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>Sócio / descrição</th><th>Conta</th><th>Tipo</th><th className="text-right">Valor</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>{retiradas.map((d) => <tr key={d.id} className="border-b border-border/50">
              <td className="whitespace-nowrap py-3">{d.data.split("-").reverse().join("/")}</td><td>{d.descricao}</td><td>{contas.find((c) => c.id === de(d.conta))?.nome}</td><td>{d.tipo}</td><td className="whitespace-nowrap text-right font-semibold text-destructive">{brl(d.valor)}</td>
              <td className="text-right"><Button type="button" variant="ghost" size="icon" aria-label={`Excluir ${d.descricao}`} title="Excluir retirada" onClick={() => { if (confirm("Excluir esta retirada? O valor será devolvido ao saldo da conta e removido das despesas.")) onExcluirRetirada(d.id); }}><Trash2 /></Button></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="text-sm text-muted-foreground">Nenhuma retirada registrada.</p>}
      </section>
    </div>
  );
}

function CategoriasTab({ cats, setCats, formas, setFormas }: { cats: Cats; setCats: React.Dispatch<React.SetStateAction<Cats>>; formas: string[]; setFormas: React.Dispatch<React.SetStateAction<string[]>> }) {
  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  const bloco = (k: keyof Cats, titulo: string, fixas: string[]) => (
    <Card title={titulo}>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const n = String(new FormData(f).get("nome") ?? "").trim(); if (n && !cats[k].some((c) => c.toLowerCase() === n.toLowerCase())) setCats((s) => ({ ...s, [k]: [...s[k], n] })); f.reset(); }}>
        <input name="nome" required placeholder="Nova categoria" aria-label={`Nova categoria de ${titulo}`} className={inp} />
        <button className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Adicionar</button>
      </form>
      <ul className="divide-y divide-border">
        {cats[k].map((c) => (
          <li key={c} className="flex items-center justify-between py-2 text-sm">
            <span>{c}</span>
            {fixas.includes(c) ? <span className="text-xs text-muted-foreground">automática</span> :
              <button aria-label={`Excluir ${c}`} onClick={() => setCats((s) => ({ ...s, [k]: s[k].filter((x) => x !== c) }))} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>}
          </li>
        ))}
      </ul>
    </Card>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Excluir uma categoria ou forma só a tira das opções novas; lançamentos antigos continuam com ela.</p>
      <div className="grid gap-6 md:grid-cols-2">{bloco("receitas", "Receitas", CATS_FIXAS)}{bloco("despesas", "Despesas", TIPOS_FIXOS)}</div>
      <Card title="Formas de pagamento">
        <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const n = String(new FormData(f).get("nome") ?? "").trim(); if (n && !formas.some((c) => c.toLowerCase() === n.toLowerCase())) setFormas((s) => [...s, n]); f.reset(); }}>
          <input name="nome" required placeholder="Nova forma de pagamento" aria-label="Nova forma de pagamento" className={inp} />
          <button className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Adicionar</button>
        </form>
        <ul className="divide-y divide-border">
          {formas.map((f) => (
            <li key={f} className="flex items-center justify-between py-2 text-sm">
              <span>{f}</span>
              {formas.length === 1 ? <span className="text-xs text-muted-foreground">última forma</span> :
                <button aria-label={`Excluir ${f}`} onClick={() => setFormas((s) => s.filter((x) => x !== f))} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function SaldoConta({ id, nome, saldo, entrou, saiu, inicial }: { id: string; nome: string; saldo: number; entrou: number; saiu: number; inicial: number }) {
  const [oculto, alternar] = useOculto("conta:" + id);
  return (<>
    <div className="mt-4 flex items-center gap-2">
      <p className={`font-display text-3xl font-bold ${saldo >= 0 ? "text-primary" : "text-destructive"}`}>{oculto ? "••••••" : brl(saldo)}</p>
      <BotaoOcultar oculto={oculto} onClick={alternar} nome={`saldo de ${nome}`} />
    </div>
    <p className="mt-1 text-xs text-muted-foreground">{oculto ? "Valores ocultos" : <><span className="text-primary">Entrou {brl(entrou)}</span> · <span className="text-destructive">Saiu {brl(Math.abs(saiu))}</span>{inicial ? ` · Inicial ${brl(inicial)}` : ""}</>}</p>
  </>);
}
