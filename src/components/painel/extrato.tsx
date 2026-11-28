import { useContext, useMemo, useState } from "react";
import { FileUp, Plus, Trash2 } from "lucide-react";
import { dataBR, dinheiro } from "@/lib/formatar";
import { decodificar, lerCSV, type LinhaExtrato } from "@/lib/conciliacao";
import { lerPlanilha } from "@/lib/marketing-importar";
import { moedaDe, type ResumoConta } from "@/lib/account-balances";
import {
  analisarExtrato, CAPITAL, conferirAnuncios, ehCobrancaDeAnuncio, carregarExtratos, carregarMeusNomes, MEUS_NOMES_KEY, separarNomes, sugerirTransferencias, carregarRegras, chaveDescricao, EXTRATOS_KEY, juntarExtrato, linhasDoArquivo, REGRAS_EXTRATO_KEY, totaisExtrato,
  type Extratos, type LinhaSalva, type LinhaVista, type RegrasExtrato,
} from "@/lib/extrato";
import { usePersistente } from "@/hooks/usePersistente";
import { CatsCtx } from "@/components/painel/contextos";
import { avisar } from "@/lib/avisar";
import { Card } from "@/components/painel/ui";
import { inp2 } from "@/components/painel/tipos";

type Filtro = "pendente" | "todas" | "no-painel" | "ignorada" | "antes" | "anuncio";
const FILTROS: [Filtro, string][] = [["pendente", "Faltam no painel"], ["todas", "Todas"], ["no-painel", "Já no painel"], ["ignorada", "Ignoradas"], ["antes", "Antes do saldo inicial"], ["anuncio", "Anúncios (já no Marketing)"]];

