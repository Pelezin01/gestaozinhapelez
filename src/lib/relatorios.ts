/**
 * Management reports. They use exactly the same sales/expense lists as the Painel, so the
 * numbers always agree: stock purchases (COMPRA) leave the account but are not an expense,
 * because their cost is counted when the product is sold; profit distributed to partners is not an
 * expense either (it is reported separately as "distribuído").
 */
import { foraDoResultado } from "@/lib/resultado";
import { DISTRIBUICAO } from "@/lib/partner-withdrawals";
import { diasEntreDatas, somarDias, somarMeses } from "@/lib/formatar";

export const METAS_KEY = "painel-metas-v1";
export const PE_KEY = "painel-ponto-equilibrio-v1";

export type VendaR = { data: string; produto: string; categoria?: string | undefined; qtd: number; preco: number; custo: number };
export type DespesaR = { data: string; tipo: string; valor: number };

export type LinhaDRE = { mes: string; receita: number; cmv: number; bruto: number; despesas: number; porTipo: Record<string, number>; liquido: number; margem: number | null; distribuido: number; retido: number };

export function dreDoMes(vendas: VendaR[], despesas: DespesaR[], mes: string): LinhaDRE {
  const v = vendas.filter((x) => x.data.startsWith(mes));
  const d = despesas.filter((x) => x.data.startsWith(mes) && !foraDoResultado(x.tipo));
  const distribuido = despesas.filter((x) => x.data.startsWith(mes) && x.tipo === DISTRIBUICAO).reduce((s, x) => s + x.valor, 0);
  const receita = v.reduce((s, x) => s + x.qtd * x.preco, 0);
  const cmv = v.reduce((s, x) => s + x.qtd * x.custo, 0);
  const porTipo: Record<string, number> = {};
  for (const x of d) porTipo[x.tipo] = (porTipo[x.tipo] ?? 0) + x.valor;
  const desp = d.reduce((s, x) => s + x.valor, 0);
  const bruto = receita - cmv, liquido = bruto - desp;
  return { mes, receita, cmv, bruto, despesas: desp, porTipo, liquido, margem: receita ? liquido / receita : null, distribuido, retido: liquido - distribuido };
}

/** The `n` months ending at `ate` (oldest first). */
export const ultimosMeses = (ate: string, n: number) => Array.from({ length: n }, (_, i) => somarMeses(ate, i - n + 1));

export function dreMensal(vendas: VendaR[], despesas: DespesaR[], meses: string[]) {
  return meses.map((m) => dreDoMes(vendas, despesas, m));
}

/** Relative change; null when there is no base to compare with. */
export const variacao = (atual: number, anterior: number) => (anterior === 0 ? null : (atual - anterior) / Math.abs(anterior));

export type Meta = { faturamento?: number | undefined; lucro?: number | undefined };
export type Metas = { padrao: Meta; meses: Record<string, Meta> };
export const METAS_VAZIAS: Metas = { padrao: {}, meses: {} };

export function carregarMetas(raw: string | null): Metas {
  try {
    const d = JSON.parse(raw ?? "null") as Partial<Metas> | null;
    if (!d || typeof d !== "object") return { padrao: {}, meses: {} };
    return { padrao: d.padrao && typeof d.padrao === "object" ? d.padrao : {}, meses: d.meses && typeof d.meses === "object" ? d.meses : {} };
  } catch { return { padrao: {}, meses: {} }; }
}

/** A month's own goal wins; otherwise the default goal applies. */
export function metaDoMes(metas: Metas, mes: string): Meta {
  const m = metas.meses[mes] ?? {};
  return { faturamento: m.faturamento ?? metas.padrao.faturamento, lucro: m.lucro ?? metas.padrao.lucro };
}

