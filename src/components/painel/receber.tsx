import { useContext, useState } from "react";
import { Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { brl, hojeLocal, uid } from "@/lib/formatar";
import { ContasCtx, FormasCtx } from "@/components/painel/contextos";
import { ContaSelect, FormaSelect } from "@/components/painel/contexto";
import { Card, Kpi } from "@/components/painel/ui";
import { inp2, pagoDe, restaDe, type Receber } from "@/components/painel/tipos";

export function ReceberTab({ itens, setItens, onExcluir }: { itens: Receber[]; setItens: React.Dispatch<React.SetStateAction<Receber[]>>; onExcluir?: (r: Receber) => void }) {
  const hoje = hojeLocal();
  const abertos = itens.filter((i) => restaDe(i) > 0);
  const vencidos = abertos.filter((i) => i.vencimento < hoje);
  const [valores, setValores] = useState<Record<string, string>>({});
  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const valor = Number(f.get("valor")); const entrada = Math.min(valor, Number(f.get("entrada") || 0));
    setItens((s) => [...s, { id: uid(), cliente: String(f.get("cliente")), descricao: String(f.get("descricao")), valor, vencimento: String(f.get("vencimento")),
      conta: String(f.get("conta")), forma: String(f.get("forma")), pagamentos: entrada > 0 ? [{ id: uid(), data: hoje, valor: entrada, conta: String(f.get("conta")), forma: String(f.get("forma")) }] : [] }]);
    e.currentTarget.reset();
  }
  const contas = useContext(ContasCtx);
  const formas = useContext(FormasCtx);
  const [contaPg, setContaPg] = useState<Record<string, string>>({});
  const [formaPg, setFormaPg] = useState<Record<string, string>>({});
  const contaDe = (r: Receber) => contaPg[r.id] ?? r.conta ?? contas[0]?.id ?? "";
  const formaDe = (r: Receber) => formaPg[r.id] ?? r.forma ?? formas[0] ?? "";
  const pagar = (r: Receber, valor: number) => {
    const v = Math.min(valor, restaDe(r)); if (!(v > 0)) return;
    setItens((s) => s.map((x) => x.id === r.id ? { ...x, pagamentos: [...x.pagamentos, { id: uid(), data: hoje, valor: v, conta: contaDe(r), forma: formaDe(r) }] } : x));
    setValores((s) => ({ ...s, [r.id]: "" }));
  };
  const lista = [...itens].sort((a, b) => Number(restaDe(a) === 0) - Number(restaDe(b) === 0) || a.vencimento.localeCompare(b.vencimento));
  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Kpi label="Ainda a receber" value={brl(abertos.reduce((s, i) => s + restaDe(i), 0))} sub={`${abertos.length} conta(s) em aberto`} icon={<Wallet size={18} />} tone="text-accent" />
        <Kpi label="Vencido" value={brl(vencidos.reduce((s, i) => s + restaDe(i), 0))} sub={`${vencidos.length} conta(s)`} icon={<TrendingDown size={18} />} tone="text-destructive" />
        <Kpi label="Já recebido" value={brl(itens.reduce((s, i) => s + pagoDe(i), 0))} sub="Já entrou no painel" icon={<TrendingUp size={18} />} tone="text-primary" />
      </section>
      <Card title="Nova venda no fiado">
        <form onSubmit={add} className="grid gap-2 md:grid-cols-6 md:items-end">
          <label className="text-sm">Cliente<input name="cliente" required className={inp2} /></label>
          <label className="text-sm">O que comprou<input name="descricao" required className={inp2} /></label>
          <label className="text-sm">Valor total (R$)<input name="valor" type="number" min="0" step="any" required className={inp2} /></label>
          <label className="text-sm">Já pagou (R$)<input name="entrada" type="number" min="0" step="any" defaultValue={0} className={inp2} /></label>
          <label className="text-sm">Vencimento<input name="vencimento" type="date" required defaultValue={hoje} className={inp2} /></label>
          <label className="text-sm">Recebe na conta<ContaSelect name="conta" /></label>
          <label className="text-sm">Forma de pagamento<FormaSelect name="forma" /></label>
          <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground md:col-span-6">Adicionar</button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">Só o valor efetivamente pago entra no painel, na data em que foi recebido.</p>
      </Card>
      <Card title="Contas">
        <ul className="divide-y divide-border">
          {lista.map((i) => {
            const pago = pagoDe(i), resta = restaDe(i), quitada = resta === 0;
            const venc = !quitada && i.vencimento < hoje;
            return (
              <li key={i.id} className={`space-y-2 py-4 text-sm ${quitada ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="font-medium">{i.cliente}</p><p className="text-xs text-muted-foreground">{i.descricao} · vence {i.vencimento.split("-").reverse().join("/")}</p></div>
                  <div className="flex items-center gap-2">
                    {venc && <span className="rounded-full bg-destructive/20 px-2 py-0.5 text-xs text-destructive">Vencida</span>}
                    {quitada && <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs text-primary">Quitada</span>}
                    <button aria-label="Excluir" onClick={() => { if (!confirm(i.venda ? "Excluir esta conta e seus pagamentos? Os produtos voltam para o estoque." : "Excluir esta conta e seus pagamentos?")) return; if (onExcluir) onExcluir(i); else setItens((s) => s.filter((x) => x.id !== i.id)); }} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${i.valor ? (pago / i.valor) * 100 : 0}%` }} /></div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>Total {brl(i.valor)} · <span className="text-primary">Pago {brl(pago)}</span> · <span className="text-accent">Resta {brl(resta)}</span></span>
                  {!quitada && <div className="flex items-center gap-2">
                    <ContaSelect value={contaDe(i)} onChange={(v) => setContaPg((s) => ({ ...s, [i.id]: v }))} className="rounded-lg border border-input bg-background px-2 py-1" />
                    <FormaSelect value={formaDe(i)} onChange={(v) => setFormaPg((s) => ({ ...s, [i.id]: v }))} className="rounded-lg border border-input bg-background px-2 py-1" />
                    <input type="number" min="0" step="any" placeholder="Valor recebido" value={valores[i.id] ?? ""} onChange={(e) => setValores((s) => ({ ...s, [i.id]: e.target.value }))} className="w-32 rounded-lg border border-input bg-background px-2 py-1" />
                    <button onClick={() => pagar(i, Number(valores[i.id]))} className="rounded-lg bg-secondary px-3 py-1 font-semibold hover:bg-muted">Registrar pagamento</button>
                    <button onClick={() => pagar(i, resta)} className="rounded-lg bg-primary px-3 py-1 font-semibold text-primary-foreground">Quitar</button>
                  </div>}
                </div>
                {i.pagamentos.length > 0 && <p className="text-xs text-muted-foreground">Pagamentos: {i.pagamentos.map((p) => `${p.data.split("-").reverse().join("/")} ${brl(p.valor)}${p.forma ? ` (${p.forma})` : ""}`).join(" · ")}</p>}
              </li>
            );
          })}
        </ul>
        {!itens.length && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta a receber.</p>}
      </Card>
    </div>
  );
}
