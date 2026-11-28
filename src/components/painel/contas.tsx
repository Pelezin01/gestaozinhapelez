import { useContext, useState } from "react";
import { Pencil, Trash2, TrendingDown, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { criarRetirada, ehRetirada, socioDe, tipoDaRetirada, trocarTipoRetirada, type Despesa, type TipoRetirada } from "@/lib/partner-withdrawals";
import { contaDaLista, criarSaque, ehEstrangeira, ehPlataforma, MOEDAS, moedaDe, saldoPorDisponibilidade, saldoTotal, simboloDe, type Moeda, type ResumoConta } from "@/lib/account-balances";
import { BotoesRelatoriosContas } from "@/components/contas-relatorios";
import { BotaoOcultar, useOculto } from "@/lib/hide-values";
import { brl, cotacaoFmt, dinheiro, hojeLocal, uid } from "@/lib/formatar";
import { ContaSelect } from "@/components/painel/contexto";
import { MercadoCtx } from "@/components/painel/contextos";
import type { Mercado } from "@/lib/cotacoes";
import { Card } from "@/components/painel/ui";
import { CamposTransferencia, lerTransferencia } from "@/components/painel/transferencia";
import { inp2, TIPOS_CONTA, type Conta, type Transf } from "@/components/painel/tipos";
import { AportesSecao } from "@/components/painel/aportes";
import type { Aporte } from "@/lib/aportes";
import type { LinhaExtrato } from "@/lib/conciliacao";
import { ExtratoBanco } from "@/components/painel/extrato";

export function ContasTab({ contas, setContas, transf, setTransf, despesas, resumo, onRetirada, onExcluirRetirada, onEditarRetirada, aportes, setAportes, onLancarExtrato }: { contas: Conta[]; setContas: React.Dispatch<React.SetStateAction<Conta[]>>; transf: Transf[]; setTransf: React.Dispatch<React.SetStateAction<Transf[]>>; despesas: Despesa[]; resumo: ResumoConta[]; onRetirada: (d: Despesa) => void; onExcluirRetirada: (id: string) => void; onEditarRetirada: (d: Despesa) => void; aportes: Aporte[]; setAportes: React.Dispatch<React.SetStateAction<Aporte[]>>; onLancarExtrato: (l: LinhaExtrato, conta: string, categoria: string) => string }) {
  const hoje = hojeLocal();
  const mercado = useContext(MercadoCtx);
  const [aberta, setAberta] = useState<string | null>(null);
  const [erroRetirada, setErroRetirada] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [novaMoeda, setNovaMoeda] = useState<Moeda>("BRL");
  const [chaveTransf, setChaveTransf] = useState(0);
  const [erroTransf, setErroTransf] = useState("");
  const retiradas = despesas.filter(ehRetirada).sort((a, b) => b.data.localeCompare(a.data));
  const total = (t: TipoRetirada) => retiradas.filter((d) => tipoDaRetirada(d) === t).reduce((s, d) => s + d.valor, 0);
  const de = (c?: string) => contaDaLista(contas, c); // untagged/old entries fall into the first account
  function addConta(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const moeda = novaMoeda;
    const inicial = Number(f.get("inicial") || 0);
    // A typed opening balance is today's balance: statement lines before today are already in it.
    setContas((s) => [...s, { id: uid(), nome: String(f.get("nome")), tipo: String(f.get("tipo")), inicial, ...(moeda !== "BRL" ? { moeda, cotacao: Number(f.get("cotacao")) } : {}), ...(inicial ? { inicioEm: hoje } : {}) }]);
    e.currentTarget.reset(); setNovaMoeda("BRL");
  }
  function salvarConta(e: React.FormEvent<HTMLFormElement>, c: Conta) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const moeda = String(f.get("moeda")) as Moeda;
    const inicioEm = String(f.get("inicioEm") ?? "");
    const editada: Conta = { id: c.id, nome: String(f.get("nome")), tipo: String(f.get("tipo")), inicial: Number(f.get("inicial") || 0), ...(moeda !== "BRL" ? { moeda, cotacao: Number(f.get("cotacao")) } : {}), ...(inicioEm ? { inicioEm } : {}) };
    setContas((s) => s.map((x) => (x.id === c.id ? editada : x))); setEditando(null);
  }
  function transferir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const t = lerTransferencia(f, resumo.map((r) => r.conta), String(f.get("data")));
    if (typeof t === "string") return setErroTransf(t);
    setTransf((s) => [...s, t]); setErroTransf(""); setChaveTransf((k) => k + 1);
  }
  function retirar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const conta = String(f.get("conta") ?? "");
    try {
      if (!contas.some((c) => c.id === conta)) throw new Error("Escolha uma conta válida.");
      onRetirada(criarRetirada({ id: uid(), data: String(f.get("data") ?? ""), socio: String(f.get("socio") ?? ""), valor: Number(f.get("valor")), conta, tipo: f.get("tipo") === "distribuicao" ? "distribuicao" : "prolabore" }));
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
      {resumo.some((r) => ehPlataforma(r.conta)) && <DisponivelVsPlataforma resumo={resumo} />}
      <CotacoesDoDia mercado={mercado} />
      <BotoesRelatoriosContas resumo={resumo} hoje={hoje} />
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {resumo.map(({ conta: c, movimentos: m, entrou, saiu, saldo, saldoBRL, pendente: pend, nPendentes: nPend }) => {
          const moeda = moedaDe(c);
          const original = contas.find((x) => x.id === c.id) ?? c;
          return (
          <div key={c.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Wallet size={18} /></span><div><p className="font-semibold">{c.nome}{ehEstrangeira(c) && <span className="ml-2 rounded-full bg-chart-3/15 px-2 py-0.5 text-xs font-medium text-chart-3">{moeda}</span>}</p><p className="text-xs text-muted-foreground">{c.tipo}</p></div></div>
              <div className="flex gap-2">
                <button aria-label={`Editar conta ${c.nome}`} onClick={() => setEditando(editando === c.id ? null : c.id)} className="text-muted-foreground hover:text-primary"><Pencil size={14} /></button>
                <button aria-label="Remover conta" onClick={() => remover(original)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
              </div>
            </div>
            {editando === c.id && <EditarConta conta={original} temMovimentos={m.length > 0} onSalvar={(e) => salvarConta(e, original)} onCancelar={() => setEditando(null)} />}
            <SaldoConta id={c.id} nome={c.nome} moeda={moeda} saldo={saldo} saldoBRL={saldoBRL} cotacao={c.cotacao} comercial={mercado?.moedas[moeda]?.valor} entrou={entrou} saiu={saiu} inicial={c.inicial} />
            {ehPlataforma(c) && <Saque plataforma={c} contas={contas} saldo={saldo} onSaque={(t, d) => { setTransf((s) => [...s, t]); if (d) onRetirada(d); }} />}
            {pend > 0 && <div className="mt-3 flex justify-between rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-xs text-accent"><span>PENDENTE ({nPend})</span><span className="font-semibold">+{brl(pend)}</span></div>}
            <button onClick={() => setAberta(aberta === c.id ? null : c.id)} className="mt-3 text-xs font-semibold text-primary underline">{aberta === c.id ? "Ocultar extrato" : `Ver extrato (${m.length})`}</button>
            {aberta === c.id && <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-sm">
              {m.map((x) => <li key={x.id} className="flex justify-between gap-2 rounded px-1 py-0.5 hover:bg-muted"><span className="truncate">{x.data.split("-").reverse().join("/")} · {x.nome}</span><span className={`whitespace-nowrap ${x.valor >= 0 ? "text-primary" : "text-destructive"}`}>{dinheiro(x.valor, moeda)}</span></li>)}
              {!m.length && <li className="text-muted-foreground">Sem movimentações.</li>}
            </ul>}
          </div>
          );
        })}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Nova conta">
          <form onSubmit={addConta} className="grid gap-2 md:grid-cols-2 md:items-end">
            <label className="text-sm">Nome<input name="nome" required placeholder="Ex.: Nubank" className={inp2} /></label>
            <label className="text-sm">Tipo<select name="tipo" className={inp2}>{TIPOS_CONTA.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="text-sm">Moeda<select name="moeda" value={novaMoeda} onChange={(e) => setNovaMoeda(e.target.value as Moeda)} className={inp2}>{MOEDAS.map((x) => <option key={x.id} value={x.id}>{x.nome} ({x.simbolo})</option>)}</select></label>
            <label className="text-sm">Saldo inicial ({simboloDe(novaMoeda)})<input name="inicial" type="number" step="any" defaultValue={0} className={inp2} /></label>
            {novaMoeda !== "BRL" && <label className="text-sm md:col-span-2">Cotação de hoje (R$ por {simboloDe(novaMoeda)} 1)<input key={novaMoeda} name="cotacao" type="number" min="0.0001" step="any" required placeholder="5,99" defaultValue={mercado?.moedas[novaMoeda]?.valor ? +mercado.moedas[novaMoeda]!.valor.toFixed(4) : undefined} className={inp2} /></label>}
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground md:col-span-2">Adicionar conta</button>
          </form>
          {novaMoeda !== "BRL" && <p className="mt-2 text-xs text-muted-foreground">O saldo fica em {simboloDe(novaMoeda)}. No saldo consolidado ele entra convertido pela cotação da última transferência com uma conta em reais (ou por esta, até a primeira transferência).</p>}
        </Card>
        <Card title="Transferir entre contas">
          <form onSubmit={transferir} className="space-y-3">
            <CamposTransferencia key={chaveTransf} inp={inp2} />
            <label className="block text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
            {erroTransf && <p role="alert" className="text-sm text-destructive">{erroTransf}</p>}
            <button className="w-full rounded-lg bg-secondary py-2 font-semibold hover:bg-muted">Transferir</button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Transferências mudam só o saldo das contas — não contam como receita nem despesa. Entre moedas diferentes, cada conta recebe o valor na sua moeda.</p>
        </Card>
      </div>
      <ExtratoBanco resumo={resumo} onLancar={onLancarExtrato} onTransferir={(t) => { const tid = uid(); setTransf((s) => [...s, { id: tid, ...t }]); return tid; }} onInicioEm={(cid, data) => setContas((s) => s.map((x) => (x.id === cid ? { ...x, inicioEm: data } : x)))} />
      <AportesSecao itens={aportes} setItens={setAportes} />
      <section aria-labelledby="retiradas-titulo" className="space-y-4 border-t border-border pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="retiradas-titulo" className="font-display text-xl font-bold">Retiradas de sócios</h2>
          <span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
            <span>Pró-labore: <span className="font-semibold text-destructive">{brl(total("prolabore"))}</span></span>
            <span>Lucros distribuídos: <span className="font-semibold text-chart-3">{brl(total("distribuicao"))}</span></span>
          </span>
        </div>
        <div className="grid gap-2 text-xs text-muted-foreground md:grid-cols-2">
          <p className="rounded-lg bg-muted/50 px-3 py-2"><b className="text-foreground">Pró-labore</b> é o salário do sócio pelo trabalho. Sai da conta e <b className="text-foreground">diminui o lucro</b>, como qualquer despesa.</p>
          <p className="rounded-lg bg-muted/50 px-3 py-2"><b className="text-foreground">Distribuição de lucros</b> é a parte do lucro que o sócio tira. Sai da conta, mas <b className="text-foreground">não diminui o lucro</b>: aparece como "distribuído" e o resto como lucro retido.</p>
        </div>
        <form onSubmit={retirar} className="grid gap-3 md:grid-cols-3 lg:grid-cols-6 lg:items-end">
          <label className="text-sm">Tipo<select name="tipo" defaultValue="prolabore" className={inp2}><option value="prolabore">Pró-labore</option><option value="distribuicao">Distribuição de lucros</option></select></label>
          <label className="text-sm">Sócio<input name="socio" required className={inp2} /></label>
          <label className="text-sm">Sai da conta<ContaSelect name="conta" /></label>
          <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
          <label className="text-sm">Valor (R$)<input name="valor" type="number" min="0.01" step="0.01" required className={inp2} /></label>
          <Button type="submit" disabled={!contas.length}><TrendingDown />Registrar retirada</Button>
        </form>
        {erroRetirada && <p role="alert" className="text-sm text-destructive">{erroRetirada}</p>}
        {retiradas.length ? <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>Sócio</th><th>Conta</th><th>Tipo</th><th className="text-right">Valor</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>{retiradas.map((d) => { const t = tipoDaRetirada(d); return <tr key={d.id} className="border-b border-border/50">
              <td className="whitespace-nowrap py-3">{d.data.split("-").reverse().join("/")}</td><td>{socioDe(d)}</td><td>{contas.find((c) => c.id === de(d.conta))?.nome}</td>
              <td><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${t === "prolabore" ? "bg-destructive/10 text-destructive" : "bg-chart-3/15 text-chart-3"}`}>{t === "prolabore" ? "Pró-labore" : "Distribuição de lucros"}</span></td>
              <td className="whitespace-nowrap text-right font-semibold">{brl(d.valor)}</td>
              <td className="whitespace-nowrap pl-3 text-right">
                <button type="button" onClick={() => onEditarRetirada(trocarTipoRetirada(d, t === "prolabore" ? "distribuicao" : "prolabore"))} className="mr-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted">{t === "prolabore" ? "Mudar para distribuição" : "Mudar para pró-labore"}</button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Excluir ${d.descricao}`} title="Excluir retirada" onClick={() => { if (confirm("Excluir esta retirada? O valor volta para o saldo da conta.")) onExcluirRetirada(d.id); }}><Trash2 /></Button>
              </td>
            </tr>; })}</tbody>
          </table>
        </div> : <p className="text-sm text-muted-foreground">Nenhuma retirada registrada.</p>}
      </section>
    </div>
  );
}

/** Money already in the bank versus money still held by the sales platforms (waiting for a withdrawal). */
function DisponivelVsPlataforma({ resumo }: { resumo: ResumoConta[] }) {
  const { disponivel, naPlataforma } = saldoPorDisponibilidade(resumo);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Disponível (bancos, caixa, carteiras)</p><p className={`font-display text-2xl font-bold ${disponivel >= 0 ? "text-primary" : "text-destructive"}`}>{brl(disponivel)}</p></div>
      <div className="rounded-xl border border-accent/50 bg-accent/5 p-4"><p className="text-xs text-muted-foreground">A liberar nas plataformas de vendas</p><p className="font-display text-2xl font-bold text-accent">{brl(naPlataforma)}</p><p className="text-xs text-muted-foreground">Vendas que ainda não foram sacadas. Ao sacar, o valor passa para o banco.</p></div>
    </div>
  );
}

