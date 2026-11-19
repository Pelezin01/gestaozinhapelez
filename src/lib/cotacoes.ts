/**
 * Market exchange rates (commercial dollar/euro) from AwesomeAPI: public, no key, no user data sent.
 * Cached in the browser (not a "painel-*" key: it is market data, not the user's records).
 * They only suggest rates and show what foreign balances are worth today; balances and the
 * consolidated total keep the rate the money was actually bought at.
 */
import { ehEstrangeira, moedaDe, type ContaLike, type Moeda } from "@/lib/account-balances";

export const MERCADO_KEY = "cotacoes-mercado-v1";
export const MERCADO_URL = "https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL";
/** Refresh at most every 30 minutes. */
export const MERCADO_VALIDADE_MS = 30 * 60 * 1000;

export type CotacaoMercado = { valor: number; quando: string };
export type Mercado = { buscadoEm: number; moedas: Partial<Record<Moeda, CotacaoMercado>> };

/** Reads the API answer ({ USDBRL: { bid, create_date }, … }); anything unexpected is skipped. */
export function lerRespostaMercado(json: unknown, agora: number): Mercado | null {
  if (!json || typeof json !== "object") return null;
  const moedas: Mercado["moedas"] = {};
  for (const m of ["USD", "EUR"] as const) {
    const x = (json as Record<string, { bid?: unknown; create_date?: unknown } | undefined>)[`${m}BRL`];
    const valor = Number(x?.bid);
    if (Number.isFinite(valor) && valor > 0) moedas[m] = { valor, quando: String(x?.create_date ?? "") };
  }
  return Object.keys(moedas).length ? { buscadoEm: agora, moedas } : null;
}

export function carregarMercado(raw: string | null): Mercado | null {
  try {
    const d = JSON.parse(raw ?? "null") as Mercado | null;
    return d && typeof d.buscadoEm === "number" && d.moedas && typeof d.moedas === "object" ? d : null;
  } catch { return null; }
}

export async function buscarMercado(agora = Date.now(), f: typeof fetch = fetch): Promise<Mercado | null> {
  try {
    const r = await f(MERCADO_URL, { cache: "no-store" });
    return r.ok ? lerRespostaMercado(await r.json(), agora) : null;
  } catch { return null; }
}

/** Rate for a currency: what the company actually paid (latest foreign account rate) first, market second. */
export function cotacaoDaMoeda(moeda: Moeda, contas: ContaLike[], mercado: Mercado | null): number | undefined {
  if (moeda === "BRL") return 1;
  const conta = contas.find((c) => ehEstrangeira(c) && moedaDe(c) === moeda && c.cotacao);
  return conta?.cotacao ?? mercado?.moedas[moeda]?.valor;
}
