/**
 * Cash-flow forecast (fluxo de caixa previsto): today's real balance plus what is expected to come in
 * (receivables, loans given) and go out (bills, recurring bills not generated yet), day by day.
 * Anything already overdue is counted as today, flagged as late.
 */
import { ocorrenciasFuturas, type ContaPagar, type Recorrente } from "@/lib/contas-pagar";
import { somarDias } from "@/lib/formatar";

export type EventoFluxo = { data: string; descricao: string; valor: number; origem: "receber" | "pagar" | "recorrente" | "emprestimo"; atrasado: boolean };
export type PontoFluxo = { data: string; saldo: number; entradas: number; saidas: number };

export function projetarFluxo(e: {
  saldoAtual: number; hoje: string; dias: number;
  receber: { cliente: string; descricao: string; vencimento: string; resta: number }[];
  pagar: ContaPagar[]; recorrentes: Recorrente[];
  emprestimos: { pessoa: string; vencimento: string; resta: number }[];
}) {
  const ate = somarDias(e.hoje, e.dias);
  const quando = (d: string) => (d < e.hoje ? e.hoje : d);
  const eventos: EventoFluxo[] = [
    ...e.receber.filter((r) => r.resta > 0 && r.vencimento <= ate).map((r): EventoFluxo => ({ data: quando(r.vencimento), descricao: `${r.cliente} · ${r.descricao}`, valor: r.resta, origem: "receber", atrasado: r.vencimento < e.hoje })),
    ...e.emprestimos.filter((x) => x.resta > 0 && x.vencimento <= ate).map((x): EventoFluxo => ({ data: quando(x.vencimento), descricao: `Empréstimo · ${x.pessoa}`, valor: x.resta, origem: "emprestimo", atrasado: x.vencimento < e.hoje })),
    ...e.pagar.filter((c) => !c.pagoEm && c.vencimento <= ate).map((c): EventoFluxo => ({ data: quando(c.vencimento), descricao: c.fornecedor ? `${c.descricao} · ${c.fornecedor}` : c.descricao, valor: -c.valor, origem: "pagar", atrasado: c.vencimento < e.hoje })),
    ...ocorrenciasFuturas(e.recorrentes, e.hoje, ate).map((o): EventoFluxo => ({ data: o.vencimento, descricao: `${o.recorrente.descricao} (recorrente)`, valor: -o.recorrente.valor, origem: "recorrente", atrasado: false })),
  ].sort((a, b) => a.data.localeCompare(b.data) || b.valor - a.valor);

  const serie: PontoFluxo[] = [];
  let saldo = e.saldoAtual, i = 0;
  for (let d = 0; d <= e.dias; d++) {
    const dia = somarDias(e.hoje, d);
    let entradas = 0, saidas = 0;
    while (i < eventos.length && eventos[i]!.data === dia) {
      const v = eventos[i]!.valor;
      if (v >= 0) entradas += v; else saidas -= v;
      i++;
    }
    saldo += entradas - saidas;
    serie.push({ data: dia, saldo, entradas, saidas });
  }
  const saldoEm = (dias: number) => serie[Math.min(dias, serie.length - 1)]?.saldo ?? e.saldoAtual;
  const menor = serie.reduce((m, p) => (p.saldo < m.saldo ? p : m), serie[0] ?? { data: e.hoje, saldo: e.saldoAtual, entradas: 0, saidas: 0 });
  const primeiroNegativo = serie.find((p) => p.saldo < 0) ?? null;
  return { eventos, serie, saldoEm, menor, primeiroNegativo };
}
