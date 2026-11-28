import { useContext, useMemo, useState } from "react";
import { FileUp } from "lucide-react";
import { brl, cotacaoFmt, dinheiro, hojeLocal, r2 } from "@/lib/formatar";
import { ehEstrangeira, ehPlataforma, MOEDAS, moedaDe, simboloDe } from "@/lib/account-balances";
import { gravarExtra, lerExtra } from "@/lib/marketing-metricas";
import { acharCabecalho, anunciosEmReais, CAMPOS, chavesExistentes, combinarGastos, conferirRelatorios, importacoesFeitas, detectarMapaMkt, APELIDOS_KEY, carregarApelidos, limparNomeProduto, renomearLinhas, RATEIO_KEY, carregarRateio, gastosPorDia, lerPlanilha, montarLinhas, pareceRelatorioDeVendas, somarLinhas, type MapaMkt, type ModoRateio } from "@/lib/marketing-importar";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { ContaSelect } from "@/components/painel/contexto";
import { Card } from "@/components/painel/ui";
import { inp2, type Mkt } from "@/components/painel/tipos";
import { usePersistente } from "@/hooks/usePersistente";

/** An extra sales report (another account or platform) with its own columns. */
type Fonte = { id: string; arquivo: string; tabela: string[][]; inicio: number; mapa: MapaMkt };

type Props = {
  itens: Mkt[]; prods: string[];
  addVarios: (m: Omit<Mkt, "id">[]) => Promise<boolean>;
  addProd: (nome: string) => Promise<void>;
  delVarios?: (ids: string[]) => Promise<boolean>;
};

