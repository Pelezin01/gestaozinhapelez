/**
 * Marketing digital extras kept without new database columns (the Cloud table can only change in Lovable):
 * the ad account, the ad amount in its own currency with its rate, and the number of sales ride at the end
 * of the row's `obs` as a tag like "⟦contaAds=kast;ads=100;cot=5.99;vendas=3⟧". `anuncios` stays in reais.
 */
import { diasEntreDatas } from "@/lib/formatar";

export type ExtraMkt = { contaAds?: string | undefined; ads?: number | undefined; cot?: number | undefined; vendas?: number | undefined;
  /** Pending sales of the day (waiting payment): count, sale value and net value. Not revenue. */
  pend?: number | undefined; pendv?: number | undefined; pendl?: number | undefined };
type MktLike = { id: string; data: string; produto: string; faturamento: number; anuncios: number; operacao: number; obs: string; conta: string };

const TAG = /\s*⟦([^⟧]*)⟧\s*$/;

export function lerExtra(obs: string | null | undefined): { texto: string; extra: ExtraMkt } {
  const s = obs ?? "";
  const m = TAG.exec(s);
  if (!m) return { texto: s, extra: {} };
  const extra: ExtraMkt = {};
  for (const par of m[1]!.split(";")) {
    const [k, v] = par.split("=");
    if (!k || v === undefined || v === "") continue;
    if (k === "contaAds") extra.contaAds = v;
    else if (k === "ads" || k === "cot" || k === "vendas" || k === "pend" || k === "pendv" || k === "pendl") { const n = Number(v); if (Number.isFinite(n) && n >= 0) extra[k] = n; }
  }
  return { texto: s.slice(0, m.index), extra };
}

export function gravarExtra(texto: string, extra: ExtraMkt): string {
  const pares = Object.entries(extra).filter(([, v]) => v !== undefined && v !== "" && v !== 0).map(([k, v]) => `${k}=${v}`);
  const limpo = lerExtra(texto).texto.trim();
  return pares.length ? `${limpo}${limpo ? " " : ""}⟦${pares.join(";")}⟧` : limpo;
}

/** Expense types created from marketing rows ("Anúncios · Produto", "Operação · Produto"). */
export const TIPOS_MKT = ["Anúncios (MKT)", "Operação (MKT)"];
/** Product a marketing expense belongs to, read from its description; undefined for other expenses. */
export const produtoDaDespesaMkt = (d: { tipo: string; descricao: string }) =>
  TIPOS_MKT.includes(d.tipo) ? d.descricao.split(" · ").slice(1).join(" · ") || undefined : undefined;

/** Account that paid the ads of a row (the revenue account when not set apart). */
export const contaDosAnuncios = (m: MktLike) => lerExtra(m.obs).extra.contaAds || m.conta;

/* ---------- metrics ---------- */
export type LinhaProduto = { p: string; f: number; a: number; o: number; lucro: number; roas: number; vendas: number; cpa: number | null; ticket: number | null; roasEq: number | null; pendentes: number; pendValor: number; pendLiquido: number };

/** Pending sales of a set of marketing rows, and what recovering a share of them would bring. */
export function pendentesDe(itens: { obs: string }[]) {
  let n = 0, valor = 0, liquido = 0;
  for (const i of itens) { const e = lerExtra(i.obs).extra; n += e.pend ?? 0; valor += e.pendv ?? 0; liquido += e.pendl ?? e.pendv ?? 0; }
  return { n, valor, liquido };
}
/** Pending sales typed by hand (kept apart from the marketing rows, so imports never see them as "already registered"). */
export type PendenteManual = { id: string; data: string; produto: string; qtd: number; valor: number; liquido?: number | undefined };
export const PENDENTES_KEY = "painel-mkt-pendentes-v1";
export function carregarPendentesManuais(raw: string | null): PendenteManual[] {
  try {
    const d: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(d)) return [];
    return (d as PendenteManual[]).filter((p) => p && typeof p.id === "string" && typeof p.data === "string" && Number(p.qtd) > 0)
      .map((p) => ({ id: p.id, data: p.data, produto: String(p.produto ?? ""), qtd: Number(p.qtd), valor: Number(p.valor) || 0, ...(Number(p.liquido) > 0 ? { liquido: Number(p.liquido) } : {}) }));
  } catch { return []; }
}
/** Manual pending entries as totals; without a typed net value it is estimated by the month's fee share. */
export function somarPendentesManuais(ps: PendenteManual[], taxaMedia: number) {
  const t = Math.min(Math.max(taxaMedia, 0), 0.9);
  return ps.reduce((s, p) => ({ n: s.n + p.qtd, valor: s.valor + p.valor, liquido: s.liquido + (p.liquido ?? p.valor * (1 - t)) }), { n: 0, valor: 0, liquido: 0 });
}

