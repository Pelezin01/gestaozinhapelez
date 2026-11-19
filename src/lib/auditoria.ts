/**
 * Change history (histórico) and trash (lixeira).
 * Every tracked list is compared with its previous version: new ids were created, missing ids were
 * deleted (and go to the trash), ids whose content changed were edited. Both logs are plain
 * "painel-*" keys, so they sync to the account like the rest of the data.
 */
import { brl } from "@/lib/formatar";

export const HISTORICO_KEY = "painel-historico-v1";
export const LIXEIRA_KEY = "painel-lixeira-v1";
export const LIMITE_HISTORICO = 3000;
export const DIAS_LIXEIRA = 30;

export type Area =
  | "vendas" | "despesas" | "transf" | "receber" | "estoque" | "emprestimos" | "contas"
  | "pagar" | "recorrentes" | "contatos" | "marketing" | "pedidos" | "aportes";

export const NOME_AREA: Record<Area, string> = {
  vendas: "Venda", despesas: "Despesa", transf: "Transferência", receber: "Conta a receber", estoque: "Produto",
  emprestimos: "Empréstimo", contas: "Conta", pagar: "Conta a pagar", recorrentes: "Recorrente", contatos: "Cliente/fornecedor",
  marketing: "Marketing", pedidos: "Pedido", aportes: "Entrada de capital",
};

export type Acao = "criou" | "editou" | "excluiu" | "restaurou";
export type RegistroHistorico = {
  id: string; quando: string; usuario: string; acao: Acao; area: Area; itemId: string; descricao: string; valor?: number | undefined; detalhe?: string | undefined;
};
export type ItemLixeira = { id: string; area: Area; item: { id: string } & Record<string, unknown>; descricao: string; valor?: number | undefined; excluidoEm: string; usuario: string };

