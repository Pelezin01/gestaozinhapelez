import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingUp, TrendingDown, Wallet, Percent, Plus, Trash2, LayoutDashboard, ArrowLeftRight, Repeat, Package, HandCoins, Megaphone, ShoppingCart, Tags, LogOut, Sun, Moon, Landmark, CalendarClock, LineChart, Users, FileBarChart, DatabaseBackup, ScanSearch, HeartPulse } from "lucide-react";
import { useTema } from "@/lib/theme";
import { supabase } from "@/integrations/supabase/client";
import { type Despesa } from "@/lib/partner-withdrawals";
import { ProdutosTab } from "@/components/produtos";
import { TransacoesTab } from "@/components/transacoes";
import { MovimentacoesTab } from "@/components/movimentacoes";
import Pedidos from "@/components/pedidos/Pedidos";
import { usePurchaseOrders } from "@/hooks/usePurchaseOrders";
import { reconciliarEstoque } from "@/lib/order-stock";
import { carregarFinanceiro, limparEstoqueExemplo, LIMPEZA_EXEMPLOS, COMPRA, RECLASSIFICA_COMPRAS, reclassificarCompras } from "@/lib/financial-storage";
import { FORMAS_KEY, FORMAS_PADRAO, carregarFormas } from "@/lib/payment-methods";
import { DatePeriodFilter } from "@/components/date-period-filter";
import { intervaloPeriodo, dentroPeriodo, type Periodo, type Intervalo } from "@/lib/date-period";
import { comCotacoes, contaDaLista, despesasDeTaxas, ehEstrangeira, emMoedaDaConta, moedaDe, movimentosDeContas, resumoDeContas, saldoPorDisponibilidade, saldoTotal, type Moeda } from "@/lib/account-balances";
import { cotacaoDaMoeda } from "@/lib/cotacoes";
import { useMercado } from "@/hooks/useMercado";
import { carregarMetasMkt, contaDosAnuncios, lerExtra, METAS_MKT_KEY, produtoDaDespesaMkt, roasAbaixoDaMeta } from "@/lib/marketing-metricas";
import { EmprestimosTab } from "@/components/emprestimos";
import { carregarEmprestimos, EMPRESTIMOS_KEY, jurosRecebidos, movimentosEmprestimos, type Emprestimo } from "@/lib/loans";
import { brl, hojeLocal, MESES, pct, uid } from "@/lib/formatar";
import { CatsCtx, ContasCtx, FormasCtx, MercadoCtx } from "@/components/painel/contextos";
import { Card, Donut, Kpi } from "@/components/painel/ui";
import { tip } from "@/components/painel/graficos";
import { Modal } from "@/components/painel/nova-transacao";
import { ReceberTab, type Fiado } from "@/components/painel/receber";
import { MarketingTab } from "@/components/painel/marketing";
import { ContasTab } from "@/components/painel/contas";
import { CategoriasTab } from "@/components/painel/categorias";
import { CATS, KEY, KEY2, KEY3, KEY4, KEY5, TIPOS, restaDe, type Categoria, type Cats, type Conta, type Estoque, type Mkt, type Receber, type Transf, type Venda } from "@/components/painel/tipos";
import { PRO_LABORE } from "@/lib/partner-withdrawals";
import { calcularEmprestimo } from "@/lib/loans";
import { APORTES_KEY, carregarAportes, criarAporte, movimentosAportes, type Aporte } from "@/lib/aportes";
import { CAPITAL, valoresDoExtrato } from "@/lib/extrato";
import { usePersistente } from "@/hooks/usePersistente";
import { useAuditoria, useObservar } from "@/hooks/useAuditoria";
import type { ItemLixeira } from "@/lib/auditoria";
import { carregarPagar, carregarRecorrentes, emReaisHoje, gerarRecorrentes, pagarConta, reabrirPorExclusao, religarDespesa, vencendo, PAGAR_KEY, RECORRENTES_KEY, type AjustePagamento, type ContaPagar } from "@/lib/contas-pagar";
import { carregarContatos, CONTATOS_KEY, type Contato } from "@/lib/contatos";
import { carregarConfigPE, carregarMetas, dreDoMes, metaDoMes, progressoMeta, ultimosMeses, METAS_KEY, PE_KEY } from "@/lib/relatorios";
import { CONCILIACAO_KEY, type Conciliados, type LinhaExtrato } from "@/lib/conciliacao";
import { projetarFluxo } from "@/lib/fluxo-caixa";
import { coletarBackup, copiaDiaria } from "@/lib/backup";
import { montarPlanilhas } from "@/lib/planilhas";
import { ContasPagarTab } from "@/components/painel/contas-pagar";
import { FluxoTab } from "@/components/painel/fluxo";
import { ConciliacaoTab } from "@/components/painel/conciliacao";
import { RelatoriosTab } from "@/components/painel/relatorios";
import { ContatosTab } from "@/components/painel/contatos";
import { DadosTab } from "@/components/painel/dados";
import { Avisos, MetasDoMes } from "@/components/painel/avisos";
import { SaudeTab } from "@/components/painel/saude";
import { avisar } from "@/lib/avisar";
import { foraDoResultado } from "@/lib/resultado";
import { DISTRIBUICAO } from "@/lib/partner-withdrawals";
import { ajustarEdicao, baixarAoRestaurar, baixarEstoque, devolverEstoque, SEM_BAIXA } from "@/lib/estoque-vendas";
import { carregarLimites, LIMITES_KEY, LIMITES_PADRAO } from "@/lib/saude";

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

