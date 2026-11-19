import { useContext, useState } from "react";
import { CalendarClock, CheckCircle2, Pause, Pencil, Play, Repeat, RotateCcw, Trash2, TrendingDown, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { brl, cotacaoFmt, dataBR, dinheiro, hojeLocal, mesCurto, r2, somarDias, somarMeses, uid } from "@/lib/formatar";
import { ehEmMoeda, statusPagar, vencimentoNoMes, type AjustePagamento, type ContaPagar, type EmMoeda, type Recorrente, type StatusPagar } from "@/lib/contas-pagar";
import { MOEDAS, cotacaoOuUm, moedaDe, simboloDe, type Moeda } from "@/lib/account-balances";
import { cotacaoDaMoeda } from "@/lib/cotacoes";
import { CatsCtx, ContasCtx, FormasCtx, MercadoCtx } from "@/components/painel/contextos";
import { ContaSelect, FormaSelect } from "@/components/painel/contexto";
import { Card, Kpi } from "@/components/painel/ui";
import { inp2 } from "@/components/painel/tipos";

const ROTULO: Record<StatusPagar, [string, string]> = {
  paga: ["Paga", "bg-primary/15 text-primary"],
  vencida: ["Vencida", "bg-destructive/15 text-destructive"],
  "vence-hoje": ["Vence hoje", "bg-warning/15 text-warning"],
  "a-vencer": ["A vencer", "bg-muted text-muted-foreground"],
};
type Filtro = "abertas" | "vencidas" | "pagas" | "todas";

export function ContasPagarTab({ itens, setItens, recorrentes, setRecorrentes, fornecedores, onPagar, onDesfazer }: {
  itens: ContaPagar[]; setItens: React.Dispatch<React.SetStateAction<ContaPagar[]>>;
  recorrentes: Recorrente[]; setRecorrentes: React.Dispatch<React.SetStateAction<Recorrente[]>>;
  fornecedores: string[];
  onPagar: (c: ContaPagar, data: string, conta: string, forma: string, ajuste?: AjustePagamento) => void;
  onDesfazer: (c: ContaPagar) => void;
}) {
  const hoje = hojeLocal();
  const cats = useContext(CatsCtx);
  const contas = useContext(ContasCtx);
  const formas = useContext(FormasCtx);
  const mercado = useContext(MercadoCtx);
  const cotacao = (m: Moeda) => cotacaoDaMoeda(m, contas, mercado);
  const [filtro, setFiltro] = useState<Filtro>("abertas");
  const [editando, setEditando] = useState<ContaPagar | null>(null);
  const [pagando, setPagando] = useState<ContaPagar | null>(null);
  const [editRec, setEditRec] = useState<Recorrente | null>(null);
  const [novaRec, setNovaRec] = useState(false);

  const abertas = itens.filter((c) => !c.pagoEm);
  const vencidas = abertas.filter((c) => c.vencimento < hoje);
  const semana = abertas.filter((c) => c.vencimento >= hoje && c.vencimento <= somarDias(hoje, 7));
  const pagasMes = itens.filter((c) => c.pagoEm?.startsWith(hoje.slice(0, 7)));
  const lista = itens
    .filter((c) => filtro === "todas" || (filtro === "pagas" ? !!c.pagoEm : filtro === "vencidas" ? !c.pagoEm && c.vencimento < hoje : !c.pagoEm))
    .sort((a, b) => (filtro === "pagas" ? (b.pagoEm ?? "").localeCompare(a.pagoEm ?? "") : a.vencimento.localeCompare(b.vencimento)));
  const soma = (l: ContaPagar[]) => l.reduce((s, c) => s + c.valor, 0);
  const tipos = cats.despesas;

  function ler(f: FormData) {
    const g = (k: string) => String(f.get(k) ?? "").trim();
    const digitado = Number(f.get("valor")) || 0;
    const moeda = (g("moeda") || "BRL") as Moeda;
    // In another currency: keep the amount charged there and estimate it in reais at today's rate.
    const emMoeda: EmMoeda & { valor: number } = moeda === "BRL" ? { valor: digitado, moeda: undefined, valorMoeda: undefined }
      : { valor: r2(digitado * (cotacao(moeda) ?? 0)), moeda, valorMoeda: digitado };
    return { descricao: g("descricao"), fornecedor: g("fornecedor") || undefined, ...emMoeda, tipo: g("tipo") || tipos[0] || "Outros", conta: g("conta") || undefined, forma: g("forma") || undefined };
  }
  const semCotacao = (b: { moeda?: Moeda | undefined; valor: number }) => b.moeda && b.moeda !== "BRL" && !(b.valor > 0);
  const valorDe = (c: EmMoeda & { valor: number }) => ehEmMoeda(c)
    ? <>{dinheiro(c.valorMoeda, c.moeda)}<span className="block text-xs font-normal text-muted-foreground">≈ {brl(c.valor)}</span></>
    : brl(c.valor);
  function adicionar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); const base = ler(f);
    if (semCotacao(base)) return alert("Sem cotação para essa moeda. Cadastre uma conta nessa moeda ou aguarde a cotação do dia carregar.");
    if (!(base.valor > 0)) return;
    const vencimento = String(f.get("vencimento"));
    if (f.get("repetir") === "on") {
      const r: Recorrente = { id: uid(), ...base, dia: Number(vencimento.slice(8, 10)), inicio: vencimento.slice(0, 7), fim: String(f.get("fim") || "") || undefined, ativo: true, gerados: [] };
      setRecorrentes((s) => [...s, r]); // the bill for this month is generated right away
    } else setItens((s) => [...s, { id: uid(), ...base, vencimento }]);
    form.reset();
  }
  function salvarEdicao(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!editando) return; const f = new FormData(e.currentTarget);
    const c = { ...editando, ...ler(f), vencimento: String(f.get("vencimento")) };
    if (semCotacao(c)) return alert("Sem cotação para essa moeda.");
    setItens((s) => s.map((x) => (x.id === c.id ? c : x))); setEditando(null);
  }
  function salvarRec(e: React.FormEvent<HTMLFormElement>, atual: Recorrente | null) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    if (semCotacao(ler(f))) return alert("Sem cotação para essa moeda.");
    const dados = { ...ler(f), dia: Math.min(31, Math.max(1, Number(f.get("dia")) || 1)), inicio: String(f.get("inicio")), fim: String(f.get("fim") || "") || undefined };
    if (atual) setRecorrentes((s) => s.map((x) => (x.id === atual.id ? { ...x, ...dados } : x)));
    else setRecorrentes((s) => [...s, { id: uid(), ...dados, ativo: true, gerados: [] }]);
    setEditRec(null); setNovaRec(false);
  }

  const camposComuns = (c?: Partial<ContaPagar>) => <>
    <label className="text-sm">Descrição<input name="descricao" required defaultValue={c?.descricao} placeholder="Ex.: Aluguel da loja" className={inp2} /></label>
    <label className="text-sm">Fornecedor<input name="fornecedor" list="lista-fornecedores" defaultValue={c?.fornecedor} placeholder="Opcional" className={inp2} /></label>
    <CampoValorMoeda c={c} cotacao={cotacao} />
    <label className="text-sm">Categoria<select name="tipo" defaultValue={c?.tipo} className={inp2}>{[...new Set([...tipos, ...(c?.tipo ? [c.tipo] : [])])].map((t) => <option key={t}>{t}</option>)}</select></label>
    <label className="text-sm">Pagar pela conta<ContaSelect name="conta" defaultValue={c?.conta} /></label>
    <label className="text-sm">Forma de pagamento<FormaSelect name="forma" defaultValue={c?.forma} /></label>
  </>;

  return (
    <div className="space-y-6">
      <datalist id="lista-fornecedores">{fornecedores.map((f) => <option key={f} value={f} />)}</datalist>
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Em aberto" value={brl(soma(abertas))} sub={`${abertas.length} conta(s)`} icon={<Wallet size={18} />} tone="text-accent" />
        <Kpi label="Vencidas" value={brl(soma(vencidas))} sub={`${vencidas.length} conta(s)`} icon={<TrendingDown size={18} />} tone="text-destructive" />
        <Kpi label="Próximos 7 dias" value={brl(soma(semana))} sub={`${semana.length} conta(s)`} icon={<CalendarClock size={18} />} tone="text-chart-3" />
        <Kpi label="Pagas neste mês" value={brl(soma(pagasMes))} sub={`${pagasMes.length} conta(s)`} icon={<CheckCircle2 size={18} />} tone="text-primary" />
      </section>

      <Card title="Nova conta a pagar">
        <form onSubmit={adicionar} className="grid gap-3 md:grid-cols-3 md:items-end">
          {camposComuns()}
          <label className="text-sm">Vencimento<input name="vencimento" type="date" required defaultValue={hoje} className={inp2} /></label>
          <label className="flex items-center gap-2 self-center pt-5 text-sm"><input name="repetir" type="checkbox" />Repetir todo mês (conta recorrente)</label>
          <label className="text-sm">Repetir até (opcional)<input name="fim" type="month" className={inp2} /></label>
          <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground md:col-span-3">Adicionar</button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">Ao marcar como paga, a conta vira uma despesa na data do pagamento e sai do saldo da conta escolhida. Contas recorrentes geram a conta de cada mês automaticamente.</p>
      </Card>

      <Card title="Contas">
        <div className="mb-4 flex flex-wrap gap-2">
          {([["abertas", "Em aberto", abertas.length], ["vencidas", "Vencidas", vencidas.length], ["pagas", "Pagas", itens.length - abertas.length], ["todas", "Todas", itens.length]] as const).map(([k, l, q]) => (
            <button key={k} onClick={() => setFiltro(k)} aria-pressed={filtro === k} className={`rounded-full border px-3 py-1.5 text-sm ${filtro === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>{l} <span className="opacity-70">({q})</span></button>
          ))}
        </div>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Vencimento</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th>Situação</th><th className="text-right">Valor</th><th><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>{lista.map((c) => {
            const st = statusPagar(c, hoje); const [rot, cls] = ROTULO[st];
            return (
              <tr key={c.id} className="border-b border-border/50">
                <td className="whitespace-nowrap py-3">{dataBR(c.vencimento)}</td>
                <td><p className="font-medium">{c.descricao}{c.recorrenteId && <Repeat size={12} className="ml-1 inline text-muted-foreground" aria-label="recorrente" />}</p>{c.fornecedor && <p className="text-xs text-muted-foreground">{c.fornecedor}</p>}</td>
                <td className="text-muted-foreground">{c.tipo}</td>
                <td className="text-muted-foreground">{contas.find((x) => x.id === c.conta)?.nome ?? contas[0]?.nome ?? "—"}</td>
                <td><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{rot}{c.pagoEm ? ` em ${dataBR(c.pagoEm)}` : ""}</span></td>
                <td className="whitespace-nowrap text-right font-semibold">{valorDe(c)}</td>
                <td className="whitespace-nowrap pl-3 text-right">
                  {c.pagoEm
                    ? <button onClick={() => { if (confirm("Desfazer o pagamento? A despesa lançada será removida e o valor volta ao saldo da conta.")) onDesfazer(c); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"><RotateCcw size={13} />Desfazer</button>
                    : <button onClick={() => setPagando(c)} className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Pagar</button>}
                  {!c.pagoEm && <button aria-label="Editar conta" onClick={() => setEditando(c)} className="ml-2 text-muted-foreground hover:text-foreground"><Pencil size={14} /></button>}
                  <button aria-label="Excluir conta" onClick={() => { if (confirm(c.pagoEm ? "Excluir esta conta? A despesa já lançada continua em Transações." : "Excluir esta conta a pagar?")) setItens((s) => s.filter((x) => x.id !== c.id)); }} className="ml-2 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
        {!lista.length && <p className="py-6 text-center text-sm text-muted-foreground">{itens.length ? "Nenhuma conta neste filtro." : "Nenhuma conta a pagar. Cadastre boletos e fornecedores acima."}</p>}
      </Card>

      <Card title="Contas recorrentes">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Aluguel, internet, assinaturas… A conta de cada mês é criada sozinha no começo do mês.</p>
          <button onClick={() => setNovaRec(true)} className="rounded-lg border border-input px-3 py-1.5 text-sm font-semibold hover:bg-muted">Nova recorrente</button>
        </div>
        <ul className="divide-y divide-border">
          {recorrentes.map((r) => (
            <li key={r.id} className={`flex flex-wrap items-center justify-between gap-2 py-3 text-sm ${r.ativo ? "" : "opacity-60"}`}>
              <div>
                <p className="font-medium">{r.descricao}{r.fornecedor ? ` · ${r.fornecedor}` : ""}</p>
                <p className="text-xs text-muted-foreground">Todo dia {r.dia} · {r.tipo} · desde {mesCurto(r.inicio)}{r.fim ? ` até ${mesCurto(r.fim)}` : ""} · próxima: {proxima(r, hoje)}{r.ativo ? "" : " · pausada"}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-right font-semibold">{valorDe(r)}</span>
                <button aria-label={r.ativo ? "Pausar" : "Retomar"} title={r.ativo ? "Pausar" : "Retomar"} onClick={() => setRecorrentes((s) => s.map((x) => (x.id === r.id ? { ...x, ativo: !x.ativo } : x)))} className="text-muted-foreground hover:text-foreground">{r.ativo ? <Pause size={14} /> : <Play size={14} />}</button>
                <button aria-label="Editar recorrente" onClick={() => setEditRec(r)} className="text-muted-foreground hover:text-foreground"><Pencil size={14} /></button>
                <button aria-label="Excluir recorrente" onClick={() => { if (confirm("Excluir esta recorrente? As contas já criadas continuam na lista.")) setRecorrentes((s) => s.filter((x) => x.id !== r.id)); }} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
        {!recorrentes.length && <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma conta recorrente.</p>}
      </Card>

      <Dialog open={!!pagando} onOpenChange={(o) => { if (!o) setPagando(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Registrar pagamento</DialogTitle></DialogHeader>
          {pagando && <FormPagamento key={pagando.id} c={pagando} hoje={hoje} formaPadrao={pagando.forma ?? formas[0]} cotacao={cotacao}
            onConfirmar={(data, conta, forma, ajuste) => { onPagar(pagando, data, conta, forma, ajuste); setPagando(null); }} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editando} onOpenChange={(o) => { if (!o) setEditando(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Editar conta a pagar</DialogTitle></DialogHeader>
          {editando && <form key={editando.id} onSubmit={salvarEdicao} className="grid gap-3 sm:grid-cols-2">
            {camposComuns(editando)}
            <label className="text-sm">Vencimento<input name="vencimento" type="date" required defaultValue={editando.vencimento} className={inp2} /></label>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground sm:col-span-2">Salvar alterações</button>
          </form>}
        </DialogContent>
      </Dialog>

      <Dialog open={novaRec || !!editRec} onOpenChange={(o) => { if (!o) { setNovaRec(false); setEditRec(null); } }}>
        <DialogContent><DialogHeader><DialogTitle>{editRec ? "Editar recorrente" : "Nova conta recorrente"}</DialogTitle></DialogHeader>
          <form key={editRec?.id ?? "nova"} onSubmit={(e) => salvarRec(e, editRec)} className="grid gap-3 sm:grid-cols-2">
            {camposComuns(editRec ?? undefined)}
            <label className="text-sm">Vence todo dia<input name="dia" type="number" min="1" max="31" required defaultValue={editRec?.dia ?? Number(hoje.slice(8, 10))} className={inp2} /></label>
            <label className="text-sm">A partir de<input name="inicio" type="month" required defaultValue={editRec?.inicio ?? hoje.slice(0, 7)} className={inp2} /></label>
            <label className="text-sm">Até (opcional)<input name="fim" type="month" defaultValue={editRec?.fim} className={inp2} /></label>
            <p className="text-xs text-muted-foreground sm:col-span-2">{editRec ? "Alterações valem para os próximos meses; contas já criadas não mudam." : "Se o início for num mês passado, as contas desses meses também são criadas."}</p>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground sm:col-span-2">Salvar</button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Currency + amount; in another currency it shows the estimate in reais at today's rate. */
function CampoValorMoeda({ c, cotacao }: { c?: Partial<ContaPagar> | undefined; cotacao: (m: Moeda) => number | undefined }) {
  const [moeda, setMoeda] = useState<Moeda>(c?.moeda ?? "BRL");
  const [valor, setValor] = useState(String((c?.moeda && c.moeda !== "BRL" ? c.valorMoeda : c?.valor) ?? ""));
  const cot = moeda === "BRL" ? 1 : cotacao(moeda);
  return <>
    <label className="text-sm">Moeda<select name="moeda" value={moeda} onChange={(e) => setMoeda(e.target.value as Moeda)} className={inp2}>{MOEDAS.map((m) => <option key={m.id} value={m.id}>{m.nome} ({m.simbolo})</option>)}</select></label>
    <label className="text-sm">Valor ({simboloDe(moeda)})<input name="valor" type="number" min="0.01" step="0.01" required value={valor} onChange={(e) => setValor(e.target.value)} className={inp2} />
      {moeda !== "BRL" && <span className="mt-1 block text-xs text-muted-foreground">{cot ? `≈ ${brl((Number(valor) || 0) * cot)} hoje (R$ ${cotacaoFmt(cot)})` : "Sem cotação para essa moeda ainda."}</span>}
    </label>
  </>;
}

/** Paying: a bill in another currency leaves a same-currency account as is; from an account in reais, the amount charged is asked. */
function FormPagamento({ c, hoje, formaPadrao, cotacao, onConfirmar }: { c: ContaPagar; hoje: string; formaPadrao?: string | undefined; cotacao: (m: Moeda) => number | undefined; onConfirmar: (data: string, conta: string, forma: string, ajuste?: AjustePagamento) => void }) {
  const contas = useContext(ContasCtx);
  const [conta, setConta] = useState(c.conta && contas.some((x) => x.id === c.conta) ? c.conta : (contas[0]?.id ?? ""));
  const pagadora = contas.find((x) => x.id === conta);
  const emMoeda = ehEmMoeda(c);
  const mesmaMoeda = emMoeda && moedaDe(pagadora) === c.moeda;
  const estimado = emMoeda ? r2(c.valorMoeda * (cotacao(c.moeda) ?? c.valor / c.valorMoeda)) : c.valor;
  // Amount typed in the paying account's currency (reais, or a third currency converted by its rate).
  const [cobrado, setCobrado] = useState<string | null>(null);
  const cobradoTxt = cobrado ?? String(r2(estimado / cotacaoOuUm(pagadora)));
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget);
      const n = Number(cobradoTxt) || 0;
      const ajuste: AjustePagamento | undefined = !emMoeda ? undefined
        : mesmaMoeda ? { valor: r2(c.valorMoeda * cotacaoOuUm(pagadora)), valorMoeda: c.valorMoeda }
        : moedaDe(pagadora) === "BRL" ? { valor: n || estimado }
        : { valor: r2(n * cotacaoOuUm(pagadora)), valorMoeda: n };
      onConfirmar(String(f.get("data")), conta, String(f.get("forma")), ajuste);
    }}>
      <p className="text-sm">{c.descricao} · <b>{emMoeda ? dinheiro(c.valorMoeda, c.moeda) : brl(c.valor)}</b> · vence {dataBR(c.vencimento)}</p>
      <label className="text-sm">Data do pagamento<input name="data" type="date" required defaultValue={hoje} className={inp2} /></label>
      <label className="text-sm">Saiu da conta<ContaSelect value={conta} onChange={(v) => { setConta(v); setCobrado(null); }} /></label>
      {emMoeda && (mesmaMoeda
        ? <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Saem {dinheiro(c.valorMoeda, c.moeda)} de {pagadora?.nome} e entram no resultado como <b className="text-foreground">{brl(c.valorMoeda * cotacaoOuUm(pagadora))}</b>.</p>
        : <label className="text-sm">Valor cobrado em {pagadora?.nome} ({simboloDe(moedaDe(pagadora))})<input type="number" min="0.01" step="0.01" required value={cobradoTxt} onChange={(e) => setCobrado(e.target.value)} className={inp2} />
          <span className="mt-1 block text-xs text-muted-foreground">Confira na fatura: no cartão em reais entram IOF e a cotação do banco.</span></label>)}
      <label className="text-sm">Forma de pagamento<FormaSelect name="forma" defaultValue={formaPadrao} /></label>
      <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Confirmar pagamento</button>
    </form>
  );
}

function proxima(r: Recorrente, hoje: string) {
  if (!r.ativo) return "—";
  let m = hoje.slice(0, 7);
  for (let i = 0; i < 24; i++) {
    const v = vencimentoNoMes(m, r.dia);
    if (m >= r.inicio && (!r.fim || m <= r.fim) && !r.gerados.includes(m) && v >= hoje) return dataBR(v);
    if (r.fim && m > r.fim) return "—";
    m = somarMeses(m, 1);
  }
  return "—";
}
