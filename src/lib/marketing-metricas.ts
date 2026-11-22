/**
 * Marketing digital extras kept without new database columns (the Cloud table can only change in Lovable):
 * the ad account, the ad amount in its own currency with its rate, and the number of sales ride at the end
 * of the row's `obs` as a tag like "⟦contaAds=kast;ads=100;cot=5.99;vendas=3⟧". `anuncios` stays in reais.
 */
import { diasEntreDatas } from "@/lib/formatar";

export type ExtraMkt = { contaAds?: string | undefined; ads?: number | undefined; cot?: number | undefined; vendas?: number | undefined };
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
    else if (k === "ads" || k === "cot" || k === "vendas") { const n = Number(v); if (Number.isFinite(n) && n >= 0) extra[k] = n; }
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
export type LinhaProduto = { p: string; f: number; a: number; o: number; lucro: number; roas: number; vendas: number; cpa: number | null; ticket: number | null };

export function porProduto(itens: MktLike[], prods: string[]): LinhaProduto[] {
  const nomes = [...new Set([...prods, ...itens.map((i) => i.produto)])];
  return nomes.map((p) => {
    const l = itens.filter((i) => i.produto === p);
    const f = l.reduce((s, i) => s + i.faturamento, 0), a = l.reduce((s, i) => s + i.anuncios, 0), o = l.reduce((s, i) => s + i.operacao, 0);
    const vendas = l.reduce((s, i) => s + (lerExtra(i.obs).extra.vendas ?? 0), 0);
    return { p, f, a, o, lucro: f - a - o, roas: a ? f / a : 0, vendas, cpa: vendas ? a / vendas : null, ticket: vendas ? f / vendas : null };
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