// Tabs where launching a new entry makes sense; the others have their own forms.
const NOVA_ABA = new Set(["painel", "transacoes"]);
// Tabs whose numbers follow the period filter in the header.
const COM_PERIODO = new Set(["painel", "movimentacoes", "transacoes"]);
type Aba = "painel" | "saude" | "movimentacoes" | "transacoes" | "contas" | "pagar" | "receber" | "fluxo" | "conciliacao" | "estoque" | "pedidos" | "contatos" | "emprestimos" | "marketing" | "relatorios" | "categorias" | "dados";
const PE_FIXOS_PADRAO = ["Aluguel", "Salários", "Ferramentas", PRO_LABORE];

function Dashboard() {
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [ready, setReady] = useState(false);
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [personalizado, setPersonalizado] = useState<Intervalo>({ inicio: "", fim: "" });
  const [modal, setModal] = useState(false);
  const [aba, setAbaEstado] = useState<Aba>("painel");
  const setAba = (a: string) => { setAbaEstado(a as Aba); window.scrollTo({ top: 0 }); };
  const [cats, setCats] = useState<Cats>({ receitas: CATS, despesas: TIPOS });
  const [catsOk, setCatsOk] = useState(false);
  useEffect(() => { const r = localStorage.getItem(KEY5); if (r) setCats(JSON.parse(r)); setCatsOk(true); }, []);
  useEffect(() => { if (catsOk) localStorage.setItem(KEY5, JSON.stringify(cats)); }, [cats, catsOk]);
  const [mkt, setMkt] = useState<Mkt[]>([]);
  const [mktProds, setMktProds] = useState<string[]>([]);
  const [mktOk, setMktOk] = useState(false);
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
      setMktProds(d.prods); setMkt(d.lanc); setMktOk(true);
    })();
  }, [user]);
  const mktAcoes = {
    addLanc: async (m: Omit<Mkt, "id">) => {
      const { data, error } = await supabase.from("mkt_lancamentos").insert(m).select("id").single();
      if (error) { setMktErro("Não foi possível salvar o lançamento."); return; }
      setMkt((s) => [{ ...m, id: data.id }, ...s]);
    },
    addVarios: async (ms: Omit<Mkt, "id">[]) => {
      if (!ms.length) return true;
      const { data, error } = await supabase.from("mkt_lancamentos").insert(ms).select("id");
      if (error || !data || data.length !== ms.length) { setMktErro("Não foi possível importar as métricas."); return false; }
      setMkt((s) => [...ms.map((m, i) => ({ ...m, id: data[i]!.id })), ...s]);
      avisar("sucesso", "Métricas importadas", `${ms.length} dia(s) de marketing`);
      return true;
    },
    delVarios: async (ids: string[]) => {
      if (!ids.length) return true;
      // Deletes in chunks (long id lists do not fit in one request URL).
      for (let i = 0; i < ids.length; i += 100) {
        const parte = ids.slice(i, i + 100);
        const { error } = await supabase.from("mkt_lancamentos").delete().in("id", parte);
        if (error) { setMktErro("Não foi possível excluir todos os lançamentos. Recarregue a página e confira."); return false; }
        const fora = new Set(parte);
        setMkt((s) => s.filter((x) => !fora.has(x.id)));
      }
      avisar("info", "Lançamentos de marketing excluídos", `${ids.length} lançamento(s) foram para a lixeira`);
      return true;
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
      avisar("sucesso", "Produto de marketing salvo", nome);
    },
    delProd: async (nome: string) => {
      const { error } = await supabase.from("mkt_produtos").delete().eq("nome", nome);
      if (error) { setMktErro("Não foi possível remover."); return; }
      setMktProds((s) => s.filter((x) => x !== nome));
      avisar("info", "Produto de marketing removido", nome);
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
  const { orders: pedidos, isSuccess: pedidosOk, addOrder } = usePurchaseOrders();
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

  /* ---------- new lists, saved and synced like the others ---------- */
  const [pagar, setPagar, pagarOk] = usePersistente<ContaPagar[]>(PAGAR_KEY, carregarPagar, []);
  const [recorrentes, setRecorrentes, recOk] = usePersistente(RECORRENTES_KEY, carregarRecorrentes, []);
  const [contatos, setContatos, contatosOk] = usePersistente<Contato[]>(CONTATOS_KEY, carregarContatos, []);
  const [metas, setMetas] = usePersistente(METAS_KEY, carregarMetas, { padrao: {}, meses: {} });
  const [configPE, setConfigPE] = usePersistente(PE_KEY, (raw) => carregarConfigPE(raw, PE_FIXOS_PADRAO), { tiposFixos: PE_FIXOS_PADRAO, meses: 3 });
  const [conciliados, setConciliados] = usePersistente<Conciliados>(CONCILIACAO_KEY, (raw) => { try { const d: unknown = JSON.parse(raw ?? "{}"); return d && typeof d === "object" && !Array.isArray(d) ? (d as Conciliados) : {}; } catch { return {}; } }, {});
  const [aportes, setAportes, aportesOk] = usePersistente<Aporte[]>(APORTES_KEY, carregarAportes, []);
  const [limites, setLimites] = usePersistente(LIMITES_KEY, carregarLimites, { ...LIMITES_PADRAO });
  const [metasMkt, setMetasMkt] = usePersistente(METAS_MKT_KEY, carregarMetasMkt, { porProduto: {} });
  const hoje = hojeLocal();

  /* ---------- currencies: account rates (latest transfer) and today's market rates ---------- */
  const contasC = useMemo(() => comCotacoes(contas, transf), [contas, transf]);
  const { mercado } = useMercado();
  const cotacaoMoeda = useCallback((m: Moeda) => cotacaoDaMoeda(m, contasC, mercado), [contasC, mercado]);

  // Recurring bills: create this month's bill (and any missed month) as soon as both lists are loaded.
  useEffect(() => {
    if (!pagarOk || !recOk) return;
    const r = gerarRecorrentes(recorrentes, pagar, hoje.slice(0, 7), uid, cotacaoMoeda);
    if (r) { setPagar(r.pagar); setRecorrentes(r.recs); }
  }, [pagarOk, recOk, recorrentes, pagar, hoje, setPagar, setRecorrentes, cotacaoMoeda]);

  /* ---------- history + trash: every list is watched once it has loaded ---------- */
  const auditoria = useAuditoria(user?.email ?? "");
  const pedidosLimpos = useMemo(() => pedidos.map((p) => ({
    id: p.id, supplier: p.supplier, order_date: p.order_date, delivery_date: p.delivery_date, status: p.status, total: Number(p.total), notes: p.notes,
    itens: (p.purchase_order_items ?? []).map((i) => ({ product_id: i.product_id, product_name: i.product_name, quantity: Number(i.quantity), delivered_quantity: Number(i.delivered_quantity), unit_price: Number(i.unit_price), total: Number(i.total) })),
  })), [pedidos]);
  useObservar("vendas", vendas, ready, auditoria);
  useObservar("despesas", despesas, ready, auditoria);
  useObservar("receber", receber, ready, auditoria);
  useObservar("estoque", estoque, ready, auditoria);
  useObservar("contas", contas, contasOk, auditoria);
  useObservar("transf", transf, contasOk, auditoria);
  useObservar("emprestimos", emprestimos, empOk, auditoria);
  useObservar("pagar", pagar, pagarOk, auditoria);
  useObservar("recorrentes", recorrentes, recOk, auditoria);
  useObservar("contatos", contatos, contatosOk, auditoria);
  useObservar("marketing", mkt, mktOk, auditoria);
  useObservar("pedidos", pedidosLimpos, pedidosOk, auditoria);
  useObservar("aportes", aportes, aportesOk, auditoria);

  const repor = <T extends { id: string }>(set: React.Dispatch<React.SetStateAction<T[]>>, item: T) => set((s) => (s.some((x) => x.id === item.id) ? s : [...s, item]));
  function restaurar(i: ItemLixeira) {
    const it = i.item;
    auditoria.tirarDaLixeira(i);
    switch (i.area) {
      case "vendas": { const r = baixarAoRestaurar(estoque, it as unknown as Venda); setEstoque(r.estoque); return repor(setVendas, r.venda); }
      case "despesas": { const d = it as unknown as Despesa; repor(setDespesas, d); return setPagar((s) => religarDespesa(s, d)); }
      case "receber": {
        const rec = it as unknown as Receber;
        if (!rec.venda) return repor(setReceber, rec);
        const r = baixarAoRestaurar(estoque, { produto: rec.venda.produto, qtd: rec.venda.qtd, baixa: rec.baixa });
        setEstoque(r.estoque);
        return repor<Receber>(setReceber, { ...rec, baixa: r.venda.baixa });
      }
      case "estoque": return repor(setEstoque, it as unknown as Estoque);
      case "contas": return repor(setContas, it as unknown as Conta);
      case "transf": return repor(setTransf, it as unknown as Transf);
      case "emprestimos": return repor(setEmprestimos, it as unknown as Emprestimo);
      case "aportes": return repor(setAportes, it as unknown as Aporte);
      case "pagar": return repor(setPagar, it as unknown as ContaPagar);
      case "recorrentes": return repor(setRecorrentes, it as unknown as (typeof recorrentes)[number]);
      case "contatos": return repor(setContatos, it as unknown as Contato);
      case "marketing": { const { id: _id, ...m } = it as unknown as Mkt; return void mktAcoes.addLanc(m); }
      case "pedidos": {
        const p = it as unknown as (typeof pedidosLimpos)[number];
        return addOrder.mutate({ supplier: p.supplier, order_date: p.order_date, delivery_date: p.delivery_date, status: p.status, notes: p.notes, items: p.itens });
      }
    }
  }

  auditoria.restaurarRef.current = restaurar;

  /* ---------- bills to pay ---------- */
  function pagarContaPagar(c: ContaPagar, data: string, conta: string, forma: string, ajuste?: AjustePagamento) {
    const r = pagarConta(c, data, conta, forma, uid, ajuste);
    setDespesas((s) => [...s, r.despesa]);
    setPagar((s) => s.map((x) => (x.id === c.id ? r.conta : x)));
  }
  function desfazerContaPagar(c: ContaPagar) {
    setDespesas((s) => s.filter((d) => d.id !== c.despesaId));
    // Keeps the link: restoring that expense from the trash pays the bill again (never twice).
    setPagar((s) => s.map((x) => (x.id === c.id ? reabrirPorExclusao(x) : x)));
  }
  /* ---------- sales and stock: deleting or editing a sale gives its units back ---------- */
  function excluirVenda(id: string) {
    const v = vendas.find((x) => x.id === id);
    if (!v) return;
    const r = devolverEstoque(estoque, v);
    if (r.devolvido) setEstoque(r.estoque);
    setVendas((s) => s.filter((x) => x.id !== id));
  }
  function editarVenda(v: Venda) {
    const antes = vendas.find((x) => x.id === v.id);
    if (!antes) return;
    const r = ajustarEdicao(estoque, antes, v);
    if (r.estoque !== estoque) setEstoque(r.estoque);
    setVendas((s) => s.map((x) => (x.id === v.id ? r.venda : x)));
  }
  function excluirReceber(rec: Receber) {
    if (rec.venda) {
      const r = devolverEstoque(estoque, { produto: rec.venda.produto, qtd: rec.venda.qtd, baixa: rec.baixa });
      if (r.devolvido) setEstoque(r.estoque);
    }
    setReceber((s) => s.filter((x) => x.id !== rec.id));
  }

  /** A new sale (paid, or on credit when `fiado` is given) takes its units from the product with the same name. */
  function registrarVenda(v: Venda, fiado?: Fiado) {
    const b = baixarEstoque(estoque, v.produto, v.qtd);
    if (b.baixa) setEstoque(b.estoque);
    const baixa = b.baixa ?? SEM_BAIXA;
    if (!fiado) return setVendas((s) => [...s, { ...v, baixa }]);
    const total = v.qtd * v.preco;
    setReceber((s) => [...s, { baixa, id: uid(), cliente: fiado.cliente, descricao: fiado.descricao || `${v.produto} ×${v.qtd}`, valor: total, vencimento: fiado.vencimento, conta: v.conta, forma: fiado.forma,
      pagamentos: fiado.entrada > 0 ? [{ id: uid(), data: v.data, valor: Math.min(fiado.entrada, total), conta: v.conta, forma: fiado.forma }] : [], venda: { produto: v.produto, categoria: v.categoria, qtd: v.qtd, preco: v.preco, custo: v.custo } }]);
  }

  /** Deleting an expense that paid a bill reopens the bill, so both lists stay consistent. */
  const excluirDespesa = (id: string) => {
    setDespesas((s) => s.filter((x) => x.id !== id));
    setPagar((s) => (s.some((c) => c.despesaId === id) ? s.map((c) => (c.despesaId === id ? reabrirPorExclusao(c) : c)) : s));
  };

  const intervalo = intervaloPeriodo(periodo, new Date(), personalizado);
  const vendasRecebidas = useMemo(() => receber.flatMap((r) => r.pagamentos.map((p): Venda => {
    const f = r.valor ? p.valor / r.valor : 0;
    const v = r.venda;
    const conta = p.conta ?? r.conta;
    return v ? { id: p.id, data: p.data, produto: v.produto, categoria: v.categoria, qtd: v.qtd * f, preco: v.preco, custo: v.custo, conta, forma: p.forma ?? r.forma, cliente: r.cliente }
      : { id: p.id, data: p.data, produto: "Fiado: " + r.descricao, categoria: "Físico", qtd: 1, preco: p.valor, custo: 0, conta, forma: p.forma ?? r.forma, cliente: r.cliente };
  })), [receber]);
  // A marketing day counts its real number of sales (when informed), so quantities are sales, not days.
  const vendasMkt = mkt.filter((m) => m.faturamento > 0).map((m): Venda => {
    const qtd = lerExtra(m.obs).extra.vendas || 1;
    return { id: m.id, data: m.data, produto: m.produto, categoria: "Marketing Digital", qtd, preco: m.faturamento / qtd, custo: 0, conta: m.conta };
  });
  // Ads may be paid by another account (e.g. Kast in dollars): that account and amount ride in the row's obs.
  const despMkt = mkt.flatMap((m): Despesa[] => [
    ...(m.anuncios ? [{ id: m.id + "a", data: m.data, descricao: `Anúncios · ${m.produto}`, tipo: "Anúncios (MKT)", valor: m.anuncios, conta: contaDosAnuncios(m), valorMoeda: lerExtra(m.obs).extra.ads }] : []),
    ...(m.operacao ? [{ id: m.id + "o", data: m.data, descricao: `Operação · ${m.produto}`, tipo: "Operação (MKT)", valor: m.operacao, conta: m.conta }] : []),
  ]);
  const todasV: Venda[] = [...vendas, ...vendasRecebidas, ...vendasMkt, ...jurosRecebidos(emprestimos)];
  // Exchange fees are expenses that move no account (the transfer already did).
  const todasD = [...despesas, ...despMkt, ...despesasDeTaxas(transf, contasC)];
  const V = todasV.filter((v) => dentroPeriodo(v.data, intervalo));
  const futuro = receber.filter((r) => restaDe(r) > 0);
  // Purchases leave the account but are already counted as product cost at sale time.
  const Dp = todasD.filter((d) => dentroPeriodo(d.data, intervalo));
  // Stock purchases and profit distributed to partners leave the account but are not expenses.
  const D = Dp.filter((d) => !foraDoResultado(d.tipo));
  const distribuido = Dp.filter((d) => d.tipo === DISTRIBUICAO).reduce((s, d) => s + d.valor, 0);
  const resumoContas = resumoDeContas(contasC, [...movimentosDeContas({ contas: contasC, vendas: todasV, despesas: todasD, transf }), ...emMoedaDaConta(contasC, movimentosEmprestimos(emprestimos, (c) => contaDaLista(contasC, c))), ...movimentosAportes(aportes, contasC, (c) => contaDaLista(contasC, c))].sort((a, b) => b.data.localeCompare(a.data)), receber);
  const saldoContas = saldoTotal(resumoContas);
  const naPlataforma = saldoPorDisponibilidade(resumoContas).naPlataforma;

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

  // Per product: sales minus product cost minus that product's marketing (ads and operation).
  const produtos = useMemo(() => {
    const m = new Map<string, { produto: string; categoria: Categoria; qtd: number; receita: number; custo: number; marketing: number }>();
    const de = (produto: string, categoria: Categoria) => { const e = m.get(produto) ?? { produto, categoria, qtd: 0, receita: 0, custo: 0, marketing: 0 }; m.set(produto, e); return e; };
    for (const v of V) { const e = de(v.produto, v.categoria); e.qtd += v.qtd; e.receita += v.qtd * v.preco; e.custo += v.qtd * v.custo; }
    for (const d of D) { const p = produtoDaDespesaMkt(d); if (p) de(p, "Marketing Digital").marketing += d.valor; }
    return [...m.values()].map((p) => { const lucro = p.receita - p.custo - p.marketing; return { ...p, lucro, margem: p.receita ? lucro / p.receita : lucro < 0 ? -1 : 0 }; }).sort((a, b) => b.receita - a.receita || b.lucro - a.lucro);
  }, [V, D]);

  const porCat = [...new Set([...cats.receitas, ...produtos.map((p) => p.categoria)])].map((c) => ({ name: c, value: produtos.filter((p) => p.categoria === c).reduce((s, p) => s + p.receita - p.custo, 0) })).filter((c) => c.value > 0);
  const porTipo = [...new Set([...cats.despesas, ...D.map((d) => d.tipo)])].map((t) => ({ name: t, value: D.filter((d) => d.tipo === t).reduce((s, d) => s + d.valor, 0) })).filter((c) => c.value > 0);
  const recentes = [...V.map((v) => ({ id: v.id, data: v.data, nome: `${v.produto} ×${v.qtd}`, valor: v.qtd * v.preco, tipo: "venda" as const })),
    ...Dp.map((d) => ({ id: d.id, data: d.data, nome: d.descricao, valor: -d.valor, tipo: "despesa" as const }))].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 12);

  /* ---------- forecast, alerts and goals ---------- */
  const receberAbertos = futuro.map((r) => ({ cliente: r.cliente, descricao: r.descricao, vencimento: r.vencimento, resta: restaDe(r) }));
  const emprestimosAbertos = emprestimos.filter((e) => !e.quitado).map((e) => ({ pessoa: e.pessoa, vencimento: e.vencimento, resta: calcularEmprestimo(e, hoje).resta }));
  // Bills in another currency enter the forecast at today's rate.
  const pagarHoje = pagar.map((c) => (c.pagoEm ? c : emReaisHoje(c, cotacaoMoeda)));
  const recorrentesHoje = recorrentes.map((r) => emReaisHoje(r, cotacaoMoeda));
  const fluxo30 = projetarFluxo({ saldoAtual: saldoContas, hoje, dias: 30, receber: receberAbertos, pagar: pagarHoje, recorrentes: recorrentesHoje, emprestimos: emprestimosAbertos });
  const roasBaixo = roasAbaixoDaMeta(mkt, metasMkt, hoje);
  const pagarAlerta = vencendo(pagarHoje, hoje, 7);
  const pagarVencidas = pagar.filter((c) => !c.pagoEm && c.vencimento < hoje).length;
  const estoqueBaixo = estoque.filter((p) => (p.minimo ?? 5) > 0 && p.qtd <= (p.minimo ?? 5));
  const mesAtual = hoje.slice(0, 7);
  const dreAtual = dreDoMes(todasV, todasD, mesAtual);
  const metaAtual = metaDoMes(metas, mesAtual);

  // One automatic backup copy per day in this browser, a few seconds after everything has loaded.
  const tudoCarregado = ready && contasOk && empOk && aportesOk && pagarOk && recOk && contatosOk && !!user;
  const copiaFeita = useRef(false);
  useEffect(() => {
    if (!tudoCarregado || copiaFeita.current || !user?.email) return;
    copiaFeita.current = true;
    const t = setTimeout(() => { void copiaDiaria(coletarBackup(localStorage, user.email ?? "", new Date().toISOString()), hojeLocal()); }, 4000);
    return () => clearTimeout(t);
  }, [tudoCarregado, user]);

  // Home-screen shortcut "Novo lançamento" opens the app with ?novo=1.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.get("novo") === "1") { setModal(true); u.searchParams.delete("novo"); window.history.replaceState(null, "", u.pathname + u.search + u.hash); }
  }, []);

  const nomeConta = useCallback((id?: string) => contas.find((c) => c.id === contaDaLista(contas, id))?.nome ?? "—", [contas]);
  const planilhas = () => montarPlanilhas({
    nomeConta, vendas: todasV, despesas: todasD, transf,
    saldos: resumoContas.map((r) => ({ nome: r.conta.nome, tipo: ehEstrangeira(r.conta) ? `${r.conta.tipo} (${moedaDe(r.conta)}, saldo ≈ R$ ${r.saldoBRL.toFixed(2)})` : r.conta.tipo, inicial: r.conta.inicial, entrou: r.entrou, saiu: r.saiu, saldo: r.saldo })),
    receber: receber.map((r) => ({ cliente: r.cliente, descricao: r.descricao, vencimento: r.vencimento, valor: r.valor, pago: r.valor - restaDe(r), resta: restaDe(r) })),
    pagar, estoque,
    emprestimos: emprestimos.map((e) => { const c = calcularEmprestimo(e, hoje); return { pessoa: e.pessoa, valor: e.valor, data: e.data, vencimento: e.vencimento, juros: e.juros, pago: c.pago, resta: c.resta, status: c.status }; }),
    marketing: mkt, pedidos: pedidosLimpos, contatos,
    dre: ultimosMeses(mesAtual, 24).map((m) => dreDoMes(todasV, todasD, m)),
  });
  const nomesClientes = [...new Set([...contatos.filter((c) => c.tipo !== "fornecedor").map((c) => c.nome), ...receber.map((r) => r.cliente)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const nomesFornecedores = [...new Set([...contatos.filter((c) => c.tipo !== "cliente").map((c) => c.nome), ...pagar.map((c) => c.fornecedor ?? ""), ...pedidos.map((p) => p.supplier ?? "")])].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
  /** Launches a statement line on its account and returns the id of the movement it created.
   * The line's amount is in the account's currency: on a foreign account it is converted to reais by the account rate.
   * "Entrada de capital" lines become a capital entry (not revenue). */
  function lancarDoExtrato(l: LinhaExtrato, conta: string, categoria: string): string {
    const id = uid();
    const { reais, moeda } = valoresDoExtrato(l.valor, contasC.find((x) => x.id === conta));
    if (categoria === CAPITAL && l.valor > 0) {
      setAportes((s) => [...s, criarAporte({ id, data: l.data, tipo: "investimento", origem: l.descricao, valor: l.valor, conta })]);
      return "apt" + id;
    }
    if (l.valor >= 0) {
      setVendas((s) => [...s, { id, data: l.data, produto: l.descricao, categoria, qtd: 1, preco: reais, custo: 0, conta, baixa: SEM_BAIXA, ...(moeda !== undefined ? { valorMoeda: moeda } : {}) }]);
      return "v" + id;
    }
    setDespesas((s) => [...s, { id, data: l.data, descricao: l.descricao, tipo: categoria, valor: reais, conta, ...(moeda !== undefined ? { valorMoeda: moeda } : {}) }]);
    return "d" + id;
  }

  const { alternar } = useTema();
  const sair = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const secoes: readonly (readonly [Aba, string, typeof LayoutDashboard, number?])[] = [
    ["painel", "Painel", LayoutDashboard],
    ["saude", "Saúde da empresa", HeartPulse],
    ["movimentacoes", "Movimentações", Repeat],
    ["transacoes", "Transações", ArrowLeftRight],
    ["contas", "Contas", Wallet],
    ["pagar", "Contas a pagar", CalendarClock, pagarVencidas],
    ["receber", "Contas a receber", HandCoins, futuro.length],
    ["fluxo", "Fluxo de caixa", LineChart],
    ["conciliacao", "Conciliação", ScanSearch],
    ["estoque", "Produtos", Package],
    ["pedidos", "Pedidos", ShoppingCart],
    ["contatos", "Clientes e fornecedores", Users],
    ["emprestimos", "Empréstimos", Landmark],
    ["marketing", "Marketing digital", Megaphone],
    ["relatorios", "Relatórios", FileBarChart],
    ["categorias", "Categorias", Tags],
    ["dados", "Dados e backup", DatabaseBackup],
  ];

  return (
    <CatsCtx.Provider value={cats}><ContasCtx.Provider value={contasC}><MercadoCtx.Provider value={mercado}><FormasCtx.Provider value={formas}>
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex flex-col md:flex-row">
        <aside className="shrink-0 border-b border-border bg-card/60 md:sticky md:top-0 md:flex md:h-screen md:w-56 md:flex-col md:border-b-0 md:border-r">
          <div className="hidden px-5 pb-2 pt-6 md:block">
            <p className="text-xs uppercase tracking-widest text-primary">Gestão financeira</p>
            <h1 className="font-display text-xl font-bold">Gastos & Lucros</h1>
          </div>
          <nav aria-label="Seções do painel" className="flex max-w-full gap-1 overflow-x-auto p-2 md:min-h-0 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-hidden md:p-3">
            {secoes.map(([k, l, Icone, n]) => (
              <button key={k} onClick={() => setAba(k)} aria-current={aba === k ? "page" : undefined} className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${aba === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                <Icone size={17} className="shrink-0" />
                <span className="truncate">{l}</span>
                {!!n && (k === "pagar"
                  ? <span className={`ml-auto rounded-full px-1.5 text-xs ${aba === k ? "bg-primary-foreground/20" : "bg-destructive/15 text-destructive"}`} title={`${n} vencida(s)`}>{n}</span>
                  : <span className="ml-auto text-xs opacity-80">({n})</span>)}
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
            {COM_PERIODO.has(aba) && <DatePeriodFilter periodo={periodo} intervalo={intervalo} onChange={(p, custom) => { if (custom) setPersonalizado(custom); setPeriodo(p); }} />}
            {NOVA_ABA.has(aba) && <button onClick={() => setModal(true)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={16} />Nova transação</button>}
            <button onClick={alternar} aria-label="Alternar entre tema claro e escuro" className="rounded-lg border border-input px-3 py-2 text-muted-foreground hover:text-foreground md:hidden"><Sun size={16} className="dark:hidden" /><Moon size={16} className="hidden dark:block" /></button>
            <button onClick={sair} className="rounded-lg border border-input px-3 py-2 text-sm text-muted-foreground hover:text-foreground md:hidden" title={user?.email ?? ""}>Sair</button>
          </div>
        </header>

        {aba === "movimentacoes" && <MovimentacoesTab vendas={V} despesas={D} />}
        {aba === "contas" && <ContasTab contas={contas} setContas={setContas} transf={transf} setTransf={setTransf} despesas={todasD} resumo={resumoContas} onRetirada={(d) => setDespesas((s) => [...s, d])} onExcluirRetirada={excluirDespesa} onEditarRetirada={(d) => setDespesas((s) => s.map((x) => (x.id === d.id ? d : x)))} aportes={aportes} setAportes={setAportes} onLancarExtrato={lancarDoExtrato} />}
        {aba === "estoque" && <ProdutosTab itens={estoque} setItens={setEstoque} contas={contas} formas={formas} hoje={hojeLocal} compra={COMPRA} onCompra={(d) => setDespesas((x) => [d, ...x])} />}
        {aba === "transacoes" && <TransacoesTab vendas={vendas} recebidas={vendasRecebidas} vendasMkt={vendasMkt} despesas={despesas} despMkt={despMkt} transf={transf}
          contas={contas} contaPadrao={contas[0]?.id ?? ""} categorias={cats.receitas} tipos={cats.despesas} formas={formas} noPeriodo={(d) => dentroPeriodo(d, intervalo)}
          onEditVenda={editarVenda} onDelVenda={excluirVenda}
          onEditDespesa={(d) => setDespesas((s) => s.map((x) => x.id === d.id ? d : x))} onDelDespesa={excluirDespesa}
          onDelTransf={(id) => setTransf((s) => s.filter((x) => x.id !== id))}
          clientes={nomesClientes} onEditClienteFiado={(pagId, cliente) => setReceber((s) => s.map((r) => (r.pagamentos.some((p) => p.id === pagId) ? { ...r, cliente } : r)))} />}
        {aba === "marketing" && <>
          {mktErro && <p className="mb-4 text-sm text-destructive">{mktErro}</p>}
          <MarketingTab itens={mkt} prods={mktProds} acoes={mktAcoes} metas={metasMkt} setMetas={setMetasMkt} />
        </>}
        {aba === "pedidos" && <Pedidos products={estoque.map((e) => ({ id: e.id, name: e.produto, cost_price: e.custo, price: e.preco }))} />}
        {aba === "categorias" && <CategoriasTab cats={cats} setCats={setCats} formas={formas} setFormas={setFormas} />}
        {aba === "receber" && <ReceberTab itens={receber} setItens={setReceber} onExcluir={excluirReceber} estoque={estoque} onVendaFiado={registrarVenda} />}
        {aba === "emprestimos" && <EmprestimosTab hoje={hojeLocal()} itens={emprestimos} setItens={setEmprestimos} contas={contas} />}
        {aba === "pagar" && <ContasPagarTab itens={pagar} setItens={setPagar} recorrentes={recorrentes} setRecorrentes={setRecorrentes} fornecedores={nomesFornecedores} onPagar={pagarContaPagar} onDesfazer={desfazerContaPagar} />}
        {aba === "saude" && <SaudeTab resumo={resumoContas} vendas={todasV} despesas={todasD} receber={receberAbertos} emprestimosAReceber={emprestimosAbertos.reduce((s, e) => s + e.resta, 0)}
          estoque={estoque} pagar={pagar} primeiroNegativo={fluxo30.primeiroNegativo} limites={limites} setLimites={setLimites} onIr={setAba} />}
        {aba === "fluxo" && <FluxoTab saldoAtual={saldoContas} receber={receberAbertos} pagar={pagarHoje} recorrentes={recorrentesHoje} emprestimos={emprestimosAbertos} />}
        {aba === "conciliacao" && <ConciliacaoTab resumo={resumoContas} conciliados={conciliados} setConciliados={setConciliados} onLancar={lancarDoExtrato} />}
        {aba === "contatos" && <ContatosTab contatos={contatos} setContatos={setContatos} vendas={vendas} receber={receber} pagar={pagar} pedidos={pedidosLimpos} />}
        {aba === "relatorios" && <RelatoriosTab vendas={todasV} despesas={todasD} estoque={estoque} metas={metas} setMetas={setMetas} configPE={configPE} setConfigPE={setConfigPE} tiposDespesa={cats.despesas}
          extrasPDF={{ usuario: user?.email ?? "", saldos: resumoContas.map((r) => ({ nome: r.conta.nome, saldo: r.saldo })), pagar: pagar.filter((c) => !c.pagoEm).sort((a, b) => a.vencimento.localeCompare(b.vencimento)), receber: [...receberAbertos].sort((a, b) => a.vencimento.localeCompare(b.vencimento)) }} />}
        {aba === "dados" && <DadosTab usuario={user?.email ?? ""} extras={() => ({ marketing: mkt, produtosMarketing: mktProds, pedidos: pedidosLimpos })} planilhas={planilhas}
          lixeira={auditoria.lixeira} historico={auditoria.historico} onRestaurar={restaurar} onExcluirDeVez={auditoria.excluirDeVez} onEsvaziar={auditoria.esvaziar} />}
        {aba === "painel" && <>
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <Kpi ocultavel="painel:Saldo total" label="Saldo total" value={brl(saldoContas)} sub={naPlataforma ? `${brl(saldoContas - naPlataforma)} disponível · ${brl(naPlataforma)} nas plataformas` : `${contas.length} conta(s) · tudo que já entrou`} icon={<Wallet size={18} />} tone={saldoContas >= 0 ? "text-primary" : "text-destructive"} />
          <Kpi ocultavel="painel:Receita" label="Receita" value={brl(receita)} icon={<TrendingUp size={18} />} tone="text-primary" />
          <Kpi ocultavel="painel:Custo dos produtos" label="Custo dos produtos" value={brl(cmv)} icon={<TrendingDown size={18} />} tone="text-accent" />
          <Kpi ocultavel="painel:Despesas" label="Despesas" value={brl(desp)} icon={<TrendingDown size={18} />} tone="text-destructive" />
          <Kpi ocultavel="painel:Lucro líquido" label="Lucro líquido" value={brl(liquido)} sub={distribuido ? `Distribuído: ${brl(distribuido)} · Retido: ${brl(liquido - distribuido)}` : undefined} icon={<Wallet size={18} />} tone={liquido >= 0 ? "text-primary" : "text-destructive"} />
          <Kpi ocultavel="painel:Margem líquida" label="Margem líquida" value={receita ? pct(liquido / receita) : "—"} sub={`Bruta: ${receita ? pct(bruto / receita) : "—"}`} icon={<Percent size={18} />} tone="text-chart-3" />
        </section>

        <Avisos hoje={hoje} pagar={pagarAlerta} receberVencidos={futuro.filter((r) => r.vencimento < hoje).map((r) => ({ id: r.id, cliente: r.cliente, resta: restaDe(r), vencimento: r.vencimento }))}
          estoqueBaixo={estoqueBaixo} caixaNegativo={fluxo30.primeiroNegativo} onIr={setAba} roasBaixo={roasBaixo}
          abaixoDoMinimo={limites.caixaMinimo !== undefined && saldoContas < limites.caixaMinimo ? { saldo: saldoContas, minimo: limites.caixaMinimo } : null} />
        <MetasDoMes faturamento={progressoMeta(metaAtual.faturamento, dreAtual.receita, hoje, mesAtual)} lucro={progressoMeta(metaAtual.lucro, dreAtual.liquido, hoje, mesAtual)} onIr={() => setAba("relatorios")} />

        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          <Card title="Receita × Gastos × Lucro por mês" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={porMes}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="mes" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} width={64} tickFormatter={(v: number) => v.toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 })} />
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
                    <th className="py-2">Produto</th><th>Categoria</th><th className="text-right">Qtd</th><th className="text-right">Receita</th><th className="text-right">Custo</th><th className="text-right">Anúncios / operação</th><th className="text-right">Lucro</th><th className="w-48 pl-6">Margem</th>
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
                      <td className="text-right text-muted-foreground">{p.marketing ? brl(p.marketing) : "—"}</td>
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
            <p className="mt-3 text-xs text-muted-foreground">Lucro = receita − custo do produto − anúncios e operação do marketing desse produto. Verde ≥ 40% · Amarelo 10–40% · Vermelho &lt; 10%. Venda de dólar costuma ter margem baixa e alto volume.</p>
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
                    <button aria-label="Excluir" onClick={() => r.tipo === "venda" ? excluirVenda(r.id) : excluirDespesa(r.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        </>}
        <footer className="mt-8 flex justify-between text-xs text-muted-foreground">
          <span>Dados salvos na sua conta e sincronizados entre aparelhos. Itens excluídos ficam 30 dias na lixeira (Dados e backup).</span>
        </footer>
        </div>
      </div>

      {modal && <Modal onClose={() => setModal(false)} produtos={[...new Set(vendas.map((v) => v.produto))]}
        estoque={estoque} onVenda={registrarVenda} onDespesa={(d) => setDespesas((s) => [...s, d])} onTransf={(t) => setTransf((s) => [...s, t])}
        clientes={nomesClientes} fornecedores={nomesFornecedores} onContaPagar={(c) => setPagar((s) => [...s, c])} />}

      {!modal && <button onClick={() => setModal(true)} aria-label="Novo lançamento" className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg md:hidden"><Plus size={26} /></button>}
    </div>
    </FormasCtx.Provider></MercadoCtx.Provider></ContasCtx.Provider></CatsCtx.Provider>
  );
}
