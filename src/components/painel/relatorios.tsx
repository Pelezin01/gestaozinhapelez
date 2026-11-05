import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileDown, Target } from "lucide-react";
import { brl, hojeLocal, mesCurto, mesLongo, pct, somarMeses } from "@/lib/formatar";
import {
  dreDoMes, metaDoMes, pontoEquilibrio, produtosParados, progressoMeta, rankingProdutos, ultimosMeses, variacao,
  type ConfigPE, type DespesaR, type LinhaDRE, type Metas, type VendaR,
} from "@/lib/relatorios";
import { baixarArquivo } from "@/lib/exportar";
import type { DadosPDF } from "@/lib/pdf";
import { avisar } from "@/lib/avisar";
import { foraDoResultado } from "@/lib/resultado";
import { Card } from "@/components/painel/ui";
import { inp2 } from "@/components/painel/tipos";

type Secao = "dre" | "metas" | "ranking" | "pe";
const SECOES: [Secao, string][] = [["dre", "DRE mensal"], ["metas", "Metas"], ["ranking", "Ranking de produtos"], ["pe", "Ponto de equilíbrio"]];

export function RelatoriosTab(props: {
  vendas: VendaR[]; despesas: DespesaR[]; estoque: { id: string; produto: string; qtd: number; custo: number }[];
  metas: Metas; setMetas: React.Dispatch<React.SetStateAction<Metas>>;
  configPE: ConfigPE; setConfigPE: React.Dispatch<React.SetStateAction<ConfigPE>>;
  tiposDespesa: string[];
  extrasPDF: Pick<DadosPDF, "saldos" | "pagar" | "receber" | "usuario">;
}) {
  const hoje = hojeLocal();
  const [secao, setSecao] = useState<Secao>("dre");
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [gerando, setGerando] = useState(false);
  const [erroPDF, setErroPDF] = useState("");

  async function pdf() {
    setGerando(true); setErroPDF("");
    try {
      const { gerarPDF } = await import("@/lib/pdf");
      const blob = await gerarPDF({
        mes, geradoEm: new Date().toLocaleString("pt-BR"), dre: ultimosMeses(mes, 6).map((m) => dreDoMes(props.vendas, props.despesas, m)),
        anoAnterior: dreDoMes(props.vendas, props.despesas, somarMeses(mes, -12)), ranking: rankingProdutos(props.vendas, `${mes}-01`, `${mes}-31`), ...props.extrasPDF,
      });
      baixarArquivo(blob, `relatorio-${mes}.pdf`);
      avisar("sucesso", "PDF gerado", `Relatório de ${mesLongo(mes)} baixado.`);
    } catch { setErroPDF("Não foi possível gerar o PDF. Tente de novo."); }
    setGerando(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {SECOES.map(([k, l]) => <button key={k} onClick={() => setSecao(k)} aria-pressed={secao === k} className={`rounded-full border px-3 py-1.5 text-sm ${secao === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>{l}</button>)}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">Mês<input type="month" value={mes} onChange={(e) => setMes(e.target.value || hoje.slice(0, 7))} className="rounded-lg border border-input bg-card px-3 py-2 text-foreground" /></label>
          <button onClick={() => void pdf()} disabled={gerando} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"><FileDown size={16} />{gerando ? "Gerando…" : "Baixar PDF"}</button>
        </div>
      </div>
      {erroPDF && <p role="alert" className="text-sm text-destructive">{erroPDF}</p>}
      {secao === "dre" && <DRE vendas={props.vendas} despesas={props.despesas} mes={mes} />}
      {secao === "metas" && <MetasSecao vendas={props.vendas} despesas={props.despesas} mes={mes} hoje={hoje} metas={props.metas} setMetas={props.setMetas} />}
      {secao === "ranking" && <Ranking vendas={props.vendas} estoque={props.estoque} mes={mes} hoje={hoje} />}
      {secao === "pe" && <PontoEquilibrio vendas={props.vendas} despesas={props.despesas} mes={mes} cfg={props.configPE} setCfg={props.setConfigPE} tipos={props.tiposDespesa} />}
    </div>
  );
}

function Variacao({ atual, anterior, inverso = false }: { atual: number; anterior: number; inverso?: boolean }) {
  const v = variacao(atual, anterior);
  if (v === null) return <span className="text-muted-foreground">—</span>;
  const bom = inverso ? v <= 0 : v >= 0;
  return <span className={bom ? "text-primary" : "text-destructive"}>{v >= 0 ? "▲" : "▼"} {Math.abs(v * 100).toFixed(1)}%</span>;
}

function DRE({ vendas, despesas, mes }: { vendas: VendaR[]; despesas: DespesaR[]; mes: string }) {
  const [abrirDesp, setAbrirDesp] = useState(false);
  const linhas = useMemo(() => ultimosMeses(mes, 12).map((m) => dreDoMes(vendas, despesas, m)), [vendas, despesas, mes]);
  const atual = linhas[linhas.length - 1]!, ant = linhas[linhas.length - 2]!;
  const anoAnt = dreDoMes(vendas, despesas, somarMeses(mes, -12));
  const tipos = [...new Set(linhas.flatMap((l) => Object.keys(l.porTipo)))].sort((a, b) => (atual.porTipo[b] ?? 0) - (atual.porTipo[a] ?? 0));
  const linha = (rot: string, f: (l: LinhaDRE) => number, forte = false, inverso = false) => (
    <tr className={`border-b border-border/50 ${forte ? "font-semibold" : ""}`}>
      <td className="sticky left-0 bg-card py-2 pr-4">{rot}</td>
      {linhas.map((l) => <td key={l.mes} className={`whitespace-nowrap px-2 text-right ${l.mes === mes ? "bg-primary/5" : ""} ${forte && f(l) < 0 ? "text-destructive" : ""}`}>{brl(f(l))}</td>)}
      <td className="whitespace-nowrap px-2 text-right text-xs"><Variacao atual={f(atual)} anterior={f(ant)} inverso={inverso} /></td>
      <td className="whitespace-nowrap px-2 text-right text-xs"><Variacao atual={f(atual)} anterior={f(anoAnt)} inverso={inverso} /></td>
    </tr>
  );
  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {([["Receita", atual.receita, ant.receita, false], ["Lucro bruto", atual.bruto, ant.bruto, false], ["Despesas", atual.despesas, ant.despesas, true], ["Lucro líquido", atual.liquido, ant.liquido, false]] as const).map(([r, a, b, inv]) => (
          <div key={r} className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{r} · {mesCurto(mes)}</p>
            <p className={`font-display mt-1 text-2xl font-bold ${r === "Lucro líquido" && a < 0 ? "text-destructive" : ""}`}>{brl(a)}</p>
            <p className="mt-1 text-xs text-muted-foreground"><Variacao atual={a} anterior={b} inverso={inv} /> vs mês anterior</p>
          </div>
        ))}
      </section>
      <Card title="Demonstrativo de resultado (DRE) dos últimos 12 meses">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-muted-foreground"><tr className="border-b border-border">
            <th className="sticky left-0 bg-card py-2 text-left"> </th>
            {linhas.map((l) => <th key={l.mes} className={`px-2 text-right font-medium ${l.mes === mes ? "text-foreground" : ""}`}>{mesCurto(l.mes)}</th>)}
            <th className="px-2 text-right font-medium" title="Mês escolhido comparado ao anterior">vs mês ant.</th>
            <th className="px-2 text-right font-medium" title="Mês escolhido comparado ao mesmo mês do ano passado">vs ano ant.</th>
          </tr></thead>
          <tbody>
            {linha("Receita bruta", (l) => l.receita)}
            {linha("(−) Custo dos produtos", (l) => l.cmv, false, true)}
            {linha("= Lucro bruto", (l) => l.bruto, true)}
            <tr className="border-b border-border/50"><td className="sticky left-0 bg-card py-2 pr-4">
              <button onClick={() => setAbrirDesp(!abrirDesp)} className="inline-flex items-center gap-1 hover:underline">{abrirDesp ? <ChevronDown size={14} /> : <ChevronRight size={14} />}(−) Despesas</button></td>
              {linhas.map((l) => <td key={l.mes} className={`whitespace-nowrap px-2 text-right ${l.mes === mes ? "bg-primary/5" : ""}`}>{brl(l.despesas)}</td>)}
              <td className="px-2 text-right text-xs"><Variacao atual={atual.despesas} anterior={ant.despesas} inverso /></td>
              <td className="px-2 text-right text-xs"><Variacao atual={atual.despesas} anterior={anoAnt.despesas} inverso /></td>
            </tr>
            {abrirDesp && tipos.map((t) => <tr key={t} className="border-b border-border/30 text-xs text-muted-foreground">
              <td className="sticky left-0 bg-card py-1.5 pl-6 pr-4">{t}</td>
              {linhas.map((l) => <td key={l.mes} className={`whitespace-nowrap px-2 text-right ${l.mes === mes ? "bg-primary/5" : ""}`}>{l.porTipo[t] ? brl(l.porTipo[t]) : "—"}</td>)}
              <td className="px-2 text-right"><Variacao atual={atual.porTipo[t] ?? 0} anterior={ant.porTipo[t] ?? 0} inverso /></td>
              <td className="px-2 text-right"><Variacao atual={atual.porTipo[t] ?? 0} anterior={anoAnt.porTipo[t] ?? 0} inverso /></td>
            </tr>)}
            {linha("= Lucro líquido", (l) => l.liquido, true)}
            {linhas.some((l) => l.distribuido) && <>
              {linha("(−) Lucros distribuídos aos sócios", (l) => l.distribuido, false, true)}
              {linha("= Lucro retido na empresa", (l) => l.retido, true)}
            </>}
            <tr><td className="sticky left-0 bg-card py-2 pr-4 text-muted-foreground">Margem líquida</td>
              {linhas.map((l) => <td key={l.mes} className={`px-2 text-right text-muted-foreground ${l.mes === mes ? "bg-primary/5" : ""}`}>{l.margem === null ? "—" : pct(l.margem)}</td>)}<td /><td />
            </tr>
          </tbody>
        </table></div>
        <p className="mt-3 text-xs text-muted-foreground">Mesmos números do Painel. Compras de estoque não entram como despesa: o custo aparece quando o produto é vendido. Pró-labore é despesa; lucro distribuído aos sócios não é, e aparece abaixo do lucro líquido.</p>
      </Card>
    </div>
  );
}

function BarraMeta({ titulo, p }: { titulo: string; p: ReturnType<typeof progressoMeta> }) {
  if (!p) return <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{titulo}: sem meta definida.</div>;
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-2"><p className="font-semibold">{titulo}</p><p className="text-sm text-muted-foreground">{brl(p.atual)} de {brl(p.meta)}</p></div>
      <div className="mt-2 h-3 rounded-full bg-muted"><div className={`h-3 rounded-full ${p.atingida ? "bg-primary" : p.pct >= 0.7 ? "bg-chart-3" : "bg-accent"}`} style={{ width: `${Math.max(0, Math.min(100, p.pct * 100))}%` }} /></div>
      <p className="mt-2 text-xs text-muted-foreground">{p.atingida ? "Meta atingida!" : `${pct(Math.max(0, p.pct))} · faltam ${brl(p.falta)}${p.porDia !== null ? ` · ${brl(p.porDia)} por dia até o fim do mês` : ""}`}</p>
    </div>
  );
}

function MetasSecao({ vendas, despesas, mes, hoje, metas, setMetas }: { vendas: VendaR[]; despesas: DespesaR[]; mes: string; hoje: string; metas: Metas; setMetas: React.Dispatch<React.SetStateAction<Metas>> }) {
  const d = dreDoMes(vendas, despesas, mes);
  const m = metaDoMes(metas, mes);
  const proprio = metas.meses[mes];
  const num = (v: FormDataEntryValue | null) => { const x = Number(v); return x > 0 ? x : undefined; };
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <BarraMeta titulo={`Faturamento de ${mesLongo(mes)}`} p={progressoMeta(m.faturamento, d.receita, hoje, mes)} />
        <BarraMeta titulo={`Lucro líquido de ${mesLongo(mes)}`} p={progressoMeta(m.lucro, d.liquido, hoje, mes)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Meta padrão (todo mês)">
          <form key={JSON.stringify(metas.padrao)} className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setMetas((s) => ({ ...s, padrao: { faturamento: num(f.get("fat")), lucro: num(f.get("lucro")) } })); avisar("sucesso", "Meta padrão salva", "Vale para todos os meses sem meta própria."); }}>
            <label className="text-sm">Faturamento (R$)<input name="fat" type="number" min="0" step="0.01" defaultValue={metas.padrao.faturamento} className={inp2} /></label>
            <label className="text-sm">Lucro líquido (R$)<input name="lucro" type="number" min="0" step="0.01" defaultValue={metas.padrao.lucro} className={inp2} /></label>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground sm:col-span-2"><Target size={15} className="mr-1 inline" />Salvar meta padrão</button>
          </form>
        </Card>
        <Card title={`Meta só de ${mesLongo(mes)}`}>
          <form key={mes + JSON.stringify(proprio ?? {})} className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setMetas((s) => ({ ...s, meses: { ...s.meses, [mes]: { faturamento: num(f.get("fat")), lucro: num(f.get("lucro")) } } })); avisar("sucesso", "Meta do mês salva", mesLongo(mes)); }}>
            <label className="text-sm">Faturamento (R$)<input name="fat" type="number" min="0" step="0.01" defaultValue={proprio?.faturamento} placeholder={metas.padrao.faturamento ? `Padrão: ${metas.padrao.faturamento}` : ""} className={inp2} /></label>
            <label className="text-sm">Lucro líquido (R$)<input name="lucro" type="number" min="0" step="0.01" defaultValue={proprio?.lucro} placeholder={metas.padrao.lucro ? `Padrão: ${metas.padrao.lucro}` : ""} className={inp2} /></label>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground sm:col-span-2">Salvar meta do mês</button>
            {proprio && <button type="button" onClick={() => { setMetas((s) => { const { [mes]: _x, ...resto } = s.meses; return { ...s, meses: resto }; }); avisar("info", "Meta do mês removida", `${mesLongo(mes)} volta a usar a meta padrão.`); }} className="text-xs text-muted-foreground underline sm:col-span-2">Usar a meta padrão neste mês</button>}
          </form>
        </Card>
      </div>
      <Card title="Histórico de metas">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Mês</th><th className="text-right">Faturamento</th><th className="text-right">Meta</th><th className="text-right">Lucro</th><th className="text-right">Meta</th></tr></thead>
          <tbody>{ultimosMeses(mes, 6).reverse().map((ym) => { const r = dreDoMes(vendas, despesas, ym), mm = metaDoMes(metas, ym); const ok = (v: number, alvo?: number) => (alvo ? (v >= alvo ? "text-primary" : "text-destructive") : ""); return (
            <tr key={ym} className="border-b border-border/50"><td className="py-2">{mesCurto(ym)}</td><td className={`text-right ${ok(r.receita, mm.faturamento)}`}>{brl(r.receita)}</td><td className="text-right text-muted-foreground">{mm.faturamento ? brl(mm.faturamento) : "—"}</td><td className={`text-right ${ok(r.liquido, mm.lucro)}`}>{brl(r.liquido)}</td><td className="text-right text-muted-foreground">{mm.lucro ? brl(mm.lucro) : "—"}</td></tr>); })}</tbody>
        </table></div>
      </Card>
    </div>
  );
}

function Ranking({ vendas, estoque, mes, hoje }: { vendas: VendaR[]; estoque: { id: string; produto: string; qtd: number; custo: number }[]; mes: string; hoje: string }) {
  const [periodo, setPeriodo] = useState<"mes" | "3m" | "12m">("mes");
  const [dias, setDias] = useState(60);
  const de = periodo === "mes" ? `${mes}-01` : `${somarMeses(mes, periodo === "3m" ? -2 : -11)}-01`;
  const r = rankingProdutos(vendas, de, `${mes}-31`);
  const parados = produtosParados(estoque, vendas, hoje, dias);
  const lista = (t: string, l: ItemComValor[], campo: string) => (
    <Card title={t}>
      <ol className="space-y-2 text-sm">{l.slice(0, 10).map((p, i) => <li key={p.produto} className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><span className="w-5 shrink-0 text-right text-xs text-muted-foreground">{i + 1}.</span><span className="truncate">{p.produto}</span></span><span className="shrink-0 font-semibold">{p.valor}</span></li>)}</ol>
      {!l.length && <p className="text-sm text-muted-foreground">Sem vendas no período.</p>}
      <p className="mt-3 text-xs text-muted-foreground">{campo}</p>
    </Card>
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 text-sm">
        {([["mes", mesCurto(mes)], ["3m", "Últimos 3 meses"], ["12m", "Últimos 12 meses"]] as const).map(([k, l]) => <button key={k} onClick={() => setPeriodo(k)} aria-pressed={periodo === k} className={`rounded-full border px-3 py-1.5 ${periodo === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>{l}</button>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {lista("Mais vendidos", [...r].sort((a, b) => b.qtd - a.qtd).map((p) => ({ produto: p.produto, valor: `${Number(p.qtd.toFixed(2)).toLocaleString("pt-BR")} un.` })), "Por quantidade vendida.")}
        {lista("Mais lucrativos", [...r].sort((a, b) => b.lucro - a.lucro).map((p) => ({ produto: p.produto, valor: brl(p.lucro) })), "Lucro bruto (venda − custo).")}
        {lista("Melhor margem", [...r].filter((p) => p.margem !== null && p.receita > 0).sort((a, b) => (b.margem ?? 0) - (a.margem ?? 0)).map((p) => ({ produto: p.produto, valor: pct(p.margem ?? 0) })), "Lucro ÷ receita de cada produto.")}
      </div>
      <Card title="Produtos parados no estoque">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted-foreground">Sem venda há mais de</span>
          {[30, 60, 90].map((d) => <button key={d} onClick={() => setDias(d)} aria-pressed={dias === d} className={`rounded-full border px-3 py-1 ${dias === d ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted"}`}>{d} dias</button>)}
        </div>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Produto</th><th className="text-right">Estoque</th><th className="text-right">Dinheiro parado (custo)</th><th className="text-right">Última venda</th></tr></thead>
          <tbody>{parados.map((p) => <tr key={p.id} className="border-b border-border/50"><td className="py-2">{p.produto}</td><td className="text-right">{p.qtd} un.</td><td className="text-right font-semibold">{brl(p.valorParado)}</td><td className="text-right text-muted-foreground">{p.ultimaVenda ? `${p.diasParado} dias atrás` : "nunca vendeu"}</td></tr>)}</tbody>
        </table></div>
        {parados.length ? <p className="mt-3 text-xs text-muted-foreground">Total parado: <b className="text-foreground">{brl(parados.reduce((s, p) => s + p.valorParado, 0))}</b>. Considere promoções ou kits para girar esses itens.</p>
          : <p className="py-4 text-center text-sm text-muted-foreground">Nenhum produto parado. Bom giro de estoque!</p>}
      </Card>
    </div>
  );
}
type ItemComValor = { produto: string; valor: string };

function PontoEquilibrio({ vendas, despesas, mes, cfg, setCfg, tipos }: { vendas: VendaR[]; despesas: DespesaR[]; mes: string; cfg: ConfigPE; setCfg: React.Dispatch<React.SetStateAction<ConfigPE>>; tipos: string[] }) {
  const r = pontoEquilibrio(vendas, despesas, mes, cfg);
  const atual = dreDoMes(vendas, despesas, mes);
  const usados = [...new Set([...tipos, ...despesas.map((d) => d.tipo)])].filter((t) => !foraDoResultado(t)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const alternar = (t: string) => {
    const fixo = !cfg.tiposFixos.includes(t);
    setCfg((c) => ({ ...c, tiposFixos: fixo ? [...c.tiposFixos, t] : c.tiposFixos.filter((x) => x !== t) }));
    avisar("sucesso", "Configuração salva", `"${t}" agora conta como despesa ${fixo ? "fixa" : "variável"}.`);
  };
  const prog = r.pe ? Math.min(1, atual.receita / r.pe) : 0;
  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Info t="Custos fixos por mês" v={brl(r.custoFixo)} s={`Média de ${r.meses.length} mês(es) anteriores`} />
        <Info t="Margem de contribuição" v={r.margemContribuicao === null ? "—" : pct(r.margemContribuicao)} s="O que sobra de cada venda após custos variáveis" />
        <Info t="Ponto de equilíbrio" v={r.pe === null ? "—" : brl(r.pe)} s="Faturamento mínimo no mês para não ter prejuízo" destaque />
        <Info t={`Faturado em ${mesCurto(mes)}`} v={brl(atual.receita)} s={r.pe ? (atual.receita >= r.pe ? "Acima do ponto de equilíbrio" : `Faltam ${brl(r.pe - atual.receita)}`) : ""} />
      </section>
      {r.pe !== null && <div className="rounded-xl border border-border bg-card p-4">
        <div className="h-3 rounded-full bg-muted"><div className={`h-3 rounded-full ${prog >= 1 ? "bg-primary" : "bg-accent"}`} style={{ width: `${prog * 100}%` }} /></div>
        <p className="mt-2 text-xs text-muted-foreground">{prog >= 1 ? "O mês já cobriu todos os custos: daqui em diante é lucro." : `${pct(prog)} do ponto de equilíbrio atingido em ${mesCurto(mes)}.`}</p>
      </div>}
      {r.pe === null && <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{r.receita === 0 ? "Sem vendas nos meses anteriores para calcular." : "Os custos variáveis estão maiores que a receita: cada venda dá prejuízo, então não existe ponto de equilíbrio."}</p>}
      <Card title="Configuração">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Calcular com a média dos últimos</span>
          <select value={cfg.meses} onChange={(e) => { const m = Number(e.target.value); setCfg((c) => ({ ...c, meses: m })); avisar("sucesso", "Configuração salva", `Média dos últimos ${m} ${m === 1 ? "mês" : "meses"}.`); }} className="rounded-lg border border-input bg-background px-2 py-1">{[1, 2, 3, 6, 12].map((n) => <option key={n} value={n}>{n} {n === 1 ? "mês" : "meses"}</option>)}</select>
          <span className="text-muted-foreground">completos (antes de {mesCurto(mes)})</span>
        </div>
        <p className="mb-2 text-sm font-medium">Quais despesas são fixas? <span className="font-normal text-muted-foreground">(as demais contam como variáveis, junto com o custo dos produtos)</span></p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {usados.map((t) => <label key={t} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cfg.tiposFixos.includes(t)} onChange={() => alternar(t)} />{t}</label>)}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Fórmula: custos fixos ÷ margem de contribuição. Margem de contribuição = (receita − custo dos produtos − despesas variáveis) ÷ receita.</p>
      </Card>
    </div>
  );
}

function Info({ t, v, s, destaque = false }: { t: string; v: string; s: string; destaque?: boolean }) {
  return <div className={`rounded-xl border bg-card p-4 ${destaque ? "border-primary/50" : "border-border"}`}><p className="text-sm text-muted-foreground">{t}</p><p className={`font-display mt-1 text-2xl font-bold ${destaque ? "text-primary" : ""}`}>{v}</p><p className="mt-1 text-xs text-muted-foreground">{s}</p></div>;
}
