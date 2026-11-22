import { useContext, useMemo, useState } from "react";
import { FileUp } from "lucide-react";
import { brl, cotacaoFmt, dinheiro, hojeLocal, r2 } from "@/lib/formatar";
import { ehEstrangeira, MOEDAS, moedaDe, simboloDe } from "@/lib/account-balances";
import { gravarExtra } from "@/lib/marketing-metricas";
import { acharCabecalho, anunciosEmReais, CAMPOS, chavesExistentes, detectarMapaMkt, lerPlanilha, montarLinhas, type MapaMkt } from "@/lib/marketing-importar";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { ContaSelect } from "@/components/painel/contexto";
import { Card } from "@/components/painel/ui";
import { inp2, type Mkt } from "@/components/painel/tipos";

type Props = {
  itens: Mkt[]; prods: string[];
  addVarios: (m: Omit<Mkt, "id">[]) => Promise<boolean>;
  addProd: (nome: string) => Promise<void>;
};

/** Upload a spreadsheet of metrics, check the columns and the rows, then save them as daily entries. */
export function ImportarMetricas({ itens, prods, addVarios, addProd }: Props) {
  const contas = useContext(ContasCtx);
  const mercado = useContext(MercadoCtx);
  const [arquivo, setArquivo] = useState("");
  const [tabela, setTabela] = useState<string[][]>([]);
  const [inicio, setInicio] = useState(0);
  const [mapa, setMapa] = useState<MapaMkt | null>(null);
  // Products load after the screen opens: until one is typed, the first marketing product is used.
  const [produtoTxt, setProdutoFixo] = useState<string | null>(null);
  const produtoFixo = produtoTxt ?? prods[0] ?? "";
  const semProduto = !!mapa && mapa.produto < 0 && !produtoFixo.trim();
  const [dataFixa, setDataFixa] = useState(hojeLocal());
  const [contaFat, setContaFat] = useState(contas[0]?.id ?? "");
  const contaAdsPadrao = (contas.find(ehEstrangeira) ?? contas[0])?.id ?? "";
  const [contaAds, setContaAds] = useState(contaAdsPadrao);
  const [cotTxt, setCotTxt] = useState<string | null>(null);
  // Reports usually show ad spend already in reais even when the ad account pays in dollars.
  const [arquivoEmReais, setArquivoEmReais] = useState(true);
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [feito, setFeito] = useState("");

  const cAds = contas.find((c) => c.id === contaAds) ?? contas.find((c) => c.id === contaAdsPadrao);
  const adsEstrangeiro = ehEstrangeira(cAds);
  const moedaAds = moedaDe(cAds);
  const cotSugerida = cAds?.cotacao ?? mercado?.moedas[moedaAds]?.valor;
  const cot = Number(cotTxt ?? (cotSugerida ? String(+cotSugerida.toFixed(4)) : "")) || 0;
  const cabecalho = tabela[inicio] ?? [];
  const existentes = useMemo(() => chavesExistentes(itens), [itens]);
  // Days that already have marketing entries for another product (e.g. the same sales from another report).
  const diasComLanc = useMemo(() => new Set(itens.map((i) => i.data)), [itens]);
  const r = useMemo(() => (mapa ? montarLinhas(tabela, inicio, mapa, { produtoFixo: produtoFixo.trim(), dataFixa }) : { linhas: [], ignoradas: 0, naoAprovadas: 0 }), [tabela, inicio, mapa, produtoFixo, dataFixa]);
  const escolhidas = r.linhas.filter((l) => !fora.has(l.chave));
  const novosProdutos = [...new Set(escolhidas.map((l) => l.produto))].filter((p) => !prods.includes(p));
  const tot = escolhidas.reduce((s, l) => ({ f: s.f + l.faturamento, a: s.a + l.anuncios, o: s.o + l.operacao }), { f: 0, a: 0, o: 0 });
  /** File amount → reais for the P&L. */
  const adsReais = (v: number) => (adsEstrangeiro && !arquivoEmReais ? r2(v * cot) : v);
  /** File amount → what left the ad account, in its currency (only for a foreign account). */
  const adsNaMoeda = (v: number) => (!adsEstrangeiro ? undefined : arquivoEmReais ? (cot > 0 ? r2(v / cot) : undefined) : v);
  const fmtAds = (v: number) => {
    if (!adsEstrangeiro) return brl(v);
    const m = adsNaMoeda(v);
    return arquivoEmReais ? `${brl(v)}${m !== undefined ? ` (${dinheiro(m, moedaAds)})` : ""}` : `${dinheiro(v, moedaAds)} (${brl(adsReais(v))})`;
  };
  const lucro = tot.f - adsReais(tot.a) - tot.o;

  async function abrir(file: File | undefined) {
    setErro(""); setFeito("");
    if (!file) return;
    try {
      const t = await lerPlanilha(file.name, await file.arrayBuffer());
      if (t.length < 2) throw new Error("Não encontrei linhas com dados nesse arquivo.");
      const ini = acharCabecalho(t);
      const m = detectarMapaMkt(t[ini] ?? []);
      setTabela(t); setInicio(ini); setMapa(m); setArquivo(file.name); setArquivoEmReais(anunciosEmReais(t, ini, m.anuncios));
      // Rows already registered start unchecked, so importing the same file twice does not double them.
      const linhas = montarLinhas(t, ini, m, { produtoFixo: produtoFixo.trim(), dataFixa }).linhas;
      setFora(new Set(linhas.filter((l) => existentes.has(l.chave)).map((l) => l.chave)));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler o arquivo."); setTabela([]); setMapa(null);
    }
  }
  function redetectar() {
    const m = detectarMapaMkt(tabela[inicio] ?? []);
    setMapa(m); setArquivoEmReais(anunciosEmReais(tabela, inicio, m.anuncios));
  }
  // The same column picked for two fields is almost always a slip.
  const repetidas = mapa ? CAMPOS.filter((c) => mapa[c.id] >= 0 && CAMPOS.some((o) => o.id !== c.id && mapa[o.id] === mapa[c.id])).map((c) => c.nome) : [];
  function cancelar() { setTabela([]); setMapa(null); setArquivo(""); setFora(new Set()); }

  async function importar() {
    if (!escolhidas.length) return;
    if (adsEstrangeiro && tot.a > 0 && !(cot > 0)) return setErro("Informe a cotação usada nos anúncios.");
    setSalvando(true); setErro("");
    for (const p of novosProdutos) await addProd(p);
    const contaA = cAds?.id ?? "";
    const linhas = escolhidas.map((l): Omit<Mkt, "id"> => {
      const anuncios = adsReais(l.anuncios);
      return {
        data: l.data, produto: l.produto, faturamento: l.faturamento, anuncios, operacao: l.operacao, conta: contaFat,
        obs: gravarExtra(`Importado de ${arquivo}`, {
          contaAds: anuncios > 0 && contaA && contaA !== contaFat ? contaA : undefined,
          ads: l.anuncios > 0 ? adsNaMoeda(l.anuncios) : undefined,
          cot: adsEstrangeiro && l.anuncios > 0 ? cot : undefined,
          vendas: l.vendas || undefined,
        }),
      };
    });
    const ok = await addVarios(linhas);
    setSalvando(false);
    if (ok) { setFeito(`${linhas.length} dia(s) importado(s) de ${arquivo}.`); cancelar(); }
  }

  const alternar = (k: string) => setFora((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const colSelect = (campo: keyof MapaMkt) => (
    <select aria-label={`Coluna de ${CAMPOS.find((c) => c.id === campo)?.nome}`} value={mapa?.[campo] ?? -1} onChange={(e) => setMapa((m) => (m ? { ...m, [campo]: Number(e.target.value) } : m))} className={inp2}>
      <option value={-1}>— não tem no arquivo —</option>
      {cabecalho.map((c, i) => <option key={i} value={i}>{c || `Coluna ${i + 1}`}</option>)}
    </select>
  );

  return (
    <Card title="Importar métricas de um arquivo">
      {!mapa ? <>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input p-6 text-center text-sm hover:bg-muted/40">
          <FileUp size={22} className="text-primary" />
          <span className="font-semibold">Escolher planilha (.csv ou .xlsx)</span>
          <span className="text-xs text-muted-foreground">Relatório exportado do gerenciador de anúncios ou sua própria planilha. Você confere as colunas antes de importar.</span>
          <input type="file" accept=".csv,.txt,.xlsx,.xls" className="sr-only" aria-label="Arquivo de métricas" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {feito && <p className="mt-2 text-sm text-primary">{feito}</p>}
      </> : <div className="space-y-4">
        <p className="text-sm text-muted-foreground"><b className="text-foreground">{arquivo}</b> · {tabela.length - inicio - 1} linha(s). Confira de qual coluna vem cada dado. Lucro, ROAS e custo por venda são calculados pelo painel. <button type="button" onClick={redetectar} className="font-semibold text-primary underline">Detectar colunas de novo</button></p>
        <div className="grid gap-3 md:grid-cols-3">
          {CAMPOS.map((c) => <label key={c.id} className="text-sm">{c.nome}{colSelect(c.id)}</label>)}
          {mapa.produto < 0 && <label className="text-sm">Produto de todas as linhas
            <input list="mkt-imp-prods" value={produtoFixo} onChange={(e) => setProdutoFixo(e.target.value)} required placeholder="Ex.: ZapLens" aria-invalid={semProduto} className={`${inp2} ${semProduto ? "border-destructive" : ""}`} />
            <datalist id="mkt-imp-prods">{prods.map((p) => <option key={p} value={p} />)}</datalist></label>}
          {mapa.data < 0 && <label className="text-sm">Data de todas as linhas<input type="date" value={dataFixa} onChange={(e) => setDataFixa(e.target.value)} className={inp2} /></label>}
          <label className="text-sm">Faturamento entra na conta<ContaSelect value={contaFat} onChange={setContaFat} /></label>
          <label className="text-sm">Anúncios pagos pela conta<ContaSelect value={cAds?.id ?? ""} onChange={(v) => { setContaAds(v); setCotTxt(null); }} /></label>
          {adsEstrangeiro && <label className="text-sm">Valores de anúncios no arquivo estão em<select value={arquivoEmReais ? "BRL" : "conta"} onChange={(e) => setArquivoEmReais(e.target.value === "BRL")} className={inp2}><option value="BRL">Reais (R$)</option><option value="conta">{MOEDAS.find((x) => x.id === moedaAds)?.nome ?? moedaAds} ({simboloDe(moedaAds)})</option></select></label>}
          {adsEstrangeiro && <label className="text-sm">Cotação (R$ por {simboloDe(moedaAds)} 1)<input type="number" min="0.0001" step="any" value={cotTxt ?? (cotSugerida ? String(+cotSugerida.toFixed(4)) : "")} onChange={(e) => setCotTxt(e.target.value)} className={inp2} /></label>}
        </div>
        {adsEstrangeiro && <p className="text-xs text-muted-foreground">{arquivoEmReais
          ? <>Os gastos do arquivo já estão em reais e entram assim no resultado. Da conta {cAds?.nome} saem os mesmos valores em {simboloDe(moedaAds)}, divididos pela cotação acima.</>
          : <>Os gastos do arquivo são lidos em {simboloDe(moedaAds)} (moeda da conta {cAds?.nome}) e entram no resultado em reais pela cotação acima.</>}</p>}

        {r.linhas.length ? <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2"><span className="sr-only">Importar</span></th><th>Data</th><th>Produto</th><th className="text-right">Faturamento</th><th className="text-right">Anúncios</th><th className="text-right">Operação</th><th className="text-right">Vendas</th><th className="text-right">Lucro</th></tr></thead>
            <tbody>{r.linhas.map((l) => {
              const dup = existentes.has(l.chave), on = !fora.has(l.chave);
              const lu = l.faturamento - adsReais(l.anuncios) - l.operacao;
              return <tr key={l.chave} className={`border-b border-border/50 ${on ? "" : "opacity-50"}`}>
                <td className="py-2 pr-2"><input type="checkbox" checked={on} onChange={() => alternar(l.chave)} aria-label={`Importar ${l.produto} de ${l.data}`} /></td>
                <td className="whitespace-nowrap">{l.data.split("-").reverse().join("/")}</td>
                <td>{l.produto}{!prods.includes(l.produto) && <span className="ml-1 rounded-full bg-chart-3/15 px-1.5 text-xs text-chart-3">novo</span>}{dup ? <span className="ml-1 rounded-full bg-accent/15 px-1.5 text-xs text-accent">já lançado</span> : diasComLanc.has(l.data) && <span className="ml-1 rounded-full bg-accent/15 px-1.5 text-xs text-accent" title="Esse dia já tem lançamento de outro produto">dia já tem lançamento</span>}{l.linhas > 1 && <span className="block text-xs text-muted-foreground">{l.linhas} linhas somadas</span>}</td>
                <td className="text-right">{brl(l.faturamento)}</td>
                <td className="whitespace-nowrap text-right text-muted-foreground">{fmtAds(l.anuncios)}</td>
                <td className="text-right text-muted-foreground">{brl(l.operacao)}</td>
                <td className="text-right">{l.vendas || "—"}</td>
                <td className={`text-right font-semibold ${lu >= 0 ? "text-primary" : "text-destructive"}`}>{brl(lu)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="text-sm text-destructive">{semProduto ? "Digite o produto em \"Produto de todas as linhas\": o arquivo não tem coluna de produto e cada dia precisa de um." : "Nenhuma linha com data e valores. Confira as colunas acima."}</p>}
        {escolhidas.some((l) => !existentes.has(l.chave) && diasComLanc.has(l.data)) && <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent">Alguns dias já têm lançamentos de marketing com outro produto. Se forem as mesmas vendas vindas de outro relatório (ex.: plataforma de vendas e UTMify), o faturamento vai contar duas vezes: desmarque esses dias.</p>}
        {repetidas.length > 0 && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">A mesma coluna está em mais de um campo ({repetidas.join(", ")}). Cada coluna deve ir para um campo só; os que o arquivo não tem ficam em "— não tem no arquivo —".</p>}
        {mapa.status >= 0 && !r.linhas.length && r.naoAprovadas > 0 && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">Todas as linhas foram descartadas pelo campo "Status da venda": a coluna "{cabecalho[mapa.status]}" não tem vendas aprovadas. Se o arquivo não tem uma coluna de status (como o relatório diário da UTMify), escolha "— não tem no arquivo —".</p>}
        {r.naoAprovadas > 0 && !!r.linhas.length && <p className="text-xs text-muted-foreground">{r.naoAprovadas} venda(s) não aprovada(s) ficaram de fora (aguardando pagamento, recusada, reembolsada…).</p>}
        {mapa.liquido >= 0 && mapa.faturamento >= 0 && <p className="text-xs text-muted-foreground">A diferença entre o valor da venda e o valor líquido recebido entra como gasto de operação (taxa da plataforma).</p>}
        {r.ignoradas > 0 && !semProduto && <p className="text-xs text-muted-foreground">{r.ignoradas} linha(s) sem data ou sem valores foram ignoradas (totais, títulos, linhas vazias).</p>}
        {novosProdutos.length > 0 && <p className="text-xs text-muted-foreground">Produtos novos que serão cadastrados: {novosProdutos.join(", ")}.</p>}
        {escolhidas.length > 0 && <p className="text-sm">Vão entrar <b>{escolhidas.length}</b> dia(s): faturamento <b className="text-primary">{brl(tot.f)}</b> · anúncios <b>{fmtAds(tot.a)}{adsEstrangeiro && cot ? ` a R$ ${cotacaoFmt(cot)}` : ""}</b> · operação <b>{brl(tot.o)}</b> · lucro <b className={lucro >= 0 ? "text-primary" : "text-destructive"}>{brl(lucro)}</b></p>}
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={!escolhidas.length || salvando} onClick={() => void importar()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{salvando ? "Importando…" : `Importar ${escolhidas.length} dia(s)`}</button>
          <button type="button" onClick={cancelar} className="rounded-lg px-4 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted">Cancelar</button>
        </div>
      </div>}
      {!mapa && erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    </Card>
  );
}