/** Upload a spreadsheet of metrics, check the columns and the rows, then save them as daily entries. */
export function ImportarMetricas({ itens, prods, addVarios, addProd, delVarios }: Props) {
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
  // Final product name per name found in the files: typed now, else remembered, else the cleaned name.
  const [apelidos, setApelidos] = usePersistente(APELIDOS_KEY, carregarApelidos, {});
  const [nomesTxt, setNomesTxt] = useState<Record<string, string>>({});
  const nomeFinal = (original: string) => (nomesTxt[original] ?? apelidos[original] ?? limparNomeProduto(original)).trim() || original;
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [feito, setFeito] = useState("");
  // Optional second file with the day's ad spend (e.g. UTMify) to go with a sales report.
  const [arquivo2, setArquivo2] = useState("");
  const [tabela2, setTabela2] = useState<string[][]>([]);
  const [inicio2, setInicio2] = useState(0);
  const [mapa2, setMapa2] = useState<MapaMkt | null>(null);
  const [modo, setModo] = usePersistente<ModoRateio>(RATEIO_KEY, carregarRateio, "proporcional");
  const [extras, setExtras] = useState<Fonte[]>([]);
  const [principalTxt, setPrincipal] = useState<string | null>(null);

  const cAds = contas.find((c) => c.id === contaAds) ?? contas.find((c) => c.id === contaAdsPadrao);
  const adsEstrangeiro = ehEstrangeira(cAds);
  const moedaAds = moedaDe(cAds);
  const cotSugerida = cAds?.cotacao ?? mercado?.moedas[moedaAds]?.valor;
  const cot = Number(cotTxt ?? (cotSugerida ? String(+cotSugerida.toFixed(4)) : "")) || 0;
  const cabecalho = tabela[inicio] ?? [];
  const existentes = useMemo(() => chavesExistentes(itens), [itens]);
  // Days that already have marketing entries for another product (e.g. the same sales from another report).
  const diasComLanc = useMemo(() => new Set(itens.map((i) => i.data)), [itens]);
  const r = useMemo(() => {
    if (!mapa) return { linhas: [], ignoradas: 0, naoAprovadas: 0, pendentes: 0, porFonte: [] as number[] };
    const op = { produtoFixo: produtoFixo.trim(), dataFixa };
    const partes = [montarLinhas(tabela, inicio, mapa, op), ...extras.map((f) => montarLinhas(f.tabela, f.inicio, f.mapa, op))];
    return {
      linhas: somarLinhas(partes.map((x) => x.linhas)),
      ignoradas: partes.reduce((s, x) => s + x.ignoradas, 0),
      naoAprovadas: partes.reduce((s, x) => s + x.naoAprovadas, 0),
      pendentes: partes.reduce((s, x) => s + x.pendentes, 0),
      porFonte: partes.slice(1).map((x) => x.linhas.length),
    };
  }, [tabela, inicio, mapa, extras, produtoFixo, dataFixa]);
  // Names found in the sales files, most sold first, and the sales lines with their final names.
  const originais = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of r.linhas) m.set(l.produto, (m.get(l.produto) ?? 0) + l.faturamento);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  }, [r.linhas]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const vendasRen = useMemo(() => renomearLinhas(r.linhas, nomeFinal), [r.linhas, nomesTxt, apelidos]);
  const gastos = useMemo(() => (mapa2 ? gastosPorDia(tabela2, inicio2, mapa2) : null), [tabela2, inicio2, mapa2]);
  // Main product = the one that sold the most in the sales report (order bumps ride on it).
  const produtosVendas = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of vendasRen) m.set(l.produto, (m.get(l.produto) ?? 0) + l.faturamento);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  }, [vendasRen]);
  const principal = (principalTxt ?? produtosVendas[0] ?? produtoFixo) || "Anúncios";
  const linhasFinais = useMemo(() => (gastos ? combinarGastos(vendasRen, gastos, { modo, principal }) : vendasRen), [gastos, vendasRen, modo, principal]);
  const conferencia = useMemo(() => (gastos ? conferirRelatorios(vendasRen, gastos) : []), [gastos, vendasRen]);
  // Days the ad report shows revenue for but the sales report does not have (period not exported):
  // importing them would show only the spend, a false loss, so they start unchecked.
  const semCobertura = useMemo(() => new Set(conferencia.filter((c) => c.liquido === 0 && c.outro > 0).map((c) => c.data)), [conferencia]);
  // Unchecked by default: day+product already registered (re-importing a file does not double it) and
  // ad-only days the sales report does not cover.
  const desmarcadaPorPadrao = (l: { chave: string; data: string; linhas: number }) => existentes.has(l.chave) || (l.linhas === 0 && semCobertura.has(l.data));
  const marcada = (l: { chave: string; data: string; linhas: number }) => (desmarcadaPorPadrao(l) ? fora.has(l.chave) : !fora.has(l.chave));
  const escolhidas = linhasFinais.filter(marcada);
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
      setFora(new Set()); setNomesTxt({});
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler o arquivo."); setTabela([]); setMapa(null);
    }
  }
  async function abrirGastos(file: File | undefined) {
    setErro("");
    if (!file || !mapa) return;
    try {
      const t = await lerPlanilha(file.name, await file.arrayBuffer());
      if (t.length < 2) throw new Error("Não encontrei linhas com dados nesse arquivo.");
      const ini = acharCabecalho(t);
      const m = detectarMapaMkt(t[ini] ?? []);
      // Another sales report (another account, platform or period), with its own columns. Rows identical to
      // ones already loaded from a report with the same columns (the same file added twice) are dropped.
      if (pareceRelatorioDeVendas(m) && pareceRelatorioDeVendas(mapa)) {
        const cab = (x: string[] = []) => x.join("|").toLowerCase();
        const mesmas = [{ tabela, inicio }, ...extras].filter((f) => cab(f.tabela[f.inicio]) === cab(t[ini]));
        const vistos = new Set(mesmas.flatMap((f) => f.tabela.slice(f.inicio + 1).map((l) => l.join("|"))));
        const novas = t.slice(ini + 1).filter((l) => !vistos.has(l.join("|")));
        if (!novas.length) throw new Error("Todas as vendas desse arquivo já foram adicionadas.");
        const t2 = [...t.slice(0, ini + 1), ...novas];
        setExtras((s) => [...s, { id: `${file.name}-${s.length}`, arquivo: file.name, tabela: t2, inicio: ini, mapa: m }]);
        return;
      }
      // Picked in the wrong order (ad report first, sales report second): swap them.
      if (pareceRelatorioDeVendas(m) && !pareceRelatorioDeVendas(mapa)) {
        setTabela2(tabela); setInicio2(inicio); setMapa2(mapa); setArquivo2(arquivo);
        setTabela(t); setInicio(ini); setMapa(m); setArquivo(file.name);
        setArquivoEmReais(anunciosEmReais(tabela, inicio, mapa.anuncios));
        setFora(new Set());
        return;
      }
      if (m.anuncios < 0) throw new Error("Esse arquivo não tem uma coluna de gasto com anúncios.");
      setTabela2(t); setInicio2(ini); setMapa2(m); setArquivo2(file.name); setArquivoEmReais(anunciosEmReais(t, ini, m.anuncios));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    }
  }
  function tirarGastos() { setTabela2([]); setMapa2(null); setArquivo2(""); if (mapa) setArquivoEmReais(anunciosEmReais(tabela, inicio, mapa.anuncios)); }
  function redetectar() {
    const m = detectarMapaMkt(tabela[inicio] ?? []);
    setMapa(m); setArquivoEmReais(anunciosEmReais(tabela, inicio, m.anuncios));
  }
  // The same column picked for two fields is almost always a slip.
  const repetidas = mapa ? CAMPOS.filter((c) => mapa[c.id] >= 0 && CAMPOS.some((o) => o.id !== c.id && mapa[o.id] === mapa[c.id])).map((c) => c.nome) : [];
  function cancelar() { setTabela([]); setMapa(null); setArquivo(""); setFora(new Set()); setTabela2([]); setMapa2(null); setArquivo2(""); setPrincipal(null); setExtras([]); setNomesTxt({}); }
  const nomes = [arquivo, ...extras.map((f) => f.arquivo), ...(arquivo2 ? [arquivo2] : [])].join(" + ");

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
        obs: gravarExtra(`Importado de ${nomes}`, {
          contaAds: anuncios > 0 && contaA && contaA !== contaFat ? contaA : undefined,
          ads: l.anuncios > 0 ? adsNaMoeda(l.anuncios) : undefined,
          cot: adsEstrangeiro && l.anuncios > 0 ? cot : undefined,
          vendas: l.vendas || undefined,
          pend: l.pendentes || undefined,
          pendv: l.pendentes ? r2(l.pendValor ?? 0) : undefined,
          pendl: l.pendentes ? r2(l.pendLiquido ?? 0) : undefined,
        }),
      };
    });
    const ok = await addVarios(linhas);
    setSalvando(false);
    // Remember the names chosen, so the next import of these files already uses them.
    if (ok) setApelidos((a) => {
      const n = { ...a };
      for (const o of originais) { const f = nomeFinal(o); if (f !== limparNomeProduto(o)) n[o] = f; else delete n[o]; }
      return n;
    });
    if (ok) { setFeito(`${linhas.length} lançamento(s) importado(s) de ${nomes}.`); cancelar(); }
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
          <span className="text-xs text-muted-foreground">Relatório da plataforma de vendas, da UTMify, do gerenciador de anúncios ou sua própria planilha. Para juntar vendas (plataforma) e gastos (UTMify), escolha um deles e adicione o outro em seguida. Você confere tudo antes de importar.</span>
          <input type="file" accept=".csv,.txt,.xlsx,.xls" className="sr-only" aria-label="Arquivo de métricas" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {feito && <p className="mt-2 text-sm text-primary">{feito}</p>}
        {delVarios && <ImportacoesFeitas itens={itens} delVarios={delVarios} />}
      </> : <div className="space-y-4">
        <p className="text-sm text-muted-foreground"><b className="text-foreground">{arquivo}</b> · {tabela.length - inicio - 1} linha(s). Confira de qual coluna vem cada dado. Lucro, ROAS e custo por venda são calculados pelo painel. <button type="button" onClick={redetectar} className="font-semibold text-primary underline">Detectar colunas de novo</button></p>
        <div className="grid gap-3 md:grid-cols-3">
          {CAMPOS.map((c) => <label key={c.id} className="text-sm">{c.nome}{colSelect(c.id)}</label>)}
          {mapa.produto < 0 && <label className="text-sm">Produto de todas as linhas
            <input list="mkt-imp-prods" value={produtoFixo} onChange={(e) => setProdutoFixo(e.target.value)} required placeholder="Ex.: ZapLens" aria-invalid={semProduto} className={`${inp2} ${semProduto ? "border-destructive" : ""}`} />
            <datalist id="mkt-imp-prods">{prods.map((p) => <option key={p} value={p} />)}</datalist></label>}
          {mapa.data < 0 && <label className="text-sm">Data de todas as linhas<input type="date" value={dataFixa} onChange={(e) => setDataFixa(e.target.value)} className={inp2} /></label>}
          <label className="text-sm">Faturamento entra na conta<ContaSelect value={contaFat} onChange={setContaFat} />
            {contas.some(ehPlataforma) && !ehPlataforma(contas.find((c) => c.id === contaFat)) && <span className="mt-1 block text-xs text-muted-foreground">Se o dinheiro ainda não foi sacado, escolha a conta da plataforma (ex.: {contas.find(ehPlataforma)!.nome}).</span>}</label>
          <label className="text-sm">Anúncios pagos pela conta<ContaSelect value={cAds?.id ?? ""} onChange={(v) => { setContaAds(v); setCotTxt(null); }} /></label>
          {adsEstrangeiro && <label className="text-sm">Valores de anúncios no arquivo estão em<select value={arquivoEmReais ? "BRL" : "conta"} onChange={(e) => setArquivoEmReais(e.target.value === "BRL")} className={inp2}><option value="BRL">Reais (R$)</option><option value="conta">{MOEDAS.find((x) => x.id === moedaAds)?.nome ?? moedaAds} ({simboloDe(moedaAds)})</option></select></label>}
          {adsEstrangeiro && <label className="text-sm">Cotação (R$ por {simboloDe(moedaAds)} 1)<input type="number" min="0.0001" step="any" value={cotTxt ?? (cotSugerida ? String(+cotSugerida.toFixed(4)) : "")} onChange={(e) => setCotTxt(e.target.value)} className={inp2} /></label>}
        </div>
        {extras.map((f, k) => <div key={f.id} className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-sm"><b>Outro relatório de vendas:</b> {f.arquivo} · {f.tabela.length - f.inicio - 1} venda(s)/linha(s) · {r.porFonte[k] ?? 0} dia(s)/produto(s)
            <button type="button" onClick={() => setExtras((s) => s.filter((x) => x.id !== f.id))} className="ml-2 text-xs font-semibold text-muted-foreground underline hover:text-destructive">remover</button></p>
          {!r.porFonte[k] && <p role="alert" className="text-xs text-destructive">Nenhuma venda aprovada com data e valor nesse arquivo. Confira as colunas dele abaixo.</p>}
          <details className="text-sm" open={!r.porFonte[k]}>
            <summary className="cursor-pointer text-xs font-semibold text-primary">Colunas deste arquivo</summary>
            <div className="mt-2 grid gap-3 md:grid-cols-3">
              {CAMPOS.filter((c) => c.id !== "anuncios").map((c) => <label key={c.id} className="text-sm">{c.nome}
                <select aria-label={`Coluna de ${c.nome} (${f.arquivo})`} value={f.mapa[c.id]} onChange={(e) => setExtras((s) => s.map((x) => (x.id === f.id ? { ...x, mapa: { ...x.mapa, [c.id]: Number(e.target.value) } } : x)))} className={inp2}>
                  <option value={-1}>— não tem no arquivo —</option>
                  {(f.tabela[f.inicio] ?? []).map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
                </select></label>)}
            </div>
          </details>
        </div>)}
        {mapa2 ? <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-sm"><b>Gastos com anúncios:</b> {arquivo2} <button type="button" onClick={tirarGastos} className="ml-2 text-xs font-semibold text-muted-foreground underline hover:text-destructive">remover</button></p>
          <p className="text-xs text-muted-foreground">Desse arquivo entram só os gastos (anúncios e despesas) de cada dia. Faturamento e vendas vêm do relatório de vendas, para não contar duas vezes.</p>
          <div className="grid gap-3 md:grid-cols-3">
            {(["data", "anuncios", "operacao"] as const).map((campo) => <label key={campo} className="text-sm">{CAMPOS.find((c) => c.id === campo)?.nome}
              <select aria-label={`Coluna de ${CAMPOS.find((c) => c.id === campo)?.nome} (gastos)`} value={mapa2[campo]} onChange={(e) => setMapa2((m) => (m ? { ...m, [campo]: Number(e.target.value) } : m))} className={inp2}>
                <option value={-1}>— não tem no arquivo —</option>
                {(tabela2[inicio2] ?? []).map((c, i) => <option key={i} value={i}>{c || `Coluna ${i + 1}`}</option>)}
              </select></label>)}
            <label className="text-sm">Gasto do dia vai para<select value={modo} onChange={(e) => setModo(e.target.value as ModoRateio)} className={inp2}>
              <option value="proporcional">Dividido pelo faturamento de cada produto</option><option value="principal">Todo no produto principal</option></select></label>
            {modo === "principal" && <label className="text-sm">Produto principal<select value={principal} onChange={(e) => setPrincipal(e.target.value)} className={inp2}>
              {[...new Set([principal, ...produtosVendas, ...prods])].map((p) => <option key={p}>{p}</option>)}</select></label>}
          </div>
          <p className="text-xs text-muted-foreground">{modo === "proporcional"
            ? <>Cada produto leva a parte do gasto do dia igual à sua parte no faturamento, então os order bumps também pagam anúncio e o ROAS de cada um fica comparável. Dias com gasto e sem venda ficam no produto mais vendido ({principal}). Para ver um order bump junto com o produto principal, dê o mesmo nome aos dois em "Nomes dos produtos".</>
            : <>Todo o gasto do dia fica em {principal}; os outros produtos aparecem sem custo de anúncio (lucro maior do que o real) e o ROAS do principal fica menor.</>} O painel lembra essa escolha.</p>
          {semCobertura.size > 0 && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">O relatório de vendas não tem {[...semCobertura].sort().map((d) => d.split("-").reverse().join("/")).join(", ")}, mas {arquivo2} mostra {brl(conferencia.filter((c) => semCobertura.has(c.data)).reduce((x, c) => x + c.outro, 0))} de faturamento nesses dias. Esses dias ficaram desmarcados para não lançar só o gasto. Adicione o relatório de vendas desse período (botão abaixo) ou marque-os se quiser lançar só o gasto.</p>}
          {conferencia.length > 0 && <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Conferência entre os relatórios ({conferencia.filter((c) => Math.abs(c.diferenca) >= 0.01).length ? `${conferencia.filter((c) => Math.abs(c.diferenca) >= 0.01).length} dia(s) com diferença` : "tudo bate"})</summary>
            <p className="mt-1 text-xs text-muted-foreground">Líquido recebido segundo o relatório de vendas (venda − taxa) comparado com o faturamento do arquivo de gastos. Diferenças costumam ser vendas que um relatório tem e o outro não (período exportado diferente, venda aprovada depois, reembolso).</p>
            <div className="mt-2 overflow-x-auto"><table className="w-full text-sm">
              <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-1">Data</th><th className="text-right">Líquido (vendas)</th><th className="text-right">Faturamento ({arquivo2})</th><th className="text-right">Diferença</th></tr></thead>
              <tbody>{conferencia.map((c) => <tr key={c.data} className="border-b border-border/50">
                <td className="py-1">{c.data.split("-").reverse().join("/")}</td><td className="text-right">{brl(c.liquido)}</td><td className="text-right">{brl(c.outro)}</td>
                <td className={`text-right font-semibold ${Math.abs(c.diferenca) >= 0.01 ? "text-accent" : "text-primary"}`}>{Math.abs(c.diferenca) >= 0.01 ? brl(c.diferenca) : "ok"}</td>
              </tr>)}</tbody>
            </table></div>
          </details>}
        </div> : null}
        {(pareceRelatorioDeVendas(mapa) || mapa.anuncios < 0 || !mapa2) && <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input p-3 text-sm hover:bg-muted/40">
          <FileUp size={18} className="text-primary" />
          <span>{!pareceRelatorioDeVendas(mapa)
            ? <><b>Adicionar relatório da plataforma de vendas</b> <span className="text-muted-foreground">(opcional). As vendas, os produtos e as taxas passam a vir dele, e deste arquivo ficam só os gastos.</span></>
            : mapa2
              ? <><b>Adicionar outro relatório de vendas</b> <span className="text-muted-foreground">(outra conta, outra plataforma ou outro período). Cada um tem as próprias colunas; vendas repetidas não contam duas vezes.</span></>
              : <><b>Adicionar arquivo de gastos com anúncios</b> <span className="text-muted-foreground">(ex.: relatório diário da UTMify) ou outro relatório de vendas (outra conta ou plataforma).</span></>}</span>
          <input type="file" accept=".csv,.txt,.xlsx,.xls" className="sr-only" aria-label="Segundo arquivo" onChange={(e) => { void abrirGastos(e.target.files?.[0]); e.target.value = ""; }} />
        </label>}
        {adsEstrangeiro && <p className="text-xs text-muted-foreground">{arquivoEmReais
          ? <>Os gastos do arquivo já estão em reais e entram assim no resultado. Da conta {cAds?.nome} saem os mesmos valores em {simboloDe(moedaAds)}, divididos pela cotação acima.</>
          : <>Os gastos do arquivo são lidos em {simboloDe(moedaAds)} (moeda da conta {cAds?.nome}) e entram no resultado em reais pela cotação acima.</>}</p>}

        {linhasFinais.length ? <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2"><span className="sr-only">Importar</span></th><th>Data</th><th>Produto</th><th className="text-right">Faturamento</th><th className="text-right">Anúncios</th><th className="text-right">Operação</th><th className="text-right">Vendas</th><th className="text-right" title="Pix/boleto gerado e não pago: não entra no faturamento">Pendentes</th><th className="text-right">Lucro</th></tr></thead>
            <tbody>{linhasFinais.map((l) => {
              const dup = existentes.has(l.chave), on = marcada(l);
              const lu = l.faturamento - adsReais(l.anuncios) - l.operacao;
              return <tr key={l.chave} className={`border-b border-border/50 ${on ? "" : "opacity-50"}`}>
                <td className="py-2 pr-2"><input type="checkbox" checked={on} onChange={() => alternar(l.chave)} aria-label={`Importar ${l.produto} de ${l.data}`} /></td>
                <td className="whitespace-nowrap">{l.data.split("-").reverse().join("/")}</td>
                <td>{l.produto}{!prods.includes(l.produto) && <span className="ml-1 rounded-full bg-chart-3/15 px-1.5 text-xs text-chart-3">novo</span>}{dup ? <span className="ml-1 rounded-full bg-accent/15 px-1.5 text-xs text-accent">já lançado</span> : diasComLanc.has(l.data) && <span className="ml-1 rounded-full bg-accent/15 px-1.5 text-xs text-accent" title="Esse dia já tem lançamento de outro produto">dia já tem lançamento</span>}{l.linhas > 1 && <span className="block text-xs text-muted-foreground">{l.linhas} linhas somadas</span>}{l.linhas === 0 && (semCobertura.has(l.data) ? <span className="block text-xs font-semibold text-destructive">vendas desse dia não estão no relatório de vendas</span> : <span className="block text-xs text-muted-foreground">{l.anuncios ? "gasto sem venda no dia" : "só vendas pendentes"}</span>)}</td>
                <td className="text-right">{brl(l.faturamento)}</td>
                <td className="whitespace-nowrap text-right text-muted-foreground">{fmtAds(l.anuncios)}</td>
                <td className="text-right text-muted-foreground">{brl(l.operacao)}</td>
                <td className="text-right">{l.vendas || "—"}</td>
                <td className="whitespace-nowrap text-right text-muted-foreground">{l.pendentes ? `${l.pendentes} · ${brl(l.pendValor ?? 0)}` : "—"}</td>
                <td className={`text-right font-semibold ${lu >= 0 ? "text-primary" : "text-destructive"}`}>{brl(lu)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="text-sm text-destructive">{semProduto ? "Digite o produto em \"Produto de todas as linhas\": o arquivo não tem coluna de produto e cada dia precisa de um." : "Nenhuma linha com data e valores. Confira as colunas acima."}</p>}
        {escolhidas.some((l) => !existentes.has(l.chave) && diasComLanc.has(l.data)) && <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-accent">Alguns dias já têm lançamentos de marketing com outro produto. Se forem as mesmas vendas vindas de outro relatório (ex.: plataforma de vendas e UTMify), o faturamento vai contar duas vezes: desmarque esses dias.</p>}
        {repetidas.length > 0 && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">A mesma coluna está em mais de um campo ({repetidas.join(", ")}). Cada coluna deve ir para um campo só; os que o arquivo não tem ficam em "— não tem no arquivo —".</p>}
        {mapa.status >= 0 && !linhasFinais.length && r.naoAprovadas > 0 && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">Todas as linhas foram descartadas pelo campo "Status da venda": a coluna "{cabecalho[mapa.status]}" não tem vendas aprovadas. Se o arquivo não tem uma coluna de status (como o relatório diário da UTMify), escolha "— não tem no arquivo —".</p>}
        {r.naoAprovadas > 0 && !!linhasFinais.length && <p className="text-xs text-muted-foreground">{r.naoAprovadas} venda(s) não aprovada(s) ficaram fora do faturamento{r.pendentes ? `; ${r.pendentes} delas aguardam pagamento e entram em "Vendas pendentes" (só para acompanhar e projetar recuperação)` : ""}.</p>}
        {mapa.liquido >= 0 && mapa.faturamento >= 0 && <p className="text-xs text-muted-foreground">A diferença entre o valor da venda e o valor líquido recebido entra como gasto de operação (taxa da plataforma).</p>}
        {r.ignoradas > 0 && !semProduto && <p className="text-xs text-muted-foreground">{r.ignoradas} linha(s) sem data ou sem valores foram ignoradas (totais, títulos, linhas vazias).</p>}
        {originais.length > 0 && <details className="rounded-lg border border-border p-3 text-sm" open={originais.length !== new Set(originais.map(nomeFinal)).size || originais.some((o) => nomeFinal(o) !== o)}>
          <summary className="cursor-pointer font-semibold">Nomes dos produtos ({originais.length} no arquivo → {new Set(originais.map(nomeFinal)).size} produto(s))</summary>
          <p className="mt-1 text-xs text-muted-foreground">O mesmo produto pode ter nomes diferentes em cada conta ou plataforma. Dê o mesmo nome aos que são iguais para somar as vendas. O painel lembra esses nomes nas próximas importações.</p>
          <datalist id="mkt-imp-nomes">{[...new Set([...prods, ...originais.map(nomeFinal)])].map((p) => <option key={p} value={p} />)}</datalist>
          <div className="mt-2 grid gap-2">
            {originais.map((o) => <label key={o} className="grid items-center gap-1 text-xs md:grid-cols-2 md:gap-3">
              <span className="truncate text-muted-foreground" title={o}>{o}</span>
              <input list="mkt-imp-nomes" aria-label={`Nome final de ${o}`} value={nomesTxt[o] ?? nomeFinal(o)} onChange={(e) => setNomesTxt((s) => ({ ...s, [o]: e.target.value }))} className={inp2} />
            </label>)}
          </div>
        </details>}
        {novosProdutos.length > 0 && <p className="text-xs text-muted-foreground">Produtos novos que serão cadastrados: {novosProdutos.join(", ")}.</p>}
        {escolhidas.length > 0 && <p className="text-sm">Vão entrar <b>{escolhidas.length}</b> dia(s): faturamento <b className="text-primary">{brl(tot.f)}</b> · anúncios <b>{fmtAds(tot.a)}{adsEstrangeiro && cot ? ` a R$ ${cotacaoFmt(cot)}` : ""}</b> · operação <b>{brl(tot.o)}</b> · lucro <b className={lucro >= 0 ? "text-primary" : "text-destructive"}>{brl(lucro)}</b>{escolhidas.some((l) => l.pendentes) && <> · pendentes <b>{escolhidas.reduce((s, l) => s + (l.pendentes ?? 0), 0)}</b> ({brl(escolhidas.reduce((s, l) => s + (l.pendValor ?? 0), 0))})</>}</p>}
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

/** Lists the imports already saved, each with an undo button, plus a guarded "delete everything". */
function ImportacoesFeitas({ itens, delVarios }: { itens: Mkt[]; delVarios: (ids: string[]) => Promise<boolean> }) {
  const { grupos, manuais } = useMemo(() => importacoesFeitas(itens, (o) => lerExtra(o).texto), [itens]);
  const [ocupado, setOcupado] = useState(false);
  const dt = (d: string) => d.split("-").reverse().join("/");
  async function apagar(ids: string[], pergunta: string) {
    if (!confirm(pergunta)) return;
    setOcupado(true); await delVarios(ids); setOcupado(false);
  }
  if (!itens.length) return null;
  return (
    <div className="mt-4 space-y-2">
      <p className="text-sm font-semibold">Importações feitas</p>
      {grupos.length ? <ul className="divide-y divide-border rounded-lg border border-border text-sm">
        {grupos.map((g) => <li key={g.origem} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <span className="min-w-0"><span className="block truncate font-medium" title={g.origem}>{g.origem}</span>
            <span className="text-xs text-muted-foreground">{g.ids.length} lançamento(s) · {dt(g.de)} a {dt(g.ate)} · faturamento {brl(g.faturamento)} · anúncios {brl(g.anuncios)}</span></span>
          <button type="button" disabled={ocupado} onClick={() => void apagar(g.ids, `Desfazer esta importação? Os ${g.ids.length} lançamento(s) vindos de "${g.origem}" serão excluídos (vão para a lixeira). Lançamentos digitados à mão não são afetados.`)} className="rounded-lg border border-destructive/40 px-3 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-40">Desfazer importação</button>
        </li>)}
      </ul> : <p className="text-xs text-muted-foreground">Nenhuma importação de arquivo salva.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{manuais} lançamento(s) digitado(s) à mão.</span>
        <button type="button" disabled={ocupado} onClick={() => { if (confirm(`Excluir TODOS os ${itens.length} lançamentos de marketing (importados e digitados à mão)?`)) void apagar(itens.map((i) => i.id), "Tem certeza? Essa ação apaga a aba Marketing digital inteira (os itens vão para a lixeira por 30 dias)."); }} className="font-semibold text-destructive underline disabled:opacity-40">Excluir todos os lançamentos de marketing</button>
      </div>
    </div>
  );
}