/** Progress plus the pace needed per remaining day to hit the goal. */
export function progressoMeta(meta: number | undefined, atual: number, hoje: string, mes: string) {
  if (!meta || meta <= 0) return null;
  const ultimo = `${mes}-${String(new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate()).padStart(2, "0")}`;
  const diasRestantes = hoje.slice(0, 7) === mes ? diasEntreDatas(hoje, ultimo) + 1 : hoje < mes ? diasEntreDatas(`${mes}-01`, ultimo) + 1 : 0;
  const falta = Math.max(0, meta - atual);
  return { meta, atual, pct: atual / meta, falta, porDia: diasRestantes > 0 ? falta / diasRestantes : null, atingida: atual >= meta };
}

export type ItemRanking = { produto: string; categoria: string; qtd: number; receita: number; lucro: number; margem: number | null };

export function rankingProdutos(vendas: VendaR[], de: string, ate: string): ItemRanking[] {
  const m = new Map<string, ItemRanking>();
  for (const v of vendas) {
    if (v.data < de || v.data > ate) continue;
    const k = v.produto.trim();
    const e = m.get(k) ?? { produto: k, categoria: v.categoria ?? "", qtd: 0, receita: 0, lucro: 0, margem: null };
    e.qtd += v.qtd; e.receita += v.qtd * v.preco; e.lucro += v.qtd * (v.preco - v.custo);
    m.set(k, e);
  }
  return [...m.values()].map((e) => ({ ...e, margem: e.receita ? e.lucro / e.receita : null }));
}

/** Products with stock and no sale in the last `dias` days (or never sold). */
export function produtosParados(estoque: { id: string; produto: string; qtd: number; custo: number }[], vendas: VendaR[], hoje: string, dias: number) {
  const ultima = new Map<string, string>();
  for (const v of vendas) {
    const k = v.produto.trim().toLowerCase();
    if ((ultima.get(k) ?? "") < v.data) ultima.set(k, v.data);
  }
  const limite = somarDias(hoje, -dias);
  return estoque
    .filter((p) => p.qtd > 0)
    .map((p) => { const u = ultima.get(p.produto.trim().toLowerCase()) ?? null; return { ...p, ultimaVenda: u, diasParado: u ? diasEntreDatas(u, hoje) : null, valorParado: p.qtd * p.custo }; })
    .filter((p) => !p.ultimaVenda || p.ultimaVenda < limite)
    .sort((a, b) => b.valorParado - a.valorParado);
}

export type ConfigPE = { tiposFixos: string[]; meses: number };

export function carregarConfigPE(raw: string | null, padraoFixos: string[]): ConfigPE {
  try {
    const d = JSON.parse(raw ?? "null") as Partial<ConfigPE> | null;
    return { tiposFixos: Array.isArray(d?.tiposFixos) ? d.tiposFixos : padraoFixos, meses: d?.meses && d.meses >= 1 && d.meses <= 12 ? d.meses : 3 };
  } catch { return { tiposFixos: padraoFixos, meses: 3 }; }
}

/**
 * Break-even (ponto de equilíbrio): fixed costs ÷ contribution margin.
 * Averages over the `meses` complete months before the current one.
 */
export function pontoEquilibrio(vendas: VendaR[], despesas: DespesaR[], mesAtual: string, cfg: ConfigPE) {
  const meses = Array.from({ length: cfg.meses }, (_, i) => somarMeses(mesAtual, -(i + 1)));
  const linhas = meses.map((m) => dreDoMes(vendas, despesas, m));
  const fixos = new Set(cfg.tiposFixos);
  const media = (f: (l: LinhaDRE) => number) => linhas.reduce((s, l) => s + f(l), 0) / Math.max(1, linhas.length);
  const custoFixo = media((l) => Object.entries(l.porTipo).filter(([t]) => fixos.has(t)).reduce((s, [, v]) => s + v, 0));
  const variaveis = media((l) => l.cmv + Object.entries(l.porTipo).filter(([t]) => !fixos.has(t)).reduce((s, [, v]) => s + v, 0));
  const receita = media((l) => l.receita);
  const margemContribuicao = receita > 0 ? (receita - variaveis) / receita : null;
  const pe = margemContribuicao && margemContribuicao > 0 ? custoFixo / margemContribuicao : null;
  return { meses, custoFixo, variaveis, receita, margemContribuicao, pe };
}
