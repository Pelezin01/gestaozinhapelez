/**
 * Bank statement kept per account in the Contas tab: the lines read from the bank file, the name and category
 * the user gives each one, and rules that remember those names for the next statements.
 * Whether a line is already in the panel is not stored: it is worked out by pairing it with the account movements.
 */
import { dataBR, diasEntreDatas } from "@/lib/formatar";
import { conciliar, detectarColunas, lerOFX, linhasDoCSV, type LinhaExtrato, type MovimentoConta } from "@/lib/conciliacao";

export const EXTRATOS_KEY = "painel-extratos-v1";
export const REGRAS_EXTRATO_KEY = "painel-extrato-regras-v1";

/** `nome`/`categoria` are what the user typed; `ignorada` hides lines that are not income or expense (own transfers…). */
export type LinhaSalva = LinhaExtrato & { nome?: string | undefined; categoria?: string | undefined; ignorada?: boolean | undefined;
  /** Id of the account movement this line created when launched, so it stays tied to it even if the entry is edited later. */
  lancado?: string | undefined };
/** Category for money that comes in without being revenue (own money, investment, loan): launched as an "Entrada de capital". */
export const CAPITAL = "Entrada de capital (não é receita)";
export type Extratos = Record<string, LinhaSalva[]>;
export type RegraExtrato = { nome: string; categoria?: string | undefined };
export type RegrasExtrato = Record<string, RegraExtrato>;

const objeto = (raw: string | null): Record<string, unknown> => {
  try { const d: unknown = JSON.parse(raw ?? "{}"); return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : {}; } catch { return {}; }
};
export function carregarExtratos(raw: string | null): Extratos {
  const out: Extratos = {};
  for (const [conta, ls] of Object.entries(objeto(raw))) {
    if (!Array.isArray(ls)) continue;
    out[conta] = (ls as LinhaSalva[]).filter((l) => l && typeof l.id === "string" && typeof l.data === "string" && Number.isFinite(Number(l.valor)))
      .map((l) => ({ id: l.id, data: l.data, descricao: String(l.descricao ?? ""), valor: Number(l.valor),
        ...(l.nome ? { nome: String(l.nome) } : {}), ...(l.categoria ? { categoria: String(l.categoria) } : {}), ...(l.ignorada ? { ignorada: true } : {}), ...(typeof l.lancado === "string" && l.lancado ? { lancado: l.lancado } : {}) }));
  }
  return out;
}
export function carregarRegras(raw: string | null): RegrasExtrato {
  const out: RegrasExtrato = {};
  for (const [k, v] of Object.entries(objeto(raw))) {
    const r = v as RegraExtrato;
    if (r && typeof r.nome === "string" && r.nome.trim()) out[k] = { nome: r.nome, ...(r.categoria ? { categoria: r.categoria } : {}) };
  }
  return out;
}

/** Key of a description for the rules: no digits, dates, document numbers or punctuation ("PIX ENVIADO 12/11 JOAO 123.456" → "pix enviado joao"). */
export function chaveDescricao(desc: string): string {
  return desc.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
}

/** Lines of a statement file (OFX, CSV or a table already read from xlsx), without balance lines. */
export function linhasDoArquivo(txt: string | null, tabela: string[][] | null): LinhaExtrato[] {
  if (txt && /<STMTTRN>/i.test(txt)) return lerOFX(txt);
  if (!tabela?.length) return [];
  // Exports often start with a title or account details: the header is the first row that names the columns.
  const i = tabela.findIndex((l) => l.some((c) => /^\s*data\b|^date/i.test(c)) && l.some((c) => /valor|amount|cr[eé]dito|d[eé]bito|entrada|sa[ií]da/i.test(c)));
  const t = i > 0 ? tabela.slice(i) : tabela;
  const { mapa, temCabecalho } = detectarColunas(t);
  return linhasDoCSV(t, mapa, temCabecalho).filter((l) => !/^\s*(saldo|sdo)\b/i.test(l.descricao));
}

/** Adds new lines to an account's statement; lines already there (same id) keep the name and category given. */
export function juntarExtrato(atuais: LinhaSalva[], novas: LinhaExtrato[]): { linhas: LinhaSalva[]; novas: number } {
  const ids = new Set(atuais.map((l) => l.id));
  const add = novas.filter((l) => !ids.has(l.id));
  return { linhas: [...atuais, ...add].sort((a, b) => b.data.localeCompare(a.data)), novas: add.length };
}

/** Name and category shown for a line: what was typed for it, else a remembered rule, else the bank's description. */
export function nomeDaLinha(l: LinhaSalva, regras: RegrasExtrato): { nome: string; categoria?: string | undefined; porRegra: boolean } {
  const r = regras[chaveDescricao(l.descricao)];
  return { nome: l.nome || r?.nome || l.descricao, categoria: l.categoria ?? r?.categoria, porRegra: !l.nome && !!r };
}

/** "antes": dated before the account's opening balance, which already includes it (launching would count it twice). */
export type Situacao = "no-painel" | "pendente" | "ignorada" | "antes";
export type LinhaVista = LinhaSalva & { nomeFinal: string; categoriaFinal?: string | undefined; porRegra: boolean; situacao: Situacao; movimento?: string | undefined;
  /** The category came from "your names" (money from yourself, a partner or the company), not from you or a rule. */
  sugeridoCapital?: boolean | undefined };

/**
 * Each line with its final name and whether it is already in the panel: a launched line is tied to the movement
 * it created; the others pair with a movement of the same amount up to 3 days apart (movements already tied are left out).
 * `inicioEm` is the date of the account's opening balance.
 */
