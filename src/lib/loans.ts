/** Loans given out (empréstimos). Simple monthly interest over the agreed term; late days add a daily rate. */
export const EMPRESTIMOS_KEY = "painel-emprestimos-v1";
export const CAT_JUROS = "Juros de empréstimo";

export type PagamentoEmp = { id: string; data: string; valor: number };
export type Emprestimo = {
  id: string; pessoa: string; valor: number; data: string; vencimento: string;
  juros: number; // % ao mês
  multaDia: number; // % ao dia de atraso, sobre o valor
  conta?: string | undefined; // conta de onde saiu e para onde voltam os pagamentos
  pagamentos: PagamentoEmp[]; quitado?: boolean | undefined;
};

const dia = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y!, m! - 1, d!) / 86400000; };
export const diasEntre = (a: string, b: string) => Math.round(dia(b) - dia(a));
const r2 = (n: number) => Math.round(n * 100) / 100;
export const pagoDe = (e: Emprestimo) => r2(e.pagamentos.reduce((s, p) => s + p.valor, 0));

export function calcularEmprestimo(e: Emprestimo, hoje: string) {
  const prazo = Math.max(0, diasEntre(e.data, e.vencimento));
  const jurosPrazo = r2(e.valor * (e.juros / 100) * (prazo / 30));
  const pago = pagoDe(e);
  const total0 = e.valor + jurosPrazo;
  const atraso = e.quitado || pago >= total0 ? 0 : Math.max(0, diasEntre(e.vencimento, hoje));
  const jurosAtraso = r2(e.valor * (e.multaDia / 100) * atraso);
  const total = r2(total0 + jurosAtraso);
  const resta = e.quitado ? 0 : Math.max(0, r2(total - pago));
  const status = e.quitado || resta === 0 ? "Quitado" : atraso > 0 ? "Atrasado" : "Em dia";
  return { prazo, jurosPrazo, atraso, jurosAtraso, total, pago, resta, status } as const;
}

/** Each payment pays back the principal first; only what exceeds the principal is interest (profit). */
export function partesPagamentos(e: Emprestimo) {
  let falta = e.valor;
  return [...e.pagamentos].sort((a, b) => a.data.localeCompare(b.data)).map((p) => {
    const principal = r2(Math.min(p.valor, Math.max(0, falta)));
    falta -= principal;
    return { ...p, principal, juros: r2(p.valor - principal) };
  });
}

/** Account movements that are not profit: principal leaving and principal coming back. */
export function movimentosEmprestimos(es: Emprestimo[], contaDe: (c?: string) => string) {
  return es.flatMap((e) => [
    { id: "emp" + e.id, conta: contaDe(e.conta), data: e.data, nome: `Empréstimo para ${e.pessoa}`, valor: -e.valor },
    ...partesPagamentos(e).filter((p) => p.principal > 0).map((p) => ({ id: "empp" + p.id, conta: contaDe(e.conta), data: p.data, nome: `Devolução de empréstimo · ${e.pessoa}`, valor: p.principal })),
  ]);
}

/** Interest received becomes revenue (cost zero) in the account the loan used. */
export function jurosRecebidos(es: Emprestimo[]) {
  return es.flatMap((e) => partesPagamentos(e).filter((p) => p.juros > 0).map((p) => ({
    id: "empj" + p.id, data: p.data, produto: `Juros · ${e.pessoa}`, categoria: CAT_JUROS, qtd: 1, preco: p.juros, custo: 0, conta: e.conta,
  })));
}

export function carregarEmprestimos(raw: string | null): Emprestimo[] {
  try {
    const d: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(d)) return [];
    return (d as (Emprestimo & { pago?: number })[]).map(({ pago, ...e }) => ({
      ...e, pagamentos: e.pagamentos ?? (pago ? [{ id: e.id + "-p", data: e.data, valor: pago }] : []),
    }));
  } catch { return []; }
}
