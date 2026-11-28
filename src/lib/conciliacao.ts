/**
 * Bank reconciliation (conciliação bancária): reads a bank statement (OFX or CSV), then pairs each
 * statement line with an account movement of the same amount within a few days.
 */
import { diasEntreDatas } from "@/lib/formatar";

export const CONCILIACAO_KEY = "painel-conciliacao-v1";

export type LinhaExtrato = { id: string; data: string; descricao: string; valor: number };
export type MovimentoConta = { id: string; conta: string; data: string; nome: string; valor: number };
/** Saved pairs per account: movement id → statement line id. */
export type Conciliados = Record<string, Record<string, string>>;

/** Decodes a file: UTF-8 when valid, otherwise Windows-1252 (common in Brazilian bank exports). */
export function decodificar(buf: ArrayBuffer): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("windows-1252").decode(buf); }
}

/** "1.234,56", "-1234.56", "R$ 1.234,56", "(10,00)", "1.234,56 D" → number. NaN when unreadable. */
export function valorBR(txt: string): number {
  let t = txt.trim().replace(/\s/g, "").replace(/^R\$/i, "").replace(/R\$/i, "");
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (/[dD]$/.test(t)) { neg = true; t = t.slice(0, -1); } else if (/[cC]$/.test(t)) t = t.slice(0, -1);
  if (t.startsWith("-")) { neg = !neg; t = t.slice(1); } else if (t.endsWith("-")) { neg = !neg; t = t.slice(0, -1); }
  t = t.replace(/^R\$/i, "").replace(/^\+/, "");
  if (!/^[\d.,]+$/.test(t)) return NaN;
  const ultVirg = t.lastIndexOf(","), ultPonto = t.lastIndexOf(".");
  if (ultVirg > ultPonto) t = t.replace(/\./g, "").replace(",", ".");
  else if (ultPonto > ultVirg && ultVirg >= 0) t = t.replace(/,/g, "");
  else if (ultVirg < 0 && (t.match(/\./g)?.length ?? 0) > 1) t = t.replace(/\./g, "");
  const v = Number(t);
  return Number.isFinite(v) ? (neg ? -v : v) : NaN;
}

/** "31/12/2026", "31/12/26", "2026-12-31", "20261231" → "2026-12-31". Empty when unreadable. */
export function dataBR(txt: string): string {
  const t = txt.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) { const y = m[3]!.length === 2 ? "20" + m[3] : m[3]!; return `${y}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`; }
  m = t.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  // Month written out, as in foreign or digital bank exports: "05 Nov 2026", "5 de nov. de 2026", "05/fev/26", "Nov 05, 2026".
  const mes = (nome: string) => MESES.findIndex((ms) => ms.some((x) => nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").startsWith(x))) + 1;
  m = t.match(/^(\d{1,2})(?:\s+de)?[\s/.-]+([a-zA-ZçÇ]{3,})\.?(?:\s+de)?[\s/.,-]+(\d{2,4})/);
  let dia = m?.[1], nm = m?.[2], ano = m?.[3];
  if (!m) { const n = t.match(/^([a-zA-Z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/); dia = n?.[2]; nm = n?.[1]; ano = n?.[3]; }
  if (dia && nm && ano && mes(nm) > 0) return `${ano.length === 2 ? "20" + ano : ano}-${String(mes(nm)).padStart(2, "0")}-${dia.padStart(2, "0")}`;
  return "";
}
/** Month names (Portuguese and English) by their first letters, January first. */
const MESES = [["jan"], ["fev", "feb"], ["mar"], ["abr", "apr"], ["mai", "may"], ["jun"], ["jul"], ["ago", "aug"], ["set", "sep"], ["out", "oct"], ["nov"], ["dez", "dec"]];

const tag = (bloco: string, nome: string) => bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"))?.[1]?.trim() ?? "";
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

/** Reads OFX/QFX (SGML or XML style). */
export function lerOFX(txt: string): LinhaExtrato[] {
  const blocos = txt.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0] ?? b);
  const vistos = new Map<string, number>();
  return blocos.flatMap((b) => {
    const data = dataBR(tag(b, "DTPOSTED"));
    const valor = valorBR(tag(b, "TRNAMT").replace(",", "."));
    if (!data || !Number.isFinite(valor)) return [];
    const descricao = [tag(b, "NAME"), tag(b, "MEMO")].filter((x, i, a) => x && a.indexOf(x) === i).join(" · ") || "Sem descrição";
    let id = tag(b, "FITID") || hash(`${data}|${valor}|${descricao}`);
    const n = vistos.get(id) ?? 0; vistos.set(id, n + 1); if (n) id += `-${n}`;
    return [{ id, data, descricao, valor }];
  });
}

/** Splits CSV text (detects ";" , "," or tab; respects quotes). */
export function lerCSV(txt: string): string[][] {
  const linhas = txt.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const primeira = linhas[0] ?? "";
  const sep = [";", "\t", ","].map((s) => ({ s, n: primeira.split(s).length })).sort((a, b) => b.n - a.n)[0]?.s ?? ";";
  return linhas.map((l) => {
    const out: string[] = []; let cur = "", aspas = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i]!;
      if (c === '"') { if (aspas && l[i + 1] === '"') { cur += '"'; i++; } else aspas = !aspas; }
      else if (c === sep && !aspas) { out.push(cur.trim()); cur = ""; }
      else cur += c;
    }
    out.push(cur.trim());
    return out;
  });
}

