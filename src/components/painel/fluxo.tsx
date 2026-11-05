import { useMemo, useState } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brl, dataBR, hojeLocal } from "@/lib/formatar";
import { projetarFluxo } from "@/lib/fluxo-caixa";
import type { ContaPagar, Recorrente } from "@/lib/contas-pagar";
import { Card, Kpi } from "@/components/painel/ui";
import { tip } from "@/components/painel/graficos";

const ORIGEM = { receber: "A receber", emprestimo: "Empréstimo", pagar: "Conta a pagar", recorrente: "Recorrente" } as const;

export function FluxoTab({ saldoAtual, receber, pagar, recorrentes, emprestimos }: {
  saldoAtual: number;
  receber: { cliente: string; descricao: string; vencimento: string; resta: number }[];
  pagar: ContaPagar[]; recorrentes: Recorrente[];
  emprestimos: { pessoa: string; vencimento: string; resta: number }[];
}) {
  const hoje = hojeLocal();
  const [dias, setDias] = useState(90);
  const f = useMemo(() => projetarFluxo({ saldoAtual, hoje, dias, receber, pagar, recorrentes, emprestimos }), [saldoAtual, hoje, dias, receber, pagar, recorrentes, emprestimos]);
  const entra = f.eventos.filter((e) => e.valor > 0).reduce((s, e) => s + e.valor, 0);
  const sai = -f.eventos.filter((e) => e.valor < 0).reduce((s, e) => s + e.valor, 0);
  const dados = f.serie.map((p) => ({ dia: p.data.slice(8, 10) + "/" + p.data.slice(5, 7), Saldo: Math.round(p.saldo * 100) / 100 }));
  const marcos = [30, 60, 90].filter((d) => d <= dias);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Projetar os próximos</span>
        {[30, 60, 90].map((d) => <button key={d} onClick={() => setDias(d)} aria-pressed={dias === d} className={`rounded-full border px-3 py-1.5 ${dias === d ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>{d} dias</button>)}
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Saldo hoje" value={brl(saldoAtual)} sub="Soma de todas as contas" icon={<Wallet size={18} />} tone={saldoAtual >= 0 ? "text-primary" : "text-destructive"} />
        <Kpi label="Previsto entrar" value={brl(entra)} sub="Contas a receber e empréstimos" icon={<ArrowUpRight size={18} />} tone="text-primary" />
        <Kpi label="Previsto sair" value={brl(sai)} sub="Contas a pagar e recorrentes" icon={<ArrowDownRight size={18} />} tone="text-destructive" />
        <Kpi label={`Saldo em ${dias} dias`} value={brl(f.saldoEm(dias))} sub={`Menor saldo: ${brl(f.menor.saldo)} em ${dataBR(f.menor.data)}`} icon={<Wallet size={18} />} tone={f.saldoEm(dias) >= 0 ? "text-primary" : "text-destructive"} />
      </section>

      {f.primeiroNegativo && <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4">
        <AlertTriangle size={20} className="mt-0.5 shrink-0 text-destructive" />
        <div><p className="text-sm font-semibold">O caixa fica negativo em {dataBR(f.primeiroNegativo.data)}</p>
          <p className="text-xs text-muted-foreground">Previsão de {brl(f.primeiroNegativo.saldo)} nesse dia. Antecipe recebimentos, renegocie vencimentos ou reserve dinheiro antes.</p></div>
      </div>}

      <Card title="Saldo previsto dia a dia">
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={dados}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="dia" stroke="var(--muted-foreground)" fontSize={11} interval="preserveStartEnd" minTickGap={24} />
            <YAxis stroke="var(--muted-foreground)" fontSize={11} width={72} tickFormatter={(v: number) => v.toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 })} />
            <Tooltip {...tip} />
            <ReferenceLine y={0} stroke="var(--destructive)" strokeDasharray="4 4" />
            <Area type="stepAfter" dataKey="Saldo" stroke="var(--chart-3)" fill="var(--chart-3)" fillOpacity={0.12} />
          </AreaChart>
        </ResponsiveContainer>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          {marcos.map((d) => <div key={d} className="rounded-lg bg-muted/60 p-2"><p className="text-xs text-muted-foreground">Em {d} dias</p><p className={`font-semibold ${f.saldoEm(d) >= 0 ? "" : "text-destructive"}`}>{brl(f.saldoEm(d))}</p></div>)}
        </div>
      </Card>

      <Card title={`O que está previsto (${f.eventos.length})`}>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>Descrição</th><th>Origem</th><th className="text-right">Valor</th></tr></thead>
          <tbody>{f.eventos.map((e, i) => (
            <tr key={i} className="border-b border-border/50">
              <td className="whitespace-nowrap py-2">{dataBR(e.data)}{e.atrasado && <span className="ml-2 rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">atrasado</span>}</td>
              <td>{e.descricao}</td><td className="text-muted-foreground">{ORIGEM[e.origem]}</td>
              <td className={`whitespace-nowrap text-right font-semibold ${e.valor >= 0 ? "text-primary" : "text-destructive"}`}>{e.valor >= 0 ? "+" : "−"}{brl(Math.abs(e.valor))}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {!f.eventos.length && <p className="py-6 text-center text-sm text-muted-foreground">Nada previsto nesse período. Cadastre contas a pagar e a receber para ver a projeção.</p>}
        <p className="mt-3 text-xs text-muted-foreground">Vendas futuras não entram na previsão, só o que já está combinado. Atrasados contam como hoje.</p>
      </Card>
    </div>
  );
}
