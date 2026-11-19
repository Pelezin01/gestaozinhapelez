/**
 * Bills to pay (contas a pagar) and recurring bills (recorrentes).
 * Paying a bill creates a normal expense (despesa) linked by id, so balances, the Painel and the
 * reports all see it once. Recurring bills generate one bill per month; months already generated
 * are remembered, so deleting a generated bill never brings it back.
 */
import type { Despesa } from "@/lib/partner-withdrawals";
import { diasEntreDatas, r2, somarMeses, ultimoDiaDoMes } from "@/lib/formatar";
import type { Moeda } from "@/lib/account-balances";

export const PAGAR_KEY = "painel-contas-pagar-v1";
export const RECORRENTES_KEY = "painel-recorrentes-v1";

export type ContaPagar = {
  id: string; descricao: string; fornecedor?: string | undefined; valor: number; vencimento: string; tipo: string;
  conta?: string | undefined; forma?: string | undefined; pagoEm?: string | undefined; despesaId?: string | undefined;
  recorrenteId?: string | undefined; mes?: string | undefined;
  /** Expense that paid this bill and was deleted; restoring it marks the bill paid again. */
  despesaExcluida?: string | undefined;
} & EmMoeda;
export type Recorrente = {
  id: string; descricao: string; fornecedor?: string | undefined; valor: number; dia: number; tipo: string;
  conta?: string | undefined; forma?: string | undefined; inicio: string; fim?: string | undefined; ativo: boolean; gerados: string[];
} & EmMoeda;
/** A bill charged in another currency (e.g. a US$ tool subscription): `valorMoeda` in that currency, `valor` its estimate in reais. */
export type EmMoeda = { moeda?: Moeda | undefined; valorMoeda?: number | undefined };
export type CotacaoDe = (m: Moeda) => number | undefined;

export const ehEmMoeda = (x: EmMoeda): x is EmMoeda & { moeda: Moeda; valorMoeda: number } => !!x.moeda && x.moeda !== "BRL" && !!x.valorMoeda;

/** Value in reais at today's rate (bills in reais, or with no known rate, keep their amount). */
export function emReaisHoje<T extends EmMoeda & { valor: number }>(x: T, cotacao: CotacaoDe): T {
  if (!ehEmMoeda(x)) return x;
  const c = cotacao(x.moeda);
  return c ? { ...x, valor: r2(x.valorMoeda * c) } : x;
}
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

/** Creates the bills recurrences owe up to `mesAtual`. Returns null when nothing changed.
 * Bills in another currency take today's rate for their estimate in reais. */
export function gerarRecorrentes(recs: Recorrente[], pagar: ContaPagar[], mesAtual: string, id: () => string, cotacao: CotacaoDe = () => undefined) {
  const novas: ContaPagar[] = [];
  const recs2 = recs.map((r) => {
    const faltam = mesesDevidos(r, mesAtual).filter((m) => !r.gerados.includes(m));
    if (!faltam.length) return r;
    for (const mes of faltam) {
      const moeda = ehEmMoeda(r) ? { moeda: r.moeda, valorMoeda: r.valorMoeda } : {};
      novas.push(emReaisHoje({ id: id(), descricao: r.descricao, fornecedor: r.fornecedor, valor: r.valor, vencimento: vencimentoNoMes(mes, r.dia), tipo: r.tipo, conta: r.conta, forma: r.forma, recorrenteId: r.id, mes, ...moeda }, cotacao));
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

/** What was actually paid, when it differs from the bill: the amount in reais, and in the paying account's currency. */
export type AjustePagamento = { valor: number; valorMoeda?: number | undefined };

/** Paying a bill: the bill is marked paid and an expense is created in the chosen account. */
export function pagarConta(c: ContaPagar, data: string, conta: string | undefined, forma: string | undefined, id: () => string, ajuste?: AjustePagamento): { conta: ContaPagar; despesa: Despesa } {
  const despesaId = id();
  const valor = ajuste?.valor ?? c.valor;
  const despesa: Despesa = { id: despesaId, data, descricao: c.fornecedor ? `${c.descricao} · ${c.fornecedor}` : c.descricao, tipo: c.tipo, valor, conta: conta || c.conta, forma: forma || c.forma,
    ...(ajuste?.valorMoeda ? { valorMoeda: ajuste.valorMoeda } : {}) };
  return { conta: { ...c, valor, pagoEm: data, despesaId, conta: despesa.conta, forma: despesa.forma }, despesa };
}

export function desfazerPagamento(c: ContaPagar): ContaPagar {
  const { pagoEm: _p, despesaId: _d, despesaExcluida: _e, ...resto } = c;
  return resto as ContaPagar;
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
