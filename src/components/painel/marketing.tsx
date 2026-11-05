import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Percent, Plus, Sparkles, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { gerarResumoSemanal } from "@/lib/marketing-summary.functions";
import { supabase } from "@/integrations/supabase/client";
import { brl, hojeLocal, pct } from "@/lib/formatar";
import { ContaSelect } from "@/components/painel/contexto";
import { Card, Kpi } from "@/components/painel/ui";
import { inp2, type Mkt } from "@/components/painel/tipos";

export type MktAcoes = { addLanc: (m: Omit<Mkt, "id">) => Promise<void>; delLanc: (id: string) => Promise<void>; addProd: (n: string) => Promise<void>; delProd: (n: string) => Promise<void> };
export function MarketingTab({ itens, prods, acoes }: { itens: Mkt[]; prods: string[]; acoes: MktAcoes }) {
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
