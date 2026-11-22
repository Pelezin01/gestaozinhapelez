/**
 * Imports marketing metrics from a spreadsheet (CSV or Excel), e.g. an Ads Manager export or the
 * user's own sheet. Columns are guessed from the header and can be changed before importing; rows of
 * the same day and product are summed (exports often have one row per campaign or ad). Profit/ROAS
 * columns are ignored: the panel always computes them from revenue, ads and operation.
 */
import { dataBR, decodificar, lerCSV, valorBR } from "@/lib/conciliacao";

export type CampoMkt = "data" | "produto" | "faturamento" | "anuncios" | "operacao" | "vendas" | "status" | "liquido" | "pendentes";
/** Column index per field; -1 = the file does not have it. */
export type MapaMkt = Record<CampoMkt, number>;
export type LinhaImport = { chave: string; data: string; produto: string; faturamento: number; anuncios: number; operacao: number; vendas: number; linhas: number;
  /** Sales started but not paid (Pix/boleto waiting): count, sale value and what would reach you. Not revenue. */
  pendentes?: number; pendValor?: number; pendLiquido?: number };

export const CAMPOS: { id: CampoMkt; nome: string }[] = [
  { id: "data", nome: "Data" },
  { id: "produto", nome: "Produto / campanha" },
  { id: "faturamento", nome: "Faturamento (valor em vendas)" },
  { id: "anuncios", nome: "Gasto com anúncios" },
  { id: "operacao", nome: "Gasto de operação" },
  { id: "vendas", nome: "Vendas (quantidade)" },
  { id: "status", nome: "Status da venda (só aprovadas contam)" },
  { id: "liquido", nome: "Valor líquido recebido (a diferença vira taxa)" },
  { id: "pendentes", nome: "Vendas pendentes (quantidade)" },
];

/** Statuses of a sale started but not paid yet (could still be recovered). Refused/refunded/canceled are not. */
export const PENDENTE = /aguardando|pendente|waiting|pending|gerado|em analise|processando|em aberto/;

/** Payment statuses that mean the money came in. */
export const APROVADO = /aprovad|approved|^pag[oa]|paid|complet|concluid|confirmad|autorizad/;

// "ValorComissãoCoProdutor" → "valor comissão co produtor": platform exports glue words together.
const norm = (s: string) => s.replace(/([a-zà-ÿ])([A-ZÀ-Ý])/g, "$1 $2").replace(/_+/g, " ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

// Tried in this order, each column used once: revenue before "vendas", so "Valor em vendas" is revenue.
const PADROES: [CampoMkt, RegExp][] = [
  ["data", /^data (de |da )?(aprovacao|confirmacao|pagamento)|^approved (at|date)|^paid at/],
  ["data", /^(data|dia|date|day)\b|inicio dos relatorios|reporting starts/],
  ["produto", /produto|product/],
  ["produto", /campanha|campaign/],
  ["faturamento", /faturamento|receita|revenue|valor (de |em )?(conversao|venda|compra)|valor das? (vendas|compras)|purchases? (conversion )?value|conversion value|vendas? \(r\$|valor vendido|valor bruto|valor total|preco total|preco (do produto|da oferta|base)|total da (venda|compra)|valor da (venda|compra|transacao)|^total$/],
  ["anuncios", /valor usado|amount spent|gasto|investimento|investido|spend|anuncio|\bads?\b|trafego/],
  ["operacao", /operacao|operacional|^taxas?\b|^despesas?\b|operation/],
  ["vendas", /^(n(o|º|°)? de )?(vendas|compras|pedidos|resultados|purchases|results|conversoes|conversions|qtd|quantidade)$/],
  ["pendentes", /pendentes?\b|^pending|aguardando pagamento/],
  ["status", /^(status|situacao)( d[ao] (venda|transacao|compra|pagamento|pedido))?$/],
  ["liquido", /^valor (da )?comissao$|liquido|^net\b|valor recebido|^comissao$|you receive|comissao do produtor|voce recebeu|minha comissao/],
];
const IGNORAR = /lucro|profit|roas|margem|\bpor\b|per |cpa|cpc|cpm|ctr|custo por|cost per|retorno/;

export function detectarMapaMkt(cabecalho: string[]): MapaMkt {
  const cab = cabecalho.map(norm);
  const mapa: MapaMkt = { data: -1, produto: -1, faturamento: -1, anuncios: -1, operacao: -1, vendas: -1, status: -1, liquido: -1, pendentes: -1 };
  const usados = new Set<number>();
  for (const [campo, re] of PADROES) {
    if (mapa[campo] >= 0) continue;
    const i = cab.findIndex((c, k) => !usados.has(k) && re.test(c) && !(campo !== "data" && campo !== "produto" && campo !== "status" && IGNORAR.test(c)) && !(campo === "liquido" && /co ?produtor|afiliado/.test(c)));
    if (i >= 0) { mapa[campo] = i; usados.add(i); }
  }
  return mapa;
}

/** Excel cell → text the CSV helpers understand (dates as yyyy-mm-dd, numbers as plain digits). */
function celulaTexto(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return String(v);
  if (typeof v === "object") {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] };
    if (o.result !== undefined) return celulaTexto(o.result);
    if (Array.isArray(o.richText)) return o.richText.map((r) => r.text).join("");
    if (typeof o.text === "string") return o.text;
  }
  return String(v);
}