/** Bank statement of each account: read the bank file, name and categorize each line, then send the missing ones to the panel. */
export function ExtratoBanco({ resumo, onLancar, onInicioEm, onTransferir }: { resumo: ResumoConta[]; onLancar: (l: LinhaExtrato, conta: string, categoria: string) => string; onInicioEm: (conta: string, data: string | undefined) => void;
  /** Registers a transfer between two accounts and returns its id (its movements are id+"s" on `de` and id+"e" on `para`). */
  onTransferir: (t: { data: string; de: string; para: string; valor: number }) => string }) {
  const cats = useContext(CatsCtx);
  const [extratos, setExtratos] = usePersistente<Extratos>(EXTRATOS_KEY, carregarExtratos, {});
  const [regras, setRegras] = usePersistente<RegrasExtrato>(REGRAS_EXTRATO_KEY, carregarRegras, {});
  const [meusNomes, setMeusNomes] = usePersistente<string[]>(MEUS_NOMES_KEY, carregarMeusNomes, []);
  const [contaId, setContaId] = useState(resumo[0]?.conta.id ?? "");
  const [filtro, setFiltro] = useState<Filtro>("pendente");
  const [busca, setBusca] = useState("");
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState("");
  const conta = resumo.find((r) => r.conta.id === contaId) ?? resumo[0];
  const id = conta?.conta.id ?? "";
  const linhas = useMemo(() => extratos[id] ?? [], [extratos, id]);
  const vistas = useMemo(() => analisarExtrato(linhas, conta?.movimentos ?? [], regras, conta?.conta.inicioEm, meusNomes), [linhas, conta, regras, meusNomes]);
  // Only between accounts in the same currency: the same amount on both sides means the money just moved.
  const sugestoes = useMemo(() => {
    const m = sugerirTransferencias(id, extratos);
    for (const [k, v] of m) if (moedaDe(resumo.find((r) => r.conta.id === v.conta)?.conta) !== moedaDe(conta?.conta)) m.delete(k);
    return m;
  }, [id, extratos, resumo, conta]);
  const nomeConta = (cid: string) => resumo.find((r) => r.conta.id === cid)?.conta.nome ?? "outra conta";
  function transferir(l: LinhaVista) {
    const s = sugestoes.get(l.id);
    if (!s) return;
    const saiu = l.valor < 0;
    const tid = onTransferir({ data: l.data, de: saiu ? id : s.conta, para: saiu ? s.conta : id, valor: Math.abs(l.valor) });
    setExtratos((e) => ({ ...e,
      [id]: (e[id] ?? []).map((x) => (x.id === l.id ? { ...x, lancado: tid + (saiu ? "s" : "e") } : x)),
      [s.conta]: (e[s.conta] ?? []).map((x) => (x.id === s.linha ? { ...x, lancado: tid + (saiu ? "e" : "s") } : x)) }));
    avisar("sucesso", "Transferência registrada", `${saiu ? conta?.conta.nome : nomeConta(s.conta)} → ${saiu ? nomeConta(s.conta) : conta?.conta.nome}`);
  }
  // Statement amounts are in the account's own currency (US$ on a dollar account).
  const fmt = (n: number) => dinheiro(n, moedaDe(conta?.conta));
  const ads = useMemo(() => conferirAnuncios(vistas, conta?.movimentos ?? []), [vistas, conta]);
  const tot = useMemo(() => totaisExtrato(vistas), [vistas]);
  const q = chaveDescricao(busca);
  const mostradas = vistas.filter((l) => (filtro === "todas" || l.situacao === filtro) && (!q || chaveDescricao(`${l.descricao} ${l.nomeFinal} ${l.categoriaFinal ?? ""}`).includes(q)));
  const marcaveis = mostradas.filter((l) => l.situacao === "pendente");

  async function abrir(file: File) {
    setErro("");
    try {
      const buf = await file.arrayBuffer();
      const xlsx = /\.xlsx$/i.test(file.name);
      const txt = xlsx ? null : decodificar(buf);
      const novas = linhasDoArquivo(txt, xlsx ? await lerPlanilha(file.name, buf) : txt ? lerCSV(txt) : null);
      if (!novas.length) return setErro("Não encontrei lançamentos neste arquivo. Exporte o extrato em OFX, CSV ou Excel (.xlsx). PDF não é lido.");
      const r = juntarExtrato(linhas, novas);
      setExtratos((e) => ({ ...e, [id]: r.linhas }));
      avisar("sucesso", r.novas ? `${r.novas} lançamento(s) novo(s) no extrato` : "Nada novo: o extrato já tinha todas essas linhas", conta?.conta.nome);
    } catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível ler o arquivo."); }
  }
  const mudar = (lid: string, f: (l: LinhaSalva) => LinhaSalva) => setExtratos((e) => ({ ...e, [id]: (e[id] ?? []).map((l) => (l.id === lid ? f(l) : l)) }));
  function renomear(l: LinhaVista, nome: string) {
    const n = nome.trim();
    if (n === l.nomeFinal) return;
    mudar(l.id, (x) => ({ ...x, nome: n || undefined }));
    // Remembered for every line with the same bank description, in this and the next statements.
    const k = chaveDescricao(l.descricao);
    if (k && n && n !== l.descricao) setRegras((r) => ({ ...r, [k]: { nome: n, ...(l.categoriaFinal ? { categoria: l.categoriaFinal } : {}) } }));
  }
  function categorizar(l: LinhaVista, categoria: string) {
    mudar(l.id, (x) => ({ ...x, categoria: categoria || undefined }));
    const k = chaveDescricao(l.descricao);
    if (k && categoria) setRegras((r) => ({ ...r, [k]: { nome: r[k]?.nome ?? l.nomeFinal, categoria } }));
  }
  function lancar(ls: LinhaVista[]) {
    const sem = ls.filter((l) => !l.categoriaFinal);
    if (sem.length) return setErro(`Escolha a categoria antes de lançar: ${sem.slice(0, 3).map((l) => l.nomeFinal).join(", ")}${sem.length > 3 ? "…" : ""}`);
    setErro("");
    const criados = new Map(ls.map((l) => [l.id, onLancar({ id: l.id, data: l.data, descricao: l.nomeFinal, valor: l.valor }, id, l.categoriaFinal!)]));
    setExtratos((e) => ({ ...e, [id]: (e[id] ?? []).map((l) => (criados.has(l.id) ? { ...l, lancado: criados.get(l.id) } : l)) }));
    setMarcadas(new Set());
    avisar("sucesso", `${ls.length} lançamento(s) enviado(s) para o painel`);
  }
  const apagar = () => { if (confirm(`Apagar o extrato guardado de ${conta?.conta.nome}? Os lançamentos já enviados para o painel continuam lá.`)) { setExtratos((e) => { const { [id]: _, ...resto } = e; return resto; }); setMarcadas(new Set()); } };

  return (
    <section aria-labelledby="extrato-titulo" className="space-y-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="extrato-titulo" className="font-display text-xl font-bold">Extrato do banco</h2>
        {tot.periodo && <span className="text-sm text-muted-foreground">{tot.periodo} · {linhas.length} lançamento(s)</span>}
      </div>
      <div className="grid gap-3 md:grid-cols-3 md:items-end">
        <label className="text-sm">Conta<select value={id} onChange={(e) => { setContaId(e.target.value); setMarcadas(new Set()); }} className={inp2}>{resumo.map((x) => <option key={x.conta.id} value={x.conta.id}>{x.conta.nome}</option>)}</select></label>
        <label className="text-sm md:col-span-2">Arquivo do extrato (OFX, CSV ou Excel)
          <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input bg-background px-3 py-2 text-muted-foreground hover:bg-muted">
            <FileUp size={16} />Escolher arquivo…
            <input type="file" accept=".ofx,.qfx,.csv,.txt,.xlsx" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void abrir(f); e.target.value = ""; }} />
          </span>
        </label>
      </div>
      {conta && <div className={`flex flex-wrap items-end gap-3 rounded-lg px-3 py-2 text-xs ${conta.conta.inicioEm ? "bg-muted/40" : "border border-accent/50 bg-accent/10"}`}>
        <label>O saldo inicial desta conta ({fmt(conta.conta.inicial)}) é do dia
          <input type="date" aria-label="Data do saldo inicial" value={conta.conta.inicioEm ?? ""} onChange={(e) => onInicioEm(id, e.target.value || undefined)} className="ml-2 rounded border border-input bg-background px-2 py-0.5" /></label>
        <span className="text-muted-foreground">{conta.conta.inicioEm ? "Linhas do extrato antes dessa data já estão dentro do saldo inicial e não são lançadas." : "Informe a data: assim o extrato não lança de novo o que já está no saldo inicial."}</span>
      </div>}
      <label className="block text-xs">Nomes que são seus (você, sócios, empresa, CPF/CNPJ), separados por vírgula
        <input key={meusNomes.join("|")} defaultValue={meusNomes.join(", ")} onBlur={(e) => setMeusNomes(separarNomes(e.target.value))} placeholder="Ex.: Maria Souza, Minha Empresa Ltda, 12.345.678/0001-90" className={inp2} />
        <span className="text-muted-foreground">Dinheiro que chega de um desses nomes já vem como "Entrada de capital" (não é receita). Você pode trocar a categoria se não for.</span>
      </label>
      <p className="text-xs text-muted-foreground">Pode importar o mesmo período de novo: só entram as linhas novas. Os nomes que você dá ficam guardados e são usados nas próximas vezes para a mesma descrição do banco.</p>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}

      {linhas.length > 0 && <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-4">
          <Total t="Entradas" v={fmt(tot.entradas)} tom="text-primary" />
          <Total t="Saídas" v={fmt(tot.saidas)} tom="text-destructive" />
          <Total t="Resultado" v={fmt(tot.resultado)} tom={tot.resultado >= 0 ? "text-primary" : "text-destructive"} />
          <Total t="Faltam no painel" v={String(tot.pendentes)} tom={tot.pendentes ? "text-accent" : "text-primary"} />
        </div>

        {ads && <div className={`rounded-lg border px-3 py-2 text-sm ${Math.abs(ads.diferenca) > Math.max(1, ads.cobrado * 0.05) ? "border-accent/50 bg-accent/10" : "border-border bg-muted/40"}`}>
          <p className="font-semibold">Cobranças de anúncios × Marketing digital ({dataBR(ads.ini)} a {dataBR(ads.fim)})</p>
          <p className="mt-1 flex flex-wrap gap-x-4">
            <span>Cobrado no extrato: <b>{fmt(ads.cobrado)}</b> ({ads.n})</span>
            <span>Anúncios no Marketing por esta conta: <b>{fmt(ads.marketing)}</b></span>
            <span>Diferença: <b className={Math.abs(ads.diferenca) > Math.max(1, ads.cobrado * 0.05) ? "text-accent" : "text-primary"}>{ads.diferenca >= 0 ? "+" : "−"}{fmt(Math.abs(ads.diferenca))}</b></span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Essas cobranças já entram pelo Marketing digital, então não são lançadas daqui (seria contar os anúncios duas vezes). A plataforma cobra quando o gasto atinge o limite, não todo dia: uma diferença pequena costuma ser gasto ainda não cobrado ou cobrança de um gasto do período anterior. Uma diferença grande pode ser um dia que faltou importar no Marketing ou anúncio pago por outra conta.</p>
        </div>}

        <Card title="Para onde foi o dinheiro">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Nome ou categoria</th><th className="text-right">Qtd.</th><th className="text-right">Entradas</th><th className="text-right">Saídas</th></tr></thead>
              <tbody>{tot.grupos.slice(0, 15).map((g) => <tr key={g.nome} className="border-b border-border/50"><td className="py-1.5">{g.nome}</td><td className="text-right">{g.n}</td><td className="text-right text-primary">{g.entradas ? fmt(g.entradas) : "—"}</td><td className="text-right text-destructive">{g.saidas ? fmt(g.saidas) : "—"}</td></tr>)}</tbody>
            </table>
          </div>
          {tot.grupos.length > 15 && <p className="mt-2 text-xs text-muted-foreground">Mostrando os 15 maiores de {tot.grupos.length}.</p>}
        </Card>

        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Filtrar extrato" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {FILTROS.filter(([f]) => (f !== "antes" && f !== "anuncio") || vistas.some((l) => l.situacao === f)).map(([f, n]) => <button key={f} role="tab" aria-selected={filtro === f} onClick={() => { setFiltro(f); setMarcadas(new Set()); }} className={`rounded-md px-3 py-1 text-xs font-semibold ${filtro === f ? "bg-card shadow" : "text-muted-foreground"}`}>{n} ({f === "todas" ? vistas.length : vistas.filter((l) => l.situacao === f).length})</button>)}
          </div>
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar…" aria-label="Buscar no extrato" className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm" />
          {marcadas.size > 0 && <button onClick={() => lancar(vistas.filter((l) => marcadas.has(l.id)))} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"><Plus size={13} />Lançar selecionados ({marcadas.size})</button>}
          <button onClick={apagar} className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"><Trash2 size={13} />Apagar extrato</button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b border-border">
              <th className="w-8 py-2">{marcaveis.length > 0 && <input type="checkbox" aria-label="Selecionar todas" checked={marcaveis.every((l) => marcadas.has(l.id))} onChange={(e) => setMarcadas(e.target.checked ? new Set(marcaveis.map((l) => l.id)) : new Set())} />}</th>
              <th>Data</th><th>O que foi</th><th>Categoria</th><th className="text-right">Valor</th><th><span className="sr-only">Ações</span></th>
            </tr></thead>
            <tbody>{mostradas.map((l) => (
              <tr key={l.id} className={`border-b border-border/50 align-top ${l.situacao === "ignorada" ? "opacity-50" : ""}`}>
                <td className="py-2">{l.situacao === "pendente" && <input type="checkbox" aria-label={`Selecionar ${l.nomeFinal}`} checked={marcadas.has(l.id)} onChange={(e) => setMarcadas((s) => { const n = new Set(s); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })} />}</td>
                <td className="whitespace-nowrap py-2 pr-2">{dataBR(l.data)}</td>
                <td className="min-w-48 py-1 pr-2">
                  <input key={l.nomeFinal} defaultValue={l.nomeFinal} aria-label={`Nome de ${l.descricao}`} onBlur={(e) => renomear(l, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-input focus:border-input focus:bg-background" />
                  <p className="truncate px-1 text-xs text-muted-foreground" title={l.descricao}>{l.nomeFinal !== l.descricao ? `Banco: ${l.descricao}` : ""}{l.porRegra ? " · nome lembrado" : ""}{l.sugeridoCapital ? " · veio de um nome seu" : ""}{l.situacao === "pendente" && l.valor < 0 && ehCobrancaDeAnuncio(l.descricao) ? " · cobrança de anúncio: não há anúncios do Marketing pagos por esta conta" : ""}{l.movimento ? ` · no painel como "${l.movimento}"` : ""}</p>
                </td>
                <td className="py-1 pr-2">{l.situacao !== "ignorada" && <select aria-label={`Categoria de ${l.nomeFinal}`} value={l.categoriaFinal ?? ""} onChange={(e) => categorizar(l, e.target.value)} className="rounded border border-input bg-background px-1 py-0.5 text-xs">
                  <option value="">Escolher…</option>{(l.valor >= 0 ? cats.receitas : cats.despesas).map((c) => <option key={c}>{c}</option>)}{l.valor > 0 && <option value={CAPITAL}>{CAPITAL}</option>}</select>}</td>
                <td className={`whitespace-nowrap py-2 text-right font-semibold ${l.valor >= 0 ? "text-primary" : "text-destructive"}`}>{fmt(l.valor)}</td>
                <td className="whitespace-nowrap py-1 pl-2 text-right">
                  {l.situacao === "no-painel" && <span className="text-xs text-primary">✓ no painel</span>}
                  {l.situacao === "pendente" && sugestoes.has(l.id) && <button onClick={() => transferir(l)} title="Mesmo valor saiu de uma conta e entrou na outra: só muda o saldo das duas, não é receita nem despesa" className="mr-1 rounded-lg bg-chart-3/15 px-2 py-1 text-xs font-semibold text-chart-3 hover:bg-chart-3/25">Transferência {l.valor < 0 ? "para" : "de"} {nomeConta(sugestoes.get(l.id)!.conta)}</button>}
                  {l.situacao === "pendente" && <><button onClick={() => lancar([l])} className="rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted">Lançar</button><button onClick={() => mudar(l.id, (x) => ({ ...x, ignorada: true }))} title="Use para transferências entre suas contas e o que não é receita nem despesa" className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted">Ignorar</button></>}
                  {l.situacao === "anuncio" && <span title="Já está no painel pelo Marketing digital" className="text-xs text-primary">✓ anúncio no Marketing</span>}
                  {l.situacao === "antes" && <span title="Já está dentro do saldo inicial da conta" className="text-xs text-muted-foreground">no saldo inicial</span>}
                  {l.situacao === "ignorada" && <button onClick={() => mudar(l.id, (x) => ({ ...x, ignorada: undefined }))} className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted">Restaurar</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
          {!mostradas.length && <p className="py-3 text-sm text-muted-foreground">{filtro === "pendente" ? "Tudo do extrato já está no painel." : "Nenhum lançamento aqui."}</p>}
        </div>
        <p className="text-xs text-muted-foreground">"Já no painel" quer dizer que existe um lançamento desta conta com o mesmo valor em até 3 dias. Lançar cria uma receita (entrada) ou despesa (saída) nesta conta; dinheiro seu, investimento ou empréstimo que entrou vai como "Entrada de capital", que não conta como faturamento. Em conta de outra moeda, o valor do extrato é convertido pela cotação da conta. Transferências entre suas contas devem ser ignoradas, para não contar duas vezes.</p>
      </>}
    </section>
  );
}

function Total({ t, v, tom }: { t: string; v: string; tom: string }) {
  return <div className="rounded-xl border border-border bg-card p-3 sm:p-4"><p className="mb-1 text-xs text-muted-foreground">{t}</p><p className={`font-display text-lg font-bold sm:text-xl ${tom}`}>{v}</p></div>;
}