type ComId = { id: string };
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function diferencas<T extends ComId>(antes: T[], depois: T[]) {
  const a = new Map(antes.map((x) => [x.id, x]));
  const d = new Map(depois.map((x) => [x.id, x]));
  const criados = depois.filter((x) => !a.has(x.id));
  const excluidos = antes.filter((x) => !d.has(x.id));
  const editados = depois.flatMap((x) => { const v = a.get(x.id); return v && !igual(v, x) ? [{ antes: v, depois: x }] : []; });
  return { criados, editados, excluidos };
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

/** Human label and money value for one record of an area. */
export function descreverItem(area: Area, x: Record<string, unknown>): { descricao: string; valor?: number } {
  switch (area) {
    case "vendas": return { descricao: `${s(x["produto"])} ×${n(x["qtd"])}`, valor: n(x["qtd"]) * n(x["preco"]) };
    case "despesas": return { descricao: s(x["descricao"]) || s(x["tipo"]), valor: n(x["valor"]) };
    case "transf": return { descricao: "Transferência entre contas", valor: n(x["valor"]) };
    case "receber": return { descricao: `${s(x["cliente"])} · ${s(x["descricao"])}`, valor: n(x["valor"]) };
    case "estoque": return { descricao: s(x["produto"]) };
    case "emprestimos": return { descricao: `Empréstimo para ${s(x["pessoa"])}`, valor: n(x["valor"]) };
    case "contas": return { descricao: s(x["nome"]) };
    case "pagar": return { descricao: s(x["descricao"]) + (x["fornecedor"] ? ` · ${s(x["fornecedor"])}` : ""), valor: n(x["valor"]) };
    case "recorrentes": return { descricao: s(x["descricao"]), valor: n(x["valor"]) };
    case "contatos": return { descricao: s(x["nome"]) };
    case "marketing": return { descricao: `${s(x["produto"])} (${s(x["data"]).split("-").reverse().join("/")})`, valor: n(x["faturamento"]) };
    case "pedidos": return { descricao: `Pedido${x["supplier"] ? " · " + s(x["supplier"]) : ""}`, valor: n(x["total"]) };
    case "aportes": return { descricao: `${x["tipo"] === "alavancagem" ? "Alavancagem" : "Investimento"} · ${s(x["origem"])}`, valor: n(x["valor"]) };
  }
}

const ROTULOS: Record<string, string> = {
  data: "data", produto: "produto", qtd: "quantidade", preco: "preço", custo: "custo", conta: "conta", forma: "forma de pagamento", categoria: "categoria",
  descricao: "descrição", tipo: "tipo", valor: "valor", cliente: "cliente", vencimento: "vencimento", pagamentos: "pagamentos", nome: "nome", inicial: "saldo inicial",
  minimo: "estoque mínimo", sku: "código", pessoa: "pessoa", juros: "juros", multaDia: "juros de atraso", quitado: "quitação", fornecedor: "fornecedor",
  pagoEm: "pagamento", dia: "dia do vencimento", ativo: "situação", fim: "término", inicio: "início", telefone: "telefone", email: "e-mail", documento: "documento",
  obs: "observação", faturamento: "faturamento", anuncios: "anúncios", operacao: "operação", status: "status", total: "total", conciliado: "conciliação", origem: "origem",
};

/** Which fields changed between two versions, in plain words ("estoque: 10 → 7"). */
export function camposAlterados(antes: Record<string, unknown>, depois: Record<string, unknown>, area?: Area): string {
  const mudou = [...new Set([...Object.keys(antes), ...Object.keys(depois)])].filter((k) => k !== "id" && !igual(antes[k], depois[k]));
  return mudou.map((k) => {
    const de = antes[k], para = depois[k];
    const rot = area === "estoque" && k === "qtd" ? "estoque" : (ROTULOS[k] ?? k);
    if (typeof de === "number" && typeof para === "number") return `${rot}: ${fmt(k, de)} → ${fmt(k, para)}`;
    if ((typeof de === "string" || de == null) && (typeof para === "string" || para == null) && s(de).length < 40 && s(para).length < 40) return `${rot}: ${s(de) || "—"} → ${s(para) || "—"}`;
    if (Array.isArray(de) && Array.isArray(para)) return `${rot}: ${de.length} → ${para.length}`;
    return rot;
  }).join("; ");
}
const fmt = (k: string, v: number) => (["preco", "custo", "valor", "inicial", "faturamento", "anuncios", "operacao", "total"].includes(k) ? brl(v) : v.toLocaleString("pt-BR"));

export type Mudanca = { acao: Acao; area: Area; item: ComId & Record<string, unknown>; detalhe?: string | undefined };

/** Turns a list diff into history entries; ids in `restaurados` are logged as restored instead of created. */
export function mudancasDaLista<T extends ComId>(area: Area, antes: T[], depois: T[], restaurados: Set<string> = new Set()): Mudanca[] {
  const { criados, editados, excluidos } = diferencas(antes, depois);
  const r = (x: T) => x as unknown as ComId & Record<string, unknown>;
  return [
    ...criados.map((x): Mudanca => ({ acao: restaurados.has(x.id) ? "restaurou" : "criou", area, item: r(x) })),
    ...editados.map(({ antes: a, depois: d }): Mudanca => ({ acao: "editou", area, item: r(d), detalhe: camposAlterados(r(a), r(d), area) })),
    ...excluidos.map((x): Mudanca => ({ acao: "excluiu", area, item: r(x) })),
  ];
}

export function registrar(hist: RegistroHistorico[], mudancas: Mudanca[], usuario: string, agora: string, id: () => string): RegistroHistorico[] {
  if (!mudancas.length) return hist;
  const novos = mudancas.map((m): RegistroHistorico => {
    const d = descreverItem(m.area, m.item);
    return { id: id(), quando: agora, usuario, acao: m.acao, area: m.area, itemId: m.item.id, descricao: d.descricao, valor: d.valor, detalhe: m.detalhe || undefined };
  });
  return [...novos, ...hist].slice(0, LIMITE_HISTORICO);
}

/** Deleted records go to the trash (one entry per record, newest first). */
export function paraLixeira(lixeira: ItemLixeira[], mudancas: Mudanca[], usuario: string, agora: string, id: () => string): ItemLixeira[] {
  // The same record never goes to the trash twice (e.g. a deletion seen again after a refresh).
  const ja = new Set(lixeira.map((x) => `${x.area}|${x.item.id}`));
  const excl = mudancas.filter((m) => m.acao === "excluiu" && !ja.has(`${m.area}|${m.item.id}`));
  if (!excl.length) return lixeira;
  const novos = excl.map((m): ItemLixeira => {
    const d = descreverItem(m.area, m.item);
    return { id: id(), area: m.area, item: m.item, descricao: d.descricao, valor: d.valor, excluidoEm: agora, usuario };
  });
  return [...novos, ...lixeira];
}

/** Items older than `dias` leave the trash for good. */
export function limparLixeira(lixeira: ItemLixeira[], agora: string, dias = DIAS_LIXEIRA) {
  const limite = new Date(new Date(agora).getTime() - dias * 86400000).toISOString();
  const r = lixeira.filter((x) => x.excluidoEm >= limite);
  return r.length === lixeira.length ? lixeira : r;
}

export function diasRestantes(item: ItemLixeira, agora: string, dias = DIAS_LIXEIRA) {
  const passados = (new Date(agora).getTime() - new Date(item.excluidoEm).getTime()) / 86400000;
  return Math.max(0, Math.ceil(dias - passados));
}

export function lerLista<T>(raw: string | null): T[] {
  try { const d: unknown = JSON.parse(raw ?? "[]"); return Array.isArray(d) ? (d as T[]) : []; } catch { return []; }
}