export function analisarExtrato(linhas: LinhaSalva[], movimentos: MovimentoConta[], regras: RegrasExtrato, inicioEm?: string | undefined, meusNomes: string[] = []): LinhaVista[] {
  const porId = new Map(movimentos.map((m) => [m.id, m]));
  const ligadas = new Map<string, string>();
  for (const l of linhas) if (l.lancado && porId.has(l.lancado) && !l.ignorada) ligadas.set(l.id, l.lancado);
  const usados = new Set(ligadas.values());
  const livres = linhas.filter((l) => !l.ignorada && !ligadas.has(l.id));
  const { pares } = conciliar(livres, movimentos.filter((m) => !usados.has(m.id)));
  const par = new Map(pares.map((p) => [p.linha.id, p.mov.nome]));
  for (const [lid, mid] of ligadas) par.set(lid, porId.get(mid)!.nome);
  return linhas.map((l) => {
    const n = nomeDaLinha(l, regras);
    const situacao: Situacao = l.ignorada ? "ignorada" : par.has(l.id) ? "no-painel" : inicioEm && l.data < inicioEm ? "antes" : "pendente";
    const capital = !n.categoria && l.valor > 0 && ehDeMeusNomes(l.descricao, meusNomes);
    return { ...l, nomeFinal: n.nome, categoriaFinal: capital ? CAPITAL : n.categoria, porRegra: n.porRegra, situacao, ...(par.has(l.id) ? { movimento: par.get(l.id) } : {}), ...(capital ? { sugeridoCapital: true } : {}) };
  });
}

/** Statement totals (ignored lines left out) and spending per name, biggest first. */
export function totaisExtrato(vistas: LinhaVista[]) {
  const ativas = vistas.filter((l) => l.situacao !== "ignorada");
  const entradas = ativas.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidas = ativas.filter((l) => l.valor < 0).reduce((s, l) => s - l.valor, 0);
  const grupos = new Map<string, { nome: string; entradas: number; saidas: number; n: number }>();
  for (const l of ativas) {
    const k = l.categoriaFinal || l.nomeFinal;
    const g = grupos.get(k) ?? { nome: k, entradas: 0, saidas: 0, n: 0 };
    if (l.valor > 0) g.entradas += l.valor; else g.saidas -= l.valor;
    g.n++; grupos.set(k, g);
  }
  const datas = ativas.map((l) => l.data).sort();
  return { entradas, saidas, resultado: entradas - saidas, pendentes: ativas.filter((l) => l.situacao === "pendente").length,
    grupos: [...grupos.values()].sort((a, b) => b.saidas + b.entradas - (a.saidas + a.entradas)),
    periodo: datas.length ? `${dataBR(datas[0]!)} a ${dataBR(datas[datas.length - 1]!)}` : "" };
}

/** A statement amount is in the account's currency: its value in reais (by the account rate) and, on a foreign account, the amount there. */
export function valoresDoExtrato(valor: number, conta: { moeda?: string | undefined; cotacao?: number | undefined } | undefined): { reais: number; moeda?: number | undefined } {
  const fora = !!conta?.moeda && conta.moeda !== "BRL";
  const cot = fora ? (conta?.cotacao ?? 1) : 1;
  return { reais: Math.round(Math.abs(valor) * cot * 100) / 100, ...(fora ? { moeda: Math.abs(valor) } : {}) };
}

/* ---------- automatic suggestions ---------- */
export const MEUS_NOMES_KEY = "painel-extrato-meus-nomes-v1";
export function carregarMeusNomes(raw: string | null): string[] {
  try { const d: unknown = JSON.parse(raw ?? "[]"); return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string" && !!x.trim()) : []; } catch { return []; }
}
/** "Maria Souza, Minha Empresa; 12.345.678/0001-90" → each name once, trimmed. */
export const separarNomes = (txt: string) => [...new Set(txt.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))];

/** The bank description names one of yours: every word of the name appears (any order), or a CPF/CNPJ's digits appear. */
export function ehDeMeusNomes(descricao: string, nomes: string[]): boolean {
  const desc = chaveDescricao(descricao), digitos = descricao.replace(/\D/g, "");
  const palavras = new Set(desc.split(" "));
  return nomes.some((n) => {
    const d = n.replace(/\D/g, "");
    if (d.length >= 8) return digitos.includes(d);
    const ps = chaveDescricao(n).split(" ").filter((p) => p.length > 1);
    return ps.length > 0 && ps.every((p) => palavras.has(p));
  });
}

export type SugestaoTransf = { conta: string; linha: string };
/**
 * Money that left one of your accounts and reached another one: a line of this statement and a line of another
 * account's statement with the opposite amount, up to 1 day apart, neither launched nor ignored. Each line pairs once.
 */
export function sugerirTransferencias(conta: string, extratos: Extratos): Map<string, SugestaoTransf> {
  const out = new Map<string, SugestaoTransf>();
  const livre = (l: LinhaSalva) => !l.ignorada && !l.lancado;
  const usadas = new Set<string>();
  for (const l of (extratos[conta] ?? []).filter(livre)) {
    for (const [outra, ls] of Object.entries(extratos)) {
      if (outra === conta) continue;
      const m = ls.find((x) => livre(x) && !usadas.has(outra + x.id) && Math.abs(x.valor + l.valor) < 0.005 && Math.abs(diasEntreDatas(x.data, l.data)) <= 1);
      if (m) { out.set(l.id, { conta: outra, linha: m.id }); usadas.add(outra + m.id); break; }
    }
  }
  return out;
}
