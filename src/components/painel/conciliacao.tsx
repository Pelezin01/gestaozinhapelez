import { useContext, useMemo, useState } from "react";
import { CheckCircle2, FileUp, Link2, Link2Off, Plus } from "lucide-react";
import { brl, dataBR } from "@/lib/formatar";
import { conciliar, decodificar, detectarColunas, lerCSV, lerOFX, linhasDoCSV, type Conciliados, type LinhaExtrato, type MapaColunas } from "@/lib/conciliacao";
import type { ResumoConta } from "@/lib/account-balances";
import { CatsCtx } from "@/components/painel/contextos";
import { avisar } from "@/lib/avisar";
import { Card } from "@/components/painel/ui";
import { inp2 } from "@/components/painel/tipos";

export function ConciliacaoTab({ resumo, conciliados, setConciliados, onLancar }: {
  resumo: ResumoConta[];
  conciliados: Conciliados; setConciliados: React.Dispatch<React.SetStateAction<Conciliados>>;
  onLancar: (l: LinhaExtrato, conta: string, categoria: string) => void;
}) {
  const cats = useContext(CatsCtx);
  const [contaId, setContaId] = useState(resumo[0]?.conta.id ?? "");
  const [arquivo, setArquivo] = useState("");
  const [erro, setErro] = useState("");
  const [extrato, setExtrato] = useState<LinhaExtrato[]>([]);
  const [csv, setCsv] = useState<{ tabela: string[][]; mapa: MapaColunas; cab: boolean } | null>(null);
  const [ignoradas, setIgnoradas] = useState<Set<string>>(new Set());
  const [lancando, setLancando] = useState<string | null>(null);

  const conta = resumo.find((r) => r.conta.id === contaId) ?? resumo[0];
  const linhas = useMemo(() => (csv ? linhasDoCSV(csv.tabela, csv.mapa, csv.cab) : extrato), [csv, extrato]);
  const r = useMemo(() => conciliar(linhas, conta?.movimentos ?? [], conciliados[conta?.conta.id ?? ""] ?? {}), [linhas, conta, conciliados]);
  const soExtrato = r.soExtrato.filter((l) => !ignoradas.has(l.id));

  async function abrir(file: File) {
    setErro(""); setIgnoradas(new Set()); setArquivo(file.name);
    const txt = decodificar(await file.arrayBuffer());
    if (/<STMTTRN>/i.test(txt)) {
      const l = lerOFX(txt); setCsv(null); setExtrato(l);
      if (!l.length) setErro("Não encontrei lançamentos neste arquivo OFX.");
      return;
    }
    const tabela = lerCSV(txt);
    if (tabela.length < 1 || (tabela[0]?.length ?? 0) < 2) { setErro("Formato não reconhecido. Use o extrato em OFX ou CSV exportado pelo banco."); setCsv(null); setExtrato([]); return; }
    const { mapa, temCabecalho } = detectarColunas(tabela);
    setExtrato([]); setCsv({ tabela, mapa, cab: temCabecalho });
  }
  const salvarPar = (movId: string, linhaId: string | null) => setConciliados((c) => {
    const id = conta?.conta.id ?? ""; const atual = { ...(c[id] ?? {}) };
    if (linhaId) atual[movId] = linhaId; else delete atual[movId];
    return { ...c, [id]: atual };
  });
  const confirmarPar = (movId: string, linhaId: string | null) => { salvarPar(movId, linhaId); avisar(linhaId ? "sucesso" : "info", linhaId ? "Lançamento conferido" : "Conferência desfeita"); };
  const colunas = csv?.tabela[0]?.map((c, i) => (csv.cab ? c || `Coluna ${i + 1}` : `Coluna ${i + 1} (${c.slice(0, 18)})`)) ?? [];

  return (
    <div className="space-y-6">
      <Card title="Importar extrato do banco">
        <div className="grid gap-3 md:grid-cols-3 md:items-end">
          <label className="text-sm">Conta<select value={conta?.conta.id ?? ""} onChange={(e) => setContaId(e.target.value)} className={inp2}>{resumo.map((x) => <option key={x.conta.id} value={x.conta.id}>{x.conta.nome}</option>)}</select></label>
          <label className="text-sm md:col-span-2">Arquivo do extrato (OFX ou CSV)
            <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input bg-background px-3 py-2 text-muted-foreground hover:bg-muted">
              <FileUp size={16} />{arquivo || "Escolher arquivo…"}
              <input type="file" accept=".ofx,.qfx,.csv,.txt" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void abrir(f); e.target.value = ""; }} />
            </span>
          </label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">No app ou site do banco, exporte o extrato em OFX (melhor opção) ou CSV. O arquivo é lido só aqui no navegador e não é enviado para lugar nenhum.</p>
        {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
        {csv && <div className="mt-4 grid gap-3 rounded-lg bg-muted/40 p-3 md:grid-cols-4 md:items-end">
          {(["data", "descricao", "valor"] as const).map((k) => (
            <label key={k} className="text-sm">{k === "data" ? "Coluna da data" : k === "descricao" ? "Coluna da descrição" : "Coluna do valor"}
              <select value={csv.mapa[k]} onChange={(e) => setCsv({ ...csv, mapa: k === "valor" ? { data: csv.mapa.data, descricao: csv.mapa.descricao, valor: Number(e.target.value) } : { ...csv.mapa, [k]: Number(e.target.value) } })} className={inp2}>{colunas.map((c, i) => <option key={i} value={i}>{c}</option>)}</select>
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={csv.cab} onChange={(e) => setCsv({ ...csv, cab: e.target.checked })} />Primeira linha é cabeçalho</label>
          {csv.mapa.credito !== undefined && <p className="text-xs text-muted-foreground md:col-span-4">Usando colunas separadas de crédito e débito.</p>}
        </div>}
      </Card>

      {linhas.length > 0 && <>
        <section className="grid grid-cols-3 gap-2 sm:gap-4">
          <Resumo titulo="Conferidos" valor={r.pares.length} tom="text-primary" />
          <Resumo titulo="Só no extrato" valor={soExtrato.length} tom="text-accent" />
          <Resumo titulo="Só no painel" valor={r.soSistema.length} tom="text-destructive" />
        </section>
        <p className="text-xs text-muted-foreground">Extrato de {dataBR(r.periodo.inicio)} a {dataBR(r.periodo.fim)} · {linhas.length} lançamento(s). Pares são sugeridos pelo mesmo valor com até 3 dias de diferença.</p>

        <Card title="Só no extrato: faltam no painel">
          {!soExtrato.length ? <p className="text-sm text-muted-foreground">Tudo que está no extrato já está no painel.</p> : <ul className="divide-y divide-border">
            {soExtrato.map((l) => (
              <li key={l.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-medium">{l.descricao}</p><p className="text-xs text-muted-foreground">{dataBR(l.data)}</p></div>
                  <div className="flex items-center gap-3">
                    <span className={`font-semibold ${l.valor >= 0 ? "text-primary" : "text-destructive"}`}>{brl(l.valor)}</span>
                    <button onClick={() => setLancando(lancando === l.id ? null : l.id)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><Plus size={13} />Lançar</button>
                    <button onClick={() => { setIgnoradas((s) => new Set(s).add(l.id)); avisar("info", "Linha ignorada", l.descricao); }} className="text-xs text-muted-foreground hover:text-foreground">Ignorar</button>
                  </div>
                </div>
                {lancando === l.id && <form className="mt-2 flex flex-wrap items-end gap-2 rounded-lg bg-muted/40 p-2" onSubmit={(e) => { e.preventDefault(); onLancar(l, conta?.conta.id ?? "", String(new FormData(e.currentTarget).get("categoria"))); setLancando(null); }}>
                  <label className="text-xs">Lançar como {l.valor >= 0 ? "receita" : "despesa"} na categoria
                    <select name="categoria" className="mt-1 block rounded-lg border border-input bg-background px-2 py-1 text-sm">{(l.valor >= 0 ? cats.receitas : cats.despesas).map((c) => <option key={c}>{c}</option>)}</select></label>
                  <button className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Confirmar</button>
                </form>}
              </li>
            ))}
          </ul>}
        </Card>

        <Card title="Só no painel: não aparecem no extrato">
          {!r.soSistema.length ? <p className="text-sm text-muted-foreground">Todos os lançamentos do período estão no extrato.</p> : <ul className="divide-y divide-border">
            {r.soSistema.map((m) => <li key={m.id} className="flex justify-between gap-2 py-2 text-sm"><span>{dataBR(m.data)} · {m.nome}</span><span className={m.valor >= 0 ? "text-primary" : "text-destructive"}>{brl(m.valor)}</span></li>)}
          </ul>}
          <p className="mt-2 text-xs text-muted-foreground">Podem ser lançamentos na conta errada, com valor diferente ou que ainda não caíram no banco.</p>
        </Card>

        <Card title="Conferidos">
          <ul className="divide-y divide-border">
            {r.pares.map(({ linha, mov, confirmado }) => (
              <li key={linha.id + mov.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0"><p className="truncate"><CheckCircle2 size={14} className={`mr-1 inline ${confirmado ? "text-primary" : "text-muted-foreground"}`} />{mov.nome}</p><p className="truncate text-xs text-muted-foreground">Banco: {dataBR(linha.data)} · {linha.descricao}</p></div>
                <div className="flex items-center gap-3">
                  <span className={mov.valor >= 0 ? "text-primary" : "text-destructive"}>{brl(mov.valor)}</span>
                  {confirmado
                    ? <button onClick={() => confirmarPar(mov.id, null)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"><Link2Off size={13} />Desfazer</button>
                    : <button onClick={() => confirmarPar(mov.id, linha.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><Link2 size={13} />Confirmar</button>}
                </div>
              </li>
            ))}
          </ul>
          {!r.pares.length && <p className="text-sm text-muted-foreground">Nenhum par encontrado.</p>}
        </Card>
      </>}
    </div>
  );
}

function Resumo({ titulo, valor, tom }: { titulo: string; valor: number; tom: string }) {
  return <div className="rounded-xl border border-border bg-card p-3 sm:p-5"><p className="mb-1 text-xs text-muted-foreground">{titulo}</p><p className={`font-display text-xl font-bold sm:text-2xl ${tom}`}>{valor}</p></div>;
}