/** Withdrawal from a sales platform to another account; the platform fee becomes a "Taxa de saque" expense. */
function Saque({ plataforma, contas, saldo, onSaque }: { plataforma: { id: string; nome: string }; contas: Conta[]; saldo: number; onSaque: (t: Transf, d?: Despesa) => void }) {
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState("");
  const destinos = contas.filter((c) => c.id !== plataforma.id && !ehPlataforma(c));
  if (!aberto) return <button type="button" onClick={() => setAberto(true)} disabled={!destinos.length} className="mt-3 w-full rounded-lg bg-accent/15 py-1.5 text-sm font-semibold text-accent hover:bg-accent/25 disabled:opacity-50">Registrar saque</button>;
  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try {
      const { transf, despesa } = criarSaque({ id: uid(), data: String(f.get("data")), de: plataforma.id, para: String(f.get("para")), valor: Number(f.get("valor")), taxa: Number(f.get("taxa") || 0), nomePlataforma: plataforma.nome });
      onSaque(transf, despesa as Despesa | undefined); setErro(""); setAberto(false);
    } catch (err) { setErro(err instanceof Error ? err.message : "Não foi possível registrar o saque."); }
  }
  return (
    <form onSubmit={enviar} aria-label={`Saque de ${plataforma.nome}`} className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3">
      <label className="col-span-2 text-xs">Vai para a conta<select name="para" className={inp2}>{destinos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
      <label className="text-xs">Valor sacado (R$)<input name="valor" type="number" min="0.01" step="0.01" required defaultValue={saldo > 0 ? +saldo.toFixed(2) : undefined} className={inp2} /></label>
      <label className="text-xs">Taxa de saque (R$)<input name="taxa" type="number" min="0" step="0.01" placeholder="0,00" className={inp2} /></label>
      <label className="col-span-2 text-xs">Data<input name="data" type="date" defaultValue={hojeLocal()} required className={inp2} /></label>
      <p className="col-span-2 text-xs text-muted-foreground">Chega no banco o valor menos a taxa. A taxa entra como despesa.</p>
      {erro && <p role="alert" className="col-span-2 text-xs text-destructive">{erro}</p>}
      <div className="col-span-2 flex gap-2"><Button type="submit" size="sm">Confirmar saque</Button><Button type="button" size="sm" variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button></div>
    </form>
  );
}