export type MapaColunas = { data: number; descricao: number; valor: number; credito?: number; debito?: number };

/** Guesses which columns hold date, description and amount, from the header or the first rows. */
export function detectarColunas(tabela: string[][]): { mapa: MapaColunas; temCabecalho: boolean } {
  const cab = (tabela[0] ?? []).map((c) => c.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const achar = (re: RegExp) => cab.findIndex((c) => re.test(c));
  const temCabecalho = cab.some((c) => /data|date|descri|historico|valor|amount|lancamento/.test(c));
  if (temCabecalho) {
    const data = achar(/^data|date/);
    const descricao = achar(/descri|historico|lancamento|memo|detalhe/);
    const valor = achar(/^valor|amount|quantia|montante/);
    const credito = achar(/credito|entrada|money in|inflow|deposit|^in|^credit/), debito = achar(/debito|saida|money out|outflow|withdraw|^out|^debit/);
    return { temCabecalho, mapa: { data: Math.max(0, data), descricao: descricao >= 0 ? descricao : 1, valor: valor >= 0 ? valor : 2, ...(valor < 0 && credito >= 0 ? { credito } : {}), ...(valor < 0 && debito >= 0 ? { debito } : {}) } };
  }
  const linha = tabela[0] ?? [];
  const data = linha.findIndex((c) => dataBR(c) !== "");
  const valor = linha.findIndex((c, i) => i !== data && Number.isFinite(valorBR(c)) && /\d/.test(c));
  const descricao = linha.findIndex((_, i) => i !== data && i !== valor);
  return { temCabecalho, mapa: { data: Math.max(0, data), descricao: Math.max(0, descricao), valor: Math.max(0, valor) } };
}

export function linhasDoCSV(tabela: string[][], mapa: MapaColunas, temCabecalho: boolean): LinhaExtrato[] {
  const vistos = new Map<string, number>();
  return tabela.slice(temCabecalho ? 1 : 0).flatMap((l) => {
    const data = dataBR(l[mapa.data] ?? "");
    let valor = valorBR(l[mapa.valor] ?? "");
    if (mapa.credito !== undefined || mapa.debito !== undefined) {
      const c = mapa.credito !== undefined ? valorBR(l[mapa.credito] ?? "") : NaN, d = mapa.debito !== undefined ? valorBR(l[mapa.debito] ?? "") : NaN;
      valor = (Number.isFinite(c) ? Math.abs(c) : 0) - (Number.isFinite(d) ? Math.abs(d) : 0);
      if (!Number.isFinite(c) && !Number.isFinite(d)) valor = NaN;
    }
    if (!data || !Number.isFinite(valor) || valor === 0) return [];
    const descricao = (l[mapa.descricao] ?? "").trim() || "Sem descrição";
    let id = hash(`${data}|${valor}|${descricao}`);
    const n = vistos.get(id) ?? 0; vistos.set(id, n + 1); if (n) id += `-${n}`;
    return [{ id, data, descricao, valor }];
  });
}

/**
 * Pairs statement lines with account movements: saved pairs first, then same amount (to the cent)
 * with the closest date within `tolerancia` days.
 */
export function conciliar(extrato: LinhaExtrato[], movimentos: MovimentoConta[], salvos: Record<string, string> = {}, tolerancia = 3) {
  const usadosMov = new Set<string>(), usadasLinha = new Set<string>();
  const pares: { linha: LinhaExtrato; mov: MovimentoConta; confirmado: boolean }[] = [];
  const linhaPorId = new Map(extrato.map((l) => [l.id, l]));
  for (const m of movimentos) {
    const l = linhaPorId.get(salvos[m.id] ?? "");
    if (l && !usadasLinha.has(l.id)) { pares.push({ linha: l, mov: m, confirmado: true }); usadosMov.add(m.id); usadasLinha.add(l.id); }
  }
  for (const l of [...extrato].sort((a, b) => a.data.localeCompare(b.data))) {
    if (usadasLinha.has(l.id)) continue;
    let melhor: MovimentoConta | null = null, dist = Infinity;
    for (const m of movimentos) {
      if (usadosMov.has(m.id) || Math.abs(m.valor - l.valor) >= 0.005) continue;
      const d = Math.abs(diasEntreDatas(l.data, m.data));
      if (d <= tolerancia && d < dist) { melhor = m; dist = d; }
    }
    if (melhor) { pares.push({ linha: l, mov: melhor, confirmado: false }); usadosMov.add(melhor.id); usadasLinha.add(l.id); }
  }
  const datas = extrato.map((l) => l.data).sort();
  const ini = datas[0] ?? "", fim = datas[datas.length - 1] ?? "";
  return {
    pares: pares.sort((a, b) => b.linha.data.localeCompare(a.linha.data)),
    soExtrato: extrato.filter((l) => !usadasLinha.has(l.id)).sort((a, b) => b.data.localeCompare(a.data)),
    soSistema: movimentos.filter((m) => !usadosMov.has(m.id) && m.data >= ini && m.data <= fim),
    periodo: { inicio: ini, fim },
  };
}
