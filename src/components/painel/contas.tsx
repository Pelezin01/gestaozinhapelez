import { useState } from "react";
import { Trash2, TrendingDown, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { criarRetirada, ehRetirada, socioDe, tipoDaRetirada, trocarTipoRetirada, type Despesa, type TipoRetirada } from "@/lib/partner-withdrawals";
import { contaDaLista, saldoTotal, type ResumoConta } from "@/lib/account-balances";
import { BotoesRelatoriosContas } from "@/components/contas-relatorios";
import { BotaoOcultar, useOculto } from "@/lib/hide-values";
import { brl, hojeLocal, uid } from "@/lib/formatar";
import { ContaSelect } from "@/components/painel/contexto";
import { Card } from "@/components/painel/ui";
import { inp2, TIPOS_CONTA, type Conta, type Transf } from "@/components/painel/tipos";

export function ContasTab({ contas, setContas, transf, setTransf, despesas, resumo, onRetirada, onExcluirRetirada, onEditarRetirada }: { contas: Conta[]; setContas: React.Dispatch<React.SetStateAction<Conta[]>>; transf: Transf[]; setTransf: React.Dispatch<React.SetStateAction<Transf[]>>; despesas: Despesa[]; resumo: ResumoConta[]; onRetirada: (d: Despesa) => void; onExcluirRetirada: (id: string) => void; onEditarRetirada: (d: Despesa) => void }) {
  const hoje = hojeLocal();
  const [aberta, setAberta] = useState<string | null>(null);
  const [erroRetirada, setErroRetirada] = useState("");
  const retiradas = despesas.filter(ehRetirada).sort((a, b) => b.data.localeCompare(a.data));
  const total = (t: TipoRetirada) => retiradas.filter((d) => tipoDaRetirada(d) === t).reduce((s, d) => s + d.valor, 0);
  const de = (c?: string) => contaDaLista(contas, c); // untagged/old entries fall into the first account
  function addConta(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setContas((s) => [...s, { id: uid(), nome: String(f.get("nome")), tipo: String(f.get("tipo")), inicial: Number(f.get("inicial") || 0) }]); e.currentTarget.reset();
  }
  function transferir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const t = { id: uid(), data: String(f.get("data")), de: String(f.get("de")), para: String(f.get("para")), valor: Number(f.get("valor")) };
    if (t.de === t.para || !(t.valor > 0)) return alert("Escolha contas diferentes e um valor maior que zero.");
    setTransf((s) => [...s, t]); (e.currentTarget.elements.namedItem("valor") as HTMLInputElement).value = "";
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
      <BotoesRelatoriosContas resumo={resumo} hoje={hoje} />
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {resumo.map(({ conta: c, movimentos: m, entrou, saiu, saldo, pendente: pend, nPendentes: nPend }) => (
          <div key={c.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Wallet size={18} /></span><div><p className="font-semibold">{c.nome}</p><p className="text-xs text-muted-foreground">{c.tipo}</p></div></div>
              <button aria-label="Remover conta" onClick={() => remover(c)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
            </div>
            <SaldoConta id={c.id} nome={c.nome} saldo={saldo} entrou={entrou} saiu={saiu} inicial={c.inicial} />
            {pend > 0 && <div className="mt-3 flex justify-between rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-xs text-accent"><span>PENDENTE ({nPend})</span><span className="font-semibold">+{brl(pend)}</span></div>}
            <button onClick={() => setAberta(aberta === c.id ? null : c.id)} className="mt-3 text-xs font-semibold text-primary underline">{aberta === c.id ? "Ocultar extrato" : `Ver extrato (${m.length})`}</button>
            {aberta === c.id && <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-sm">
              {m.map((x) => <li key={x.id} className="flex justify-between gap-2 rounded px-1 py-0.5 hover:bg-muted"><span className="truncate">{x.data.split("-").reverse().join("/")} · {x.nome}</span><span className={x.valor >= 0 ? "text-primary" : "text-destructive"}>{brl(x.valor)}</span></li>)}
              {!m.length && <li className="text-muted-foreground">Sem movimentações.</li>}
            </ul>}
          </div>
        ))}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Nova conta">
          <form onSubmit={addConta} className="grid gap-2 md:grid-cols-3 md:items-end">
            <label className="text-sm">Nome<input name="nome" required placeholder="Ex.: Nubank" className={inp2} /></label>
            <label className="text-sm">Tipo<select name="tipo" className={inp2}>{TIPOS_CONTA.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="text-sm">Saldo inicial (R$)<input name="inicial" type="number" step="any" defaultValue={0} className={inp2} /></label>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground md:col-span-3">Adicionar conta</button>
          </form>
        </Card>
        <Card title="Transferir entre contas">
          <form onSubmit={transferir} className="grid gap-2 md:grid-cols-2 md:items-end">
            <label className="text-sm">De<ContaSelect name="de" /></label>
            <label className="text-sm">Para<ContaSelect name="para" defaultValue={contas[1]?.id} /></label>
            <label className="text-sm">Valor (R$)<input name="valor" type="number" min="0" step="any" required className={inp2} /></label>
            <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
            <button className="rounded-lg bg-secondary py-2 font-semibold hover:bg-muted md:col-span-2">Transferir</button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Transferências mudam só o saldo das contas — não contam como receita nem despesa.</p>
        </Card>
      </div>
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

function SaldoConta({ id, nome, saldo, entrou, saiu, inicial }: { id: string; nome: string; saldo: number; entrou: number; saiu: number; inicial: number }) {
  const [oculto, alternar] = useOculto("conta:" + id);
  return (<>
    <div className="mt-4 flex items-center gap-2">
      <p className={`font-display text-3xl font-bold ${saldo >= 0 ? "text-primary" : "text-destructive"}`}>{oculto ? "••••••" : brl(saldo)}</p>
      <BotaoOcultar oculto={oculto} onClick={alternar} nome={`saldo de ${nome}`} />
    </div>
    <p className="mt-1 text-xs text-muted-foreground">{oculto ? "Valores ocultos" : <><span className="text-primary">Entrou {brl(entrou)}</span> · <span className="text-destructive">Saiu {brl(Math.abs(saiu))}</span>{inicial ? ` · Inicial ${brl(inicial)}` : ""}</>}</p>
  </>);
}
