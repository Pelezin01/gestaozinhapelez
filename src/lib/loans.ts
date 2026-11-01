/** Loans given out (empréstimos). Simple monthly interest over the agreed term; late days add a daily rate. */
export const EMPRESTIMOS_KEY = "painel-emprestimos-v1";

export type Emprestimo = {
  id: string; pessoa: string; valor: number; data: string; vencimento: string;
  juros: number; // % ao mês
  multaDia: number; // % ao dia de atraso, sobre o valor
  pago: number; quitado?: boolean | undefined; obs?: string | undefined;
};

const dia = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y!, m! - 1, d!) / 86400000; };
export const diasEntre = (a: string, b: string) => Math.round(dia(b) - dia(a));
const r2 = (n: number) => Math.round(n * 100) / 100;

export function calcularEmprestimo(e: Emprestimo, hoje: string) {
  const prazo = Math.max(0, diasEntre(e.data, e.vencimento));
  const jurosPrazo = r2(e.valor * (e.juros / 100) * (prazo / 30));
  const atraso = e.quitado ? 0 : Math.max(0, diasEntre(e.vencimento, hoje));
  const jurosAtraso = r2(e.valor * (e.multaDia / 100) * atraso);
  const total = r2(e.valor + jurosPrazo + jurosAtraso);
  const resta = e.quitado ? 0 : Math.max(0, r2(total - e.pago));
  const status = e.quitado || resta === 0 ? "Quitado" : atraso > 0 ? "Atrasado" : "Em dia";
  return { prazo, jurosPrazo, atraso, jurosAtraso, total, resta, status } as const;
}

export function carregarEmprestimos(raw: string | null): Emprestimo[] {
  try { const d: unknown = JSON.parse(raw ?? "[]"); return Array.isArray(d) ? (d as Emprestimo[]) : []; } catch { return []; }
}