function EditarConta({ conta, temMovimentos, onSalvar, onCancelar }: { conta: Conta; temMovimentos: boolean; onSalvar: (e: React.FormEvent<HTMLFormElement>) => void; onCancelar: () => void }) {
  const [moeda, setMoeda] = useState<Moeda>(moedaDe(conta));
  const mudouMoeda = moeda !== moedaDe(conta);
  return (
    <form onSubmit={onSalvar} className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/30 p-3">
      <label className="col-span-2 text-xs">Nome<input name="nome" required defaultValue={conta.nome} className={inp2} /></label>
      <label className="text-xs">Tipo<select name="tipo" defaultValue={conta.tipo} className={inp2}>{[...new Set([...TIPOS_CONTA, conta.tipo])].map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="text-xs">Moeda<select name="moeda" value={moeda} onChange={(e) => setMoeda(e.target.value as Moeda)} className={inp2}>{MOEDAS.map((x) => <option key={x.id} value={x.id}>{x.nome} ({x.simbolo})</option>)}</select></label>
      <label className={`text-xs ${moeda === "BRL" ? "col-span-2" : ""}`}>Saldo inicial ({simboloDe(moeda)})<input key={moeda} name="inicial" type="number" step="any" defaultValue={mudouMoeda ? 0 : conta.inicial} className={inp2} /></label>
      <label className="col-span-2 text-xs">Saldo inicial é do dia<input name="inicioEm" type="date" defaultValue={conta.inicioEm} className={inp2} /></label>
      {moeda !== "BRL" && <label className="text-xs">Cotação (R$ por {simboloDe(moeda)} 1)<input name="cotacao" type="number" min="0.0001" step="any" required defaultValue={conta.cotacao} placeholder="5,99" className={inp2} /></label>}
      {mudouMoeda && temMovimentos && <p className="col-span-2 text-xs text-accent">Confira o saldo inicial na nova moeda. Transferências antigas desta conta continuam com o valor que foi digitado; vendas, despesas e marketing lançados em reais passam a ser convertidos pela cotação.</p>}
      {moeda !== "BRL" && <p className="col-span-2 text-xs text-muted-foreground">Depois da primeira transferência com uma conta em reais, vale a cotação da transferência mais recente.</p>}
      <div className="col-span-2 flex gap-2">
        <Button type="submit" size="sm">Salvar</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}

/** Today's commercial dollar and euro, for reference (balances keep the rate the money was bought at). */
function CotacoesDoDia({ mercado }: { mercado: Mercado | null }) {
  const itens = MOEDAS.filter((m) => m.id !== "BRL" && mercado?.moedas[m.id]);
  if (!mercado || !itens.length) return null;
  const quando = new Date(mercado.buscadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {itens.map((m) => <span key={m.id}>{m.nome} comercial: <b className="text-foreground">R$ {cotacaoFmt(mercado.moedas[m.id]!.valor)}</b></span>)}
      <span>atualizado às {quando}</span>
    </p>
  );
}

function SaldoConta({ id, nome, moeda, saldo, saldoBRL, cotacao, comercial, entrou, saiu, inicial }: { id: string; nome: string; moeda: Moeda; saldo: number; saldoBRL: number; cotacao?: number | undefined; comercial?: number | undefined; entrou: number; saiu: number; inicial: number }) {
  const [oculto, alternar] = useOculto("conta:" + id);
  const fmt = (n: number) => dinheiro(n, moeda);
  return (<>
    <div className="mt-4 flex items-center gap-2">
      <p className={`font-display text-3xl font-bold ${saldo >= 0 ? "text-primary" : "text-destructive"}`}>{oculto ? "••••••" : fmt(saldo)}</p>
      <BotaoOcultar oculto={oculto} onClick={alternar} nome={`saldo de ${nome}`} />
    </div>
    {moeda !== "BRL" && !oculto && <p className="mt-1 text-xs text-muted-foreground">≈ {brl(saldoBRL)}{cotacao ? ` pela cotação de compra (R$ ${cotacaoFmt(cotacao)})` : ""}</p>}
    {moeda !== "BRL" && !oculto && comercial ? <p className="text-xs text-muted-foreground">No comercial de hoje (R$ {cotacaoFmt(comercial)}): ≈ {brl(saldo * comercial)} <span className={saldo * comercial - saldoBRL >= 0 ? "text-primary" : "text-destructive"}>({saldo * comercial - saldoBRL >= 0 ? "+" : "−"}{brl(Math.abs(saldo * comercial - saldoBRL))})</span></p> : null}
    <p className="mt-1 text-xs text-muted-foreground">{oculto ? "Valores ocultos" : <><span className="text-primary">Entrou {fmt(entrou)}</span> · <span className="text-destructive">Saiu {fmt(Math.abs(saiu))}</span>{inicial ? ` · Inicial ${fmt(inicial)}` : ""}</>}</p>
  </>);
}
