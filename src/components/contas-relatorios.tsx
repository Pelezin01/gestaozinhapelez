import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarCheck, History, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cotacaoOuUm, moedaDe, type ResumoConta } from "@/lib/account-balances";
import { dinheiro } from "@/lib/formatar";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const sinal = (n: number, moeda = "BRL") => (n >= 0 ? "+" : "-") + dinheiro(Math.abs(n), moeda);
/** Money leaving an account: no minus sign when nothing left (0 shows as plain "R$ 0,00"). */
export const saidaBRL = (n: number, moeda = "BRL") => (Math.abs(n) < 0.005 ? dinheiro(0, moeda) : "-" + dinheiro(Math.abs(n), moeda));
const dataBR = (d: string) => d.split("-").reverse().join("/");

/** Day close per account: opening balance, ins, outs and closing balance for one local date. */
export function fechamentoDoDia(resumo: ResumoConta[], dia: string) {
  return resumo.map((r) => {
    const antes = r.movimentos.filter((m) => m.data < dia).reduce((s, m) => s + m.valor, 0);
    const doDia = r.movimentos.filter((m) => m.data === dia);
    const entradas = doDia.filter((m) => m.valor > 0).reduce((s, m) => s + m.valor, 0);
    const saidas = Math.abs(doDia.filter((m) => m.valor < 0).reduce((s, m) => s + m.valor, 0));
    const inicial = r.conta.inicial + antes;
    const final = inicial + entradas - saidas;
    return { conta: r.conta, moeda: moedaDe(r.conta), n: doDia.length, inicial, entradas, saidas, variacao: entradas - saidas, final, finalBRL: final * cotacaoOuUm(r.conta) };
  });
}

export function BotoesRelatoriosContas({ resumo, hoje }: { resumo: ResumoConta[]; hoje: string }) {
  const [abrir, setAbrir] = useState<"fech" | "hist" | null>(null);
  const [dia, setDia] = useState(hoje);
  const [tipo, setTipo] = useState<"all" | "in" | "out">("all");
  const [conta, setConta] = useState("all");
  const fech = fechamentoDoDia(resumo, dia);
  const hist = resumo
    .flatMap((r) => r.movimentos.map((m) => ({ ...m, nomeConta: r.conta.nome, moeda: moedaDe(r.conta) })))
    .filter((m) => (conta === "all" || m.conta === conta) && (tipo === "all" || (tipo === "in" ? m.valor > 0 : m.valor < 0)))
    .sort((a, b) => b.data.localeCompare(a.data));
  const sel = "rounded-md border border-input bg-background px-3 py-2 text-sm";
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setAbrir("fech")} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-muted"><CalendarCheck size={16} /> Fechamento</button>
        <button onClick={() => setAbrir("hist")} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold hover:bg-muted"><History size={16} /> Histórico</button>
      </div>

      <Dialog open={abrir === "fech"} onOpenChange={(o) => !o && setAbrir(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Fechamento do dia</DialogTitle></DialogHeader>
          <label className="flex items-center gap-2 text-sm font-semibold">Data: <input type="date" value={dia} onChange={(e) => setDia(e.target.value || hoje)} className={sel} /></label>
          <div className="space-y-3">
            {fech.map((f) => (
              <div key={f.conta.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><Wallet size={16} /></span><div><p className="font-semibold">{f.conta.nome}</p><p className="text-xs text-muted-foreground">{f.conta.tipo} • {f.n} movimento(s) no dia</p></div></div>
                  <div className="text-right"><p className="text-xs text-muted-foreground">Saldo final do dia</p><p className={`text-xl font-bold ${f.final >= 0 ? "text-primary" : "text-destructive"}`}>{dinheiro(f.final, f.moeda)}</p></div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                  <div className="rounded-lg bg-muted p-2"><p className="text-[10px] uppercase text-muted-foreground">Saldo inicial</p><p className="text-sm font-semibold">{dinheiro(f.inicial, f.moeda)}</p></div>
                  <div className="rounded-lg bg-primary/10 p-2"><p className="text-[10px] uppercase text-muted-foreground">Entradas</p><p className="text-sm font-semibold text-primary">+{dinheiro(f.entradas, f.moeda)}</p></div>
                  <div className="rounded-lg bg-destructive/10 p-2"><p className="text-[10px] uppercase text-muted-foreground">Saídas</p><p className={`text-sm font-semibold ${Math.abs(f.saidas) < 0.005 ? "text-muted-foreground" : "text-destructive"}`}>{saidaBRL(f.saidas, f.moeda)}</p></div>
                  <div className="rounded-lg bg-muted p-2"><p className="text-[10px] uppercase text-muted-foreground">Variação</p><p className="text-sm font-semibold">{sinal(f.variacao, f.moeda)}</p></div>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
              <p className="font-semibold">Saldo consolidado no fim do dia</p>
              <p className="text-xl font-bold text-primary">{brl(fech.reduce((s, f) => s + f.finalBRL, 0))}</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={abrir === "hist"} onOpenChange={(o) => !o && setAbrir(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Histórico de movimentações</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-2">
            <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={sel}><option value="all">Todos os tipos</option><option value="in">Entradas</option><option value="out">Saídas</option></select>
            <select value={conta} onChange={(e) => setConta(e.target.value)} className={sel}><option value="all">Todas as contas</option>{resumo.map((r) => <option key={r.conta.id} value={r.conta.id}>{r.conta.nome}</option>)}</select>
          </div>
          <div className="space-y-2">
            {hist.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma movimentação.</p>}
            {hist.map((m) => (
              <div key={m.id + m.conta} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`rounded-full p-2 ${m.valor >= 0 ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{m.valor >= 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}</span>
                  <div className="min-w-0"><p className="text-sm font-semibold">{m.valor >= 0 ? "Entrada" : "Saída"} <span className="font-normal text-muted-foreground">• {m.nomeConta}</span></p><p className="truncate text-xs text-muted-foreground">{m.nome}</p></div>
                </div>
                <div className="text-right"><p className={`text-sm font-bold ${m.valor >= 0 ? "text-primary" : "text-destructive"}`}>{sinal(m.valor, m.moeda)}</p><p className="text-xs text-muted-foreground">{dataBR(m.data)}</p></div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
