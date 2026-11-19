/**
 * Money that comes into the accounts from outside the business (aportes).
 * - Investimento: own capital put in by a partner or an investor.
 * - Alavancagem: third-party capital (bank loan, financing, credit line) that will be paid back.
 * Both raise the account balance and are NOT revenue: they never change profit, the DRE or the goals.
 */
import { cotacaoOuUm, type ContaLike, type Movimento } from "@/lib/account-balances";

export const APORTES_KEY = "painel-aportes-v1";
export type TipoAporte = "investimento" | "alavancagem";
export const NOME_APORTE: Record<TipoAporte, string> = { investimento: "Investimento", alavancagem: "Alavancagem" };

/** `valor` is in the account's own currency (reais for BRL accounts). */
export type Aporte = { id: string; data: string; tipo: TipoAporte; origem: string; valor: number; conta: string; obs?: string | undefined };

export function criarAporte(d: { id: string; data: string; tipo: TipoAporte; origem: string; valor: number; conta: string; obs?: string }): Aporte {
  if (!d.origem.trim() || !d.conta || !d.data || !Number.isFinite(d.valor) || d.valor <= 0) {
    throw new Error("Informe de onde veio, a conta, a data e um valor maior que zero.");
  }
  const obs = d.obs?.trim();
  return { id: d.id, data: d.data, tipo: d.tipo, origem: d.origem.trim(), valor: Math.round(d.valor * 100) / 100, conta: d.conta, ...(obs ? { obs } : {}) };
}

/** Each aporte is one inflow in its account, with its value in reais by the account's rate. */
export function movimentosAportes(aportes: Aporte[], contas: ContaLike[], contaDe: (c?: string) => string): Movimento[] {
  const porId = new Map(contas.map((c) => [c.id, c]));
  return aportes.map((a) => {
    const conta = contaDe(a.conta);
    return { id: "apt" + a.id, conta, data: a.data, nome: `${NOME_APORTE[a.tipo]} · ${a.origem}`, valor: a.valor, brl: a.valor * cotacaoOuUm(porId.get(conta)) };
  });
}

export const ehMovAporte = (m: { id: string }) => m.id.startsWith("apt");

export function carregarAportes(raw: string | null): Aporte[] {
  try {
    const d: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(d)) return [];
    return (d as Aporte[]).filter((a) => a && typeof a.id === "string" && Number(a.valor) > 0)
      .map((a) => ({ ...a, tipo: a.tipo === "alavancagem" ? "alavancagem" : "investimento", valor: Number(a.valor) }));
  } catch { return []; }
}