/** Recovery % (0–100) that takes the month's profit to zero; 0 when already profitable, null when even 100% is not enough. */
export function percentualParaEmpatar(lucro: number, liquidoPendente: number): number | null {
  if (lucro >= 0) return 0;
  if (!(liquidoPendente > 0)) return null;
  const p = (-lucro / liquidoPendente) * 100;
  return p <= 100 ? p : null;
}

/** Recovering `taxa` (0–1) of the pending sales: extra revenue, extra fees and extra cash/profit (ads were already paid). */
export function projetarRecuperacao(p: { n: number; valor: number; liquido: number }, taxa: number) {
  return { vendas: p.n * taxa, faturamento: p.valor * taxa, taxas: (p.valor - p.liquido) * taxa, caixa: p.liquido * taxa };
}

/**
 * Break-even ROAS: profit = revenue − ads − operation is zero when ads = revenue − operation, so the ROAS
 * that only pays the costs is revenue ÷ (revenue − operation). Below it every real spent on ads loses money.
 * null when there is no revenue or operation already takes all of it (no ROAS breaks even).
 */
export function roasEquilibrio(faturamento: number, operacao: number): number | null {
  return faturamento > 0 && faturamento - operacao > 0 ? faturamento / (faturamento - operacao) : null;
}
/** Rounded up to the cent, so a goal set from it never sits below break-even. */
export const arredondarParaCima = (n: number) => Math.ceil(n * 100 - 1e-9) / 100;

export function porProduto(itens: MktLike[], prods: string[]): LinhaProduto[] {
  const nomes = [...new Set([...prods, ...itens.map((i) => i.produto)])];
  return nomes.map((p) => {
    const l = itens.filter((i) => i.produto === p);
    const f = l.reduce((s, i) => s + i.faturamento, 0), a = l.reduce((s, i) => s + i.anuncios, 0), o = l.reduce((s, i) => s + i.operacao, 0);
    const vendas = l.reduce((s, i) => s + (lerExtra(i.obs).extra.vendas ?? 0), 0);
    const pd = pendentesDe(l);
    return { p, f, a, o, lucro: f - a - o, roas: a ? f / a : 0, vendas, cpa: vendas ? a / vendas : null, ticket: vendas ? f / vendas : null, roasEq: roasEquilibrio(f, o), pendentes: pd.n, pendValor: pd.valor, pendLiquido: pd.liquido };
  });
}

/* ---------- ROAS goals ---------- */
export const METAS_MKT_KEY = "painel-mkt-metas-v1";
/** Minimum ROAS for every product, with optional per-product overrides. */
export type MetasMkt = { roasMinimo?: number | undefined; porProduto: Record<string, number> };

export function carregarMetasMkt(raw: string | null): MetasMkt {
  try {
    const d = JSON.parse(raw ?? "null") as Partial<MetasMkt> | null;
    const ok = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;
    const pp: Record<string, number> = {};
    for (const [k, v] of Object.entries(d?.porProduto ?? {})) if (ok(v)) pp[k] = v;
    return { roasMinimo: ok(d?.roasMinimo) ? d!.roasMinimo : undefined, porProduto: pp };
  } catch { return { porProduto: {} }; }
}

export const metaDoProduto = (metas: MetasMkt, produto: string) => metas.porProduto[produto] ?? metas.roasMinimo;

export type AlertaRoas = { produto: string; roas: number; meta: number; anuncios: number; faturamento: number };

/** Products whose ROAS over the last `dias` days (today included) is below their goal; only those with ad spend. */
export function roasAbaixoDaMeta(itens: MktLike[], metas: MetasMkt, hoje: string, dias = 7): AlertaRoas[] {
  const recentes = itens.filter((i) => i.data <= hoje && diasEntreDatas(i.data, hoje) < dias);
  return porProduto(recentes, []).flatMap((x) => {
    const meta = metaDoProduto(metas, x.p);
    return meta && x.a > 0 && x.roas < meta ? [{ produto: x.p, roas: x.roas, meta, anuncios: x.a, faturamento: x.f }] : [];
  }).sort((a, b) => a.roas / a.meta - b.roas / b.meta);
}
