import { useContext, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Percent, Plus, ShoppingCart, Sparkles, Target, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { gerarResumoSemanal } from "@/lib/marketing-summary.functions";
import { supabase } from "@/integrations/supabase/client";
import { brl, cotacaoFmt, dinheiro, hojeLocal, pct, r2 } from "@/lib/formatar";
import { ehEstrangeira, moedaDe, simboloDe } from "@/lib/account-balances";
import { gravarExtra, lerExtra, metaDoProduto, porProduto as calcularPorProduto, roasAbaixoDaMeta, type MetasMkt } from "@/lib/marketing-metricas";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { ContaSelect } from "@/components/painel/contexto";
import { Card, Kpi } from "@/components/painel/ui";
import { inp2, type Mkt } from "@/components/painel/tipos";
import { ImportarMetricas } from "@/components/painel/marketing-importar";

export type MktAcoes = { addLanc: (m: Omit<Mkt, "id">) => Promise<void>; addVarios: (m: Omit<Mkt, "id">[]) => Promise<boolean>; delLanc: (id: string) => Promise<void>; delVarios: (ids: string[]) => Promise<boolean>; addProd: (n: string) => Promise<void>; delProd: (n: string) => Promise<void> };
export function MarketingTab({ itens, prods, acoes, metas, setMetas }: { itens: Mkt[]; prods: string[]; acoes: MktAcoes; metas: MetasMkt; setMetas: React.Dispatch<React.SetStateAction<MetasMkt>> }) {
  const hoje = hojeLocal();
  const contas = useContext(ContasCtx);
  const mercado = useContext(MercadoCtx);
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [novoProd, setNovoProd] = useState("");
  // Ads usually go through the foreign-currency account (e.g. Kast in dollars for Facebook Ads).
  const contaAdsPadrao = (contas.find(ehEstrangeira) ?? contas[0])?.id ?? "";
  const [contaAdsEscolhida, setContaAds] = useState(contaAdsPadrao);
  // An account removed (or not loaded yet) falls back to the default instead of saving a dead id.
  const contaAds = contas.some((c) => c.id === contaAdsEscolhida) ? contaAdsEscolhida : contaAdsPadrao;
  const [adsTxt, setAdsTxt] = useState("");
  const [cotTxt, setCotTxt] = useState<string | null>(null);
  const contaDeAds = contas.find((c) => c.id === contaAds);
  const adsEstrangeiro = ehEstrangeira(contaDeAds);
  const moedaAds = moedaDe(contaDeAds);
  const cotSugerida = contaDeAds?.cotacao ?? mercado?.moedas[moedaAds]?.valor;
  const cotAtual = cotTxt ?? (cotSugerida ? String(+cotSugerida.toFixed(4)) : "");
  const adsEmReais = adsEstrangeiro ? (Number(adsTxt) || 0) * (Number(cotAtual) || 0) : Number(adsTxt) || 0;

  const doMes = itens.filter((i) => i.data.startsWith(mes)).sort((a, b) => b.data.localeCompare(a.data));
  const fat = doMes.reduce((s, i) => s + i.faturamento, 0), ads = doMes.reduce((s, i) => s + i.anuncios, 0), op = doMes.reduce((s, i) => s + i.operacao, 0);
  const vendasMes = doMes.reduce((s, i) => s + (lerExtra(i.obs).extra.vendas ?? 0), 0);
  const lucro = fat - ads - op;
  const porProd = calcularPorProduto(doMes, prods);
  const alertas = roasAbaixoDaMeta(itens, metas, hoje);

  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const n = (k: string) => Number(f.get(k) || 0);
    const conta = String(f.get("conta"));
    const adsMoeda = Number(adsTxt) || 0, cot = Number(cotAtual) || 0;
    if (adsEstrangeiro && adsMoeda > 0 && !(cot > 0)) return alert("Informe a cotação usada nos anúncios.");
    const anuncios = adsEstrangeiro ? r2(adsMoeda * cot) : adsMoeda;
    const obs = gravarExtra(String(f.get("obs") ?? ""), {
      contaAds: anuncios > 0 && contaAds && contaAds !== conta ? contaAds : undefined,
      ads: adsEstrangeiro && adsMoeda > 0 ? adsMoeda : undefined,
      cot: adsEstrangeiro && adsMoeda > 0 ? cot : undefined,
      vendas: n("vendas") || undefined,
    });
    void acoes.addLanc({ data: String(f.get("data")), produto: String(f.get("produto")), faturamento: n("faturamento"), anuncios, operacao: n("operacao"), obs, conta });
    const form = e.currentTarget; ["faturamento", "operacao", "obs", "vendas"].forEach((k) => { (form.elements.namedItem(k) as HTMLInputElement).value = ""; });
    setAdsTxt("");
  }
  function salvarMeta(produto: string | null, valor: string) {
    const v = Number(valor.replace(",", "."));
    setMetas((m) => {
      if (produto === null) return { ...m, roasMinimo: v > 0 ? v : undefined };
      const pp = { ...m.porProduto };
      if (v > 0) pp[produto] = v; else delete pp[produto];
      return { ...m, porProduto: pp };
    });
  }
  const tone = (v: number) => (v >= 0 ? "text-primary" : "text-destructive");
  const nomeConta = (id: string) => contas.find((c) => c.id === id);
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Mês:</span><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="rounded-lg border border-input bg-card px-3 py-2" /></div>
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Kpi label="Faturamento" value={brl(fat)} icon={<TrendingUp size={18} />} tone="text-primary" />
        <Kpi label="Gasto em anúncios" value={brl(ads)} icon={<TrendingDown size={18} />} tone="text-accent" />
        <Kpi label="Gasto de operação" value={brl(op)} icon={<TrendingDown size={18} />} tone="text-destructive" />
        <Kpi label={lucro >= 0 ? "Lucro" : "Prejuízo"} value={brl(lucro)} sub={fat ? `Margem ${pct(lucro / fat)}` : undefined} icon={<Wallet size={18} />} tone={tone(lucro)} />
        <Kpi label="ROAS" value={ads ? `${(fat / ads).toFixed(2)}x` : "—"} sub={metas.roasMinimo ? `Meta ${metas.roasMinimo.toFixed(2)}x` : "Faturamento ÷ anúncios"} icon={<Percent size={18} />} tone={ads && metas.roasMinimo && fat / ads < metas.roasMinimo ? "text-destructive" : "text-chart-3"} />
        <Kpi label="Custo por venda" value={vendasMes && ads ? brl(ads / vendasMes) : "—"} sub={vendasMes ? `${vendasMes} venda(s) · ticket ${brl(fat / vendasMes)}` : "Informe as vendas do dia"} icon={<ShoppingCart size={18} />} tone="text-chart-3" />
      </section>
      {alertas.length > 0 && <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><AlertTriangle size={16} />ROAS abaixo da meta nos últimos 7 dias</p>
        <ul className="mt-2 grid gap-1 text-sm md:grid-cols-2">{alertas.map((a) => <li key={a.produto}><b>{a.produto}</b>: {a.roas.toFixed(2)}x (meta {a.meta.toFixed(2)}x) · {brl(a.anuncios)} em anúncios para {brl(a.faturamento)} de faturamento</li>)}</ul>
      </div>}
      <ResumoIA itens={itens} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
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
          <Card title="Meta de ROAS">
            <label className="flex items-center gap-2 text-sm"><Target size={16} className="text-chart-3" />ROAS mínimo para todos
              <input key={metas.roasMinimo ?? "x"} type="number" min="0" step="0.1" placeholder="Ex.: 2" defaultValue={metas.roasMinimo} onBlur={(e) => salvarMeta(null, e.target.value)} className={`${inp2} max-w-24`} aria-label="ROAS mínimo para todos os produtos" /></label>
            <p className="mt-2 text-xs text-muted-foreground">Produtos abaixo da meta nos últimos 7 dias aparecem em vermelho aqui e nos Avisos do Painel. Dá para definir uma meta por produto na tabela abaixo.</p>
          </Card>
        </div>
        <Card title="Lançamento do dia" className="lg:col-span-2">
          <form onSubmit={add} className="grid gap-2 md:grid-cols-3 md:items-end">
            <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
            <label className="text-sm">Produto
              <select name="produto" required className={inp2}>{prods.map((p) => <option key={p}>{p}</option>)}</select></label>
            <label className="text-sm">Faturamento entra na conta<ContaSelect name="conta" /></label>
            <label className="text-sm">Faturamento (R$)<input name="faturamento" type="number" min="0" step="any" className={inp2} /></label>
            <label className="text-sm">Vendas (qtd)<input name="vendas" type="number" min="0" step="1" placeholder="Opcional" className={inp2} /></label>
            <label className="text-sm">Operação (R$)<input name="operacao" type="number" min="0" step="any" className={inp2} /></label>
            <label className="text-sm">Anúncios pagos pela conta<ContaSelect value={contaAds} onChange={(v) => { setContaAds(v); setCotTxt(null); }} /></label>
            <label className="text-sm">Anúncios ({simboloDe(moedaAds)})<input name="anuncios" type="number" min="0" step="any" value={adsTxt} onChange={(e) => setAdsTxt(e.target.value)} className={inp2} /></label>
            {adsEstrangeiro ? <label className="text-sm">Cotação (R$ por {simboloDe(moedaAds)} 1)<input type="number" min="0.0001" step="any" value={cotAtual} onChange={(e) => setCotTxt(e.target.value)} className={inp2} /></label> : <span className="hidden md:block" />}
            {adsEstrangeiro && Number(adsTxt) > 0 && <p className="text-xs text-muted-foreground md:col-span-3">Saem {dinheiro(Number(adsTxt), moedaAds)} de {contaDeAds?.nome} e entram no resultado como <b className="text-foreground">{brl(adsEmReais)}</b> (R$ {cotacaoFmt(Number(cotAtual) || 0)} por {simboloDe(moedaAds)}).</p>}
            <label className="text-sm md:col-span-3">Observação<input name="obs" placeholder="Ex.: campanha nova, criativo X" className={inp2} /></label>
            <button disabled={!prods.length} className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground disabled:opacity-40 md:col-span-3">{prods.length ? "Registrar dia" : "Cadastre um produto primeiro"}</button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Os totais entram no Painel: faturamento como receita de "Marketing Digital" e os gastos como despesas. Anúncios em outra moeda saem dessa conta na moeda dela e entram no resultado em reais.</p>
        </Card>
      </div>
      <ImportarMetricas itens={itens} prods={prods} addVarios={acoes.addVarios} addProd={acoes.addProd} delVarios={acoes.delVarios} />
      <Card title="Resultado por produto no mês">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Produto</th><th className="text-right">Faturamento</th><th className="text-right">Anúncios</th><th className="text-right">Operação</th><th className="text-right">Lucro/Prejuízo</th><th className="text-right">Vendas</th><th className="text-right">Custo/venda</th><th className="text-right">ROAS</th><th className="text-right">Meta ROAS</th></tr></thead>
          <tbody>{porProd.map((x) => {
            const meta = metaDoProduto(metas, x.p);
            const abaixo = !!meta && x.a > 0 && x.roas < meta;
            return <tr key={x.p} className="border-b border-border/50"><td className="py-2 font-medium">{x.p}</td><td className="text-right">{brl(x.f)}</td><td className="text-right text-muted-foreground">{brl(x.a)}</td><td className="text-right text-muted-foreground">{brl(x.o)}</td><td className={`text-right font-semibold ${tone(x.lucro)}`}>{brl(x.lucro)}</td>
              <td className="text-right">{x.vendas || "—"}</td><td className="text-right">{x.cpa !== null ? brl(x.cpa) : "—"}</td>
              <td className={`text-right ${abaixo ? "font-semibold text-destructive" : ""}`}>{x.a ? `${x.roas.toFixed(2)}x` : "—"}</td>
              <td className="pl-2 text-right"><input key={`${x.p}:${metas.porProduto[x.p] ?? ""}`} type="number" min="0" step="0.1" defaultValue={metas.porProduto[x.p]} placeholder={metas.roasMinimo ? metas.roasMinimo.toFixed(1) : "—"} onBlur={(e) => salvarMeta(x.p, e.target.value)} aria-label={`Meta de ROAS de ${x.p}`} className="w-20 rounded-md border border-input bg-background px-2 py-1 text-right text-sm" /></td></tr>;
          })}</tbody>
        </table></div>
      </Card>
      <Card title="Diário do mês">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>Produto</th><th className="text-right">Faturamento</th><th className="text-right">Anúncios</th><th className="text-right">Operação</th><th className="text-right">Resultado do dia</th><th></th></tr></thead>
          <tbody>{doMes.map((i) => { const l = i.faturamento - i.anuncios - i.operacao; const { texto, extra } = lerExtra(i.obs); const cAds = nomeConta(extra.contaAds || i.conta); return (
            <tr key={i.id} className="border-b border-border/50"><td className="py-2">{i.data.split("-").reverse().join("/")}</td><td>{i.produto}{texto && <span className="block text-xs text-muted-foreground">{texto}</span>}{extra.vendas ? <span className="block text-xs text-muted-foreground">{extra.vendas} venda(s)</span> : null}</td><td className="text-right">{brl(i.faturamento)}</td>
              <td className="text-right text-muted-foreground">{brl(i.anuncios)}{extra.ads ? <span className="block text-xs">{dinheiro(extra.ads, moedaDe(cAds))}{extra.cot ? ` × ${cotacaoFmt(extra.cot)}` : ""}{cAds ? ` · ${cAds.nome}` : ""}</span> : null}</td><td className="text-right text-muted-foreground">{brl(i.operacao)}</td>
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