/** Reads the first sheet of an .xlsx, or a .csv/.txt, into rows of text (header first). */
export async function lerPlanilha(nome: string, buf: ArrayBuffer): Promise<string[][]> {
  if (/\.xlsx$/i.test(nome)) {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const linhas: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = row.values as unknown[]; // 1-based
      linhas.push(Array.from({ length: Math.max(0, vals.length - 1) }, (_, i) => celulaTexto(vals[i + 1]).trim()));
    });
    return linhas.filter((l) => l.some((c) => c));
  }
  if (/\.xls$/i.test(nome)) throw new Error("Arquivo .xls antigo: salve como .xlsx ou .csv e tente de novo.");
  return lerCSV(decodificar(buf));
}

/** The header is the first row with at least two filled cells (exports sometimes start with a title). */
export function acharCabecalho(tabela: string[][]): number {
  const i = tabela.findIndex((l) => l.filter((c) => c.trim()).length >= 2);
  return Math.max(0, i);
}

const num = (txt: string | undefined) => { const v = valorBR(txt ?? ""); return Number.isFinite(v) ? Math.abs(v) : 0; };

/**
 * Turns the rows into one entry per day and product. `produtoFixo` is used when the file has no product
 * column; `dataFixa` when it has no date column. Rows without a readable date (totals, notes) are skipped.
 * Sales-list files (one row per sale): with a status column only approved rows count, and without a
 * sales-count column each row is one sale. With a net-received column, gross − net is the platform fee
 * and goes to "operação", so profit uses what really reached the account.
 */
