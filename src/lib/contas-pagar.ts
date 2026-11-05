/**
 * Bills to pay (contas a pagar) and recurring bills (recorrentes).
 * Paying a bill creates a normal expense (despesa) linked by id, so balances, the Painel and the
 * reports all see it once. Recurring bills generate one bill per month; months already generated
 * are remembered, so deleting a generated bill never brings it back.
 */
import type { Despesa } from "@/lib/partner-withdrawals";
import { diasEntreDatas, somarMeses, ultimoDiaDoMes } from "@/lib/formatar";

export const PAGAR_KEY = "painel-contas-pagar-v1";
export const RECORRENTES_KEY = "painel-recorrentes-v1";

export type ContaPagar = {
  id: string; descricao: string; fornecedor?: string | undefined; valor: number; vencimento: string; tipo: string;
  conta?: string | undefined; forma?: string | undefined; pagoEm?: string | undefined; despesaId?: string | undefined;
  recorrenteId?: string | undefined; mes?: string | undefined;
  /** Expense that paid this bill and was deleted; restoring it marks the bill paid again. */
  despesaExcluida?: string | undefined;
};
export type Recorrente = {
  id: string; descricao: string; fornecedor?: string | undefined; valor: number; dia: number; tipo: string;
  conta?: string | undefined; forma?: string | undefined; inicio: string; fim?: string | undefined; ativo: boolean; gerados: string[];
};
export type StatusPagar = "paga" | "vencida" | "vence-hoje" | "a-vencer";

/** Due date for a recurring bill in a given month; day 31 becomes the month's last day. */
export const vencimentoNoMes = (ym: string, dia: number) => `${ym}-${String(Math.min(Math.max(1, Math.round(dia)), ultimoDiaDoMes(ym))).padStart(2, "0")}`;

export function statusPagar(c: ContaPagar, hoje: string): StatusPagar {
  if (c.pagoEm) return "paga";
  if (c.vencimento < hoje) return "vencida";
  return c.vencimento === hoje ? "vence-hoje" : "a-vencer";
}

/** Bills due within `dias` days (overdue ones included). */
export function vencendo(contas: ContaPagar[], hoje: string, dias = 7) {
  return contas.filter((c) => !c.pagoEm && diasEntreDatas(hoje, c.vencimento) <= dias).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

/** Months (YYYY-MM) a recurrence should have a bill for, up to and including `ate`. */
export function mesesDevidos(r: Recorrente, ate: string): string[] {
  if (!r.ativo || !/^\d{4}-\d{2}$/.test(r.inicio)) return [];
  const fim = r.fim && r.fim < ate ? r.fim : ate;
  const out: string[] = [];
  for (let m = r.inicio; m <= fim && out.length < 240; m = somarMeses(m, 1)) out.push(m);
  return out;
}

/** Creates the bills recurrences owe up to `mesAtual`. Returns null when nothing changed. */
export function gerarRecorrentes(recs: Recorrente[], pagar: ContaPagar[], mesAtual: string, id: () => string) {
  const novas: ContaPagar[] = [];
  const recs2 = recs.map((r) => {
    const faltam = mesesDevidos(r, mesAtual).filter((m) => !r.gerados.includes(m));
    if (!faltam.length) return r;
    for (const mes of faltam) {
      novas.push({ id: id(), descricao: r.descricao, fornecedor: r.fornecedor, valor: r.valor, vencimento: vencimentoNoMes(mes, r.dia), tipo: r.tipo, conta: r.conta, forma: r.forma, recorrenteId: r.id, mes });
    }
    return { ...r, gerados: [...r.gerados, ...faltam] };
  });
  return novas.length ? { pagar: [...pagar, ...novas], recs: recs2 } : null;
}

/** Recurring bills not generated yet that fall between two dates (for the cash-flow forecast). */
export function ocorrenciasFuturas(recs: Recorrente[], de: string, ate: string) {
  return recs.flatMap((r) => mesesDevidos(r, ate.slice(0, 7))
    .filter((m) => !r.gerados.includes(m))
    .map((m) => ({ recorrente: r, mes: m, vencimento: vencimentoNoMes(m, r.dia) }))
    .filter((o) => o.vencimento >= de && o.vencimento <= ate));
}

/** Paying a bill: the bill is marked paid and an expense is created in the chosen account. */
export function pagarConta(c: ContaPagar, data: string, conta: string | undefined, forma: string | undefined, id: () => string): { conta: ContaPagar; despesa: Despesa } {
  const despesaId = id();
  const despesa: Despesa = { id: despesaId, data, descricao: c.fornecedor ? `${c.descricao} · ${c.fornecedor}` : c.descricao, tipo: c.tipo, valor: c.valor, conta: conta || c.conta, forma: forma || c.forma };
  return { conta: { ...c, pagoEm: data, despesaId, conta: despesa.conta, forma: despesa.forma }, despesa };
}

export function desfazerPagamento(c: ContaPagar): ContaPagar {
  const { pagoEm: _p, despesaId: _d, despesaExcluida: _e, ...resto } = c;
  return resto;
}

/** The expense that paid a bill was deleted: the bill reopens but remembers it. */
export const reabrirPorExclusao = (c: ContaPagar): ContaPagar => ({ ...desfazerPagamento(c), despesaExcluida: c.despesaId });

/** That expense came back from the trash: the bill is paid again by it. */
export function religarDespesa(contas: ContaPagar[], despesa: { id: string; data: string }) {
  if (!contas.some((c) => c.despesaExcluida === despesa.id && !c.pagoEm)) return contas;
  return contas.map((c) => {
    if (c.despesaExcluida !== despesa.id || c.pagoEm) return c;
    const { despesaExcluida: _e, ...resto } = c;
    return { ...resto, pagoEm: despesa.data, despesaId: despesa.id };
  });
}

export function carregarPagar(raw: string | null): ContaPagar[] {
  try {
    const d: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(d) ? (d as ContaPagar[]).filter((x) => x && typeof x.id === "string" && typeof x.vencimento === "string").map((x) => ({ ...x, valor: Number(x.valor) || 0 })) : [];
  } catch { return []; }
}

export function carregarRecorrentes(raw: string | null): Recorrente[] {
  try {
    const d: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(d) ? (d as Recorrente[]).filter((x) => x && typeof x.id === "string").map((x) => ({ ...x, valor: Number(x.valor) || 0, gerados: Array.isArray(x.gerados) ? x.gerados : [], ativo: x.ativo !== false })) : [];
  } catch { return []; }
}