export function montarLinhas(tabela: string[][], inicio: number, mapa: MapaMkt, op: { produtoFixo: string; dataFixa: string }) {
  const grupos = new Map<string, LinhaImport>();
  let ignoradas = 0, naoAprovadas = 0, pendentes = 0;
  const porLinha = mapa.vendas < 0 && mapa.status >= 0;
  const grupo = (data: string, produto: string) => {
    const chave = `${data}|${produto}`;
    const g = grupos.get(chave) ?? { chave, data, produto, faturamento: 0, anuncios: 0, operacao: 0, vendas: 0, linhas: 0 };
    grupos.set(chave, g);
    return g;
  };
  const pendencia = (g: LinhaImport, n: number, valor: number, liquido: number) => {
    g.pendentes = (g.pendentes ?? 0) + n; g.pendValor = (g.pendValor ?? 0) + valor; g.pendLiquido = (g.pendLiquido ?? 0) + liquido;
  };
  for (const l of tabela.slice(inicio + 1)) {
    const produto = (mapa.produto >= 0 ? (l[mapa.produto] ?? "").trim() : "") || op.produtoFixo;
    if (mapa.status >= 0) {
      const st = norm(l[mapa.status] ?? "");
      if (!APROVADO.test(st)) {
        if (l.some((c) => c.trim())) naoAprovadas++;
        // Waiting payment: counted apart (not revenue). No approval date yet, so the first date in the row is used.
        if (PENDENTE.test(st)) {
          const data = (mapa.data >= 0 ? dataBR(l[mapa.data] ?? "") : "") || l.map((c) => dataBR(c)).find(Boolean) || op.dataFixa;
          const valor = mapa.faturamento >= 0 ? num(l[mapa.faturamento]) : 0;
          if (data && produto) { pendencia(grupo(data, produto), 1, valor, mapa.liquido >= 0 ? num(l[mapa.liquido]) : valor); pendentes++; }
        }
        continue;
      }
    }
    const data = mapa.data >= 0 ? dataBR(l[mapa.data] ?? "") : op.dataFixa;
    const faturamento = mapa.faturamento >= 0 ? num(l[mapa.faturamento]) : 0;
    const taxa = mapa.liquido >= 0 && faturamento > 0 ? Math.max(0, faturamento - num(l[mapa.liquido])) : 0;
    const v = { faturamento, anuncios: mapa.anuncios >= 0 ? num(l[mapa.anuncios]) : 0, operacao: (mapa.operacao >= 0 ? num(l[mapa.operacao]) : 0) + taxa, vendas: porLinha ? 1 : mapa.vendas >= 0 ? num(l[mapa.vendas]) : 0 };
    // A count-only pending column (UTMify): value estimated by the row's own average ticket.
    const pend = mapa.pendentes >= 0 ? Math.round(num(l[mapa.pendentes])) : 0;
    if (!data || !produto || !(v.faturamento || v.anuncios || v.operacao || v.vendas || pend)) { ignoradas++; continue; }
    const g = grupo(data, produto);
    g.faturamento += v.faturamento; g.anuncios += v.anuncios; g.operacao += v.operacao; g.vendas += v.vendas; g.linhas++;
    if (pend > 0) { const ticket = v.vendas > 0 ? v.faturamento / v.vendas : 0; const liq = v.faturamento > 0 ? (v.faturamento - taxa) / v.faturamento : 1; pendencia(g, pend, pend * ticket, pend * ticket * liq); pendentes += pend; }
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  const linhas = [...grupos.values()].map(({ pendentes: pn, pendValor, pendLiquido, ...g }) => ({
    ...g, faturamento: r(g.faturamento), anuncios: r(g.anuncios), operacao: r(g.operacao), vendas: Math.round(g.vendas),
    ...(pn ? { pendentes: pn, pendValor: r(pendValor ?? 0), pendLiquido: r(pendLiquido ?? 0) } : {}),
  })).sort((a, b) => a.data.localeCompare(b.data) || a.produto.localeCompare(b.produto));
  return { linhas, ignoradas, naoAprovadas, pendentes };
}

/**
 * Whether the ad-spend column is in reais: "(BRL)", "R$" or "reais" in the header or the values say so;
 * "(USD)", "US$" or "dólar" say it is in dollars. Brazilian reports (UTMify, platforms) default to reais.
 */
export function anunciosEmReais(tabela: string[][], inicio: number, coluna: number): boolean {
  if (coluna < 0) return true;
  const cab = norm(tabela[inicio]?.[coluna] ?? "");
  const valores = tabela.slice(inicio + 1, inicio + 31).map((l) => l[coluna] ?? "");
  if (/brl|r\$|reais/.test(cab) || valores.some((v) => /R\$/i.test(v))) return true;
  if (/usd|us\$|dolar|dollar|eur|€/.test(cab) || valores.some((v) => /US\$|USD|€/i.test(v))) return false;
  return true;
}

/**
 * Imports already saved, grouped by their "Importado de …" note, so a wrong import can be undone at once.
 * Entries typed by hand have no such note and are counted apart.
 */
export function importacoesFeitas<M extends { id: string; data: string; faturamento: number; anuncios: number; obs: string }>(itens: M[], textoDe: (obs: string) => string) {
  const g = new Map<string, { origem: string; ids: string[]; de: string; ate: string; faturamento: number; anuncios: number }>();
  let manuais = 0;
  for (const i of itens) {
    const t = textoDe(i.obs).trim();
    if (!t.startsWith("Importado de ")) { manuais++; continue; }
    const x = g.get(t) ?? { origem: t.slice("Importado de ".length), ids: [], de: i.data, ate: i.data, faturamento: 0, anuncios: 0 };
    x.ids.push(i.id); x.faturamento += i.faturamento; x.anuncios += i.anuncios;
    if (i.data < x.de) x.de = i.data; if (i.data > x.ate) x.ate = i.data;
    g.set(t, x);
  }
  return { grupos: [...g.values()].sort((a, b) => b.ate.localeCompare(a.ate)), manuais };
}

/** Day+product pairs already registered, so a re-imported file does not count twice. */
export const chavesExistentes = (itens: { data: string; produto: string }[]) => new Set(itens.map((i) => `${i.data}|${i.produto}`));

/* ---------- two files: sales report (per product) + ad-spend report (per day) ---------- */

export type GastoDia = { data: string; anuncios: number; operacao: number; faturamento: number; vendas: number };
export type ModoRateio = "principal" | "proporcional";
/** How the day's ad spend is split among products, remembered between imports. */
export const RATEIO_KEY = "painel-mkt-rateio-v1";
/** Default: split by each product's revenue, so order bumps carry their share of the ads. */
export function carregarRateio(raw: string | null): ModoRateio {
  try { return JSON.parse(raw ?? "null") === "principal" ? "principal" : "proporcional"; } catch { return "proporcional"; }
}

/** Day totals from an ad-spend report (e.g. UTMify daily): product and status columns are not used. */
export function gastosPorDia(tabela: string[][], inicio: number, mapa: MapaMkt): GastoDia[] {
  const m: MapaMkt = { ...mapa, produto: -1, status: -1, liquido: -1 };
  return montarLinhas(tabela, inicio, m, { produtoFixo: "·", dataFixa: "" }).linhas
    .map(({ data, anuncios, operacao, faturamento, vendas }) => ({ data, anuncios, operacao, faturamento, vendas }));
}

/**
 * Adds each day's ad spend (and extra expenses) to the sales lines. Revenue and sales come only from the
 * sales report, so nothing counts twice. "principal": the day's spend goes to one product (order bumps sell
 * with it); "proporcional": split by each product's revenue that day. A day with spend but no sales becomes
 * a row of the main product with zero revenue.
 */
export function combinarGastos(linhas: LinhaImport[], gastos: GastoDia[], op: { modo: ModoRateio; principal: string }): LinhaImport[] {
  const out = new Map(linhas.map((l) => [l.chave, { ...l }]));
  const r = (n: number) => Math.round(n * 100) / 100;
  for (const g of gastos) {
    if (!(g.anuncios || g.operacao)) continue;
    const doDia = [...out.values()].filter((l) => l.data === g.data && l.faturamento > 0);
    const totalFat = doDia.reduce((s, l) => s + l.faturamento, 0);
    if (op.modo === "proporcional" && totalFat > 0) {
      let restoA = g.anuncios, restoO = g.operacao;
      doDia.sort((a, b) => a.faturamento - b.faturamento).forEach((l, i, arr) => {
        const ultimo = i === arr.length - 1; // the biggest takes the rounding cents
        const a = ultimo ? r(restoA) : r((g.anuncios * l.faturamento) / totalFat);
        const o = ultimo ? r(restoO) : r((g.operacao * l.faturamento) / totalFat);
        l.anuncios = r(l.anuncios + a); l.operacao = r(l.operacao + o);
        restoA -= a; restoO -= o;
      });
      continue;
    }
    const chave = `${g.data}|${op.principal}`;
    const l = out.get(chave) ?? { chave, data: g.data, produto: op.principal, faturamento: 0, anuncios: 0, operacao: 0, vendas: 0, linhas: 0 };
    l.anuncios = r(l.anuncios + g.anuncios); l.operacao = r(l.operacao + g.operacao);
    out.set(chave, l);
  }
  return [...out.values()].sort((a, b) => a.data.localeCompare(b.data) || a.produto.localeCompare(b.produto));
}

/**
 * Day-by-day check between the two reports: net that reached you per the sales report (revenue − fees)
 * versus the revenue the ad-spend report shows (UTMify shows net revenue). Days in either report appear.
 */
export function conferirRelatorios(linhas: LinhaImport[], gastos: GastoDia[]) {
  const dias = new Map<string, { data: string; liquido: number; outro: number }>();
  const dia = (d: string) => { const x = dias.get(d) ?? { data: d, liquido: 0, outro: 0 }; dias.set(d, x); return x; };
  for (const l of linhas) dia(l.data).liquido += l.faturamento - l.operacao;
  for (const g of gastos) if (g.faturamento || g.anuncios) dia(g.data).outro += g.faturamento;
  const r = (n: number) => Math.round(n * 100) / 100;
  return [...dias.values()].map((x) => ({ data: x.data, liquido: r(x.liquido), outro: r(x.outro), diferenca: r(x.liquido - x.outro) }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

/** A sales report has products or payment statuses; an ad-spend report has spend but no product. */
export const pareceRelatorioDeVendas = (m: MapaMkt) => m.status >= 0 || m.produto >= 0;

/** Joins the lines of several sales reports (other accounts or platforms): same day and product are summed. */
export function somarLinhas(listas: LinhaImport[][]): LinhaImport[] {
  const out = new Map<string, LinhaImport>();
  const r = (n: number) => Math.round(n * 100) / 100;
  for (const l of listas.flat()) {
    const g = out.get(l.chave);
    if (!g) { out.set(l.chave, { ...l }); continue; }
    g.faturamento = r(g.faturamento + l.faturamento); g.anuncios = r(g.anuncios + l.anuncios); g.operacao = r(g.operacao + l.operacao);
    g.vendas += l.vendas; g.linhas += l.linhas;
    if (l.pendentes) { g.pendentes = (g.pendentes ?? 0) + l.pendentes; g.pendValor = r((g.pendValor ?? 0) + (l.pendValor ?? 0)); g.pendLiquido = r((g.pendLiquido ?? 0) + (l.pendLiquido ?? 0)); }
  }
  return [...out.values()].sort((a, b) => a.data.localeCompare(b.data) || a.produto.localeCompare(b.produto));
}

/* ---------- product names: the same product can have different names per account or platform ---------- */

/** Names given to file products, remembered for the next imports (synced like the other "painel-*" keys). */
export const APELIDOS_KEY = "painel-mkt-apelidos-v1";

/** "• TinderSearch - Localizador" → "TinderSearch - Localizador": drops leading bullets/symbols and extra spaces. */
export const limparNomeProduto = (n: string) => n.replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s+/g, " ").trim();

export function carregarApelidos(raw: string | null): Record<string, string> {
  try {
    const d: unknown = JSON.parse(raw ?? "{}");
    if (!d || typeof d !== "object" || Array.isArray(d)) return {};
    return Object.fromEntries(Object.entries(d as Record<string, unknown>).filter(([k, v]) => k && typeof v === "string" && v.trim()).map(([k, v]) => [k, (v as string).trim()]));
  } catch { return {}; }
}

/** Gives each line its final product name; lines that end with the same name and day are summed. */
export function renomearLinhas(linhas: LinhaImport[], nomeDe: (original: string) => string): LinhaImport[] {
  return somarLinhas([linhas.map((l) => { const produto = nomeDe(l.produto) || l.produto; return { ...l, produto, chave: `${l.data}|${produto}` }; })]);
}
