export type MovVenda = { id: string; data: string; produto: string; categoria?: string | undefined; qtd: number; preco: number; custo: number; obs?: string | undefined; bruto?: number | undefined };
export type MovDespesa = { id: string; data: string; descricao: string; tipo: string; valor: number };
export type Operacao = "venda" | "cambio" | "despesa";
export type Mov = { id: string; data: string; descricao: string; tipo: "venda" | "direto" | "despesa"; operacao: Operacao; volume: number; lucro: number; foraDaConta: number };

const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));
const CAMBIO = /d[oó]lar|usd|c[aâ]mbio/i;

export const ROTULO_OPERACAO: Record<Operacao, string> = { venda: "Venda", cambio: "Operação de câmbio", despesa: "Despesa" };

/** Dollar trades are their own operation: the account only ever keeps the spread. */
export function operacaoDe(v: MovVenda): Operacao {
  return CAMBIO.test(`${v.produto} ${v.categoria ?? ""} ${v.obs ?? ""}`) ? "cambio" : "venda";
}

/** Gross amount the client paid; for direct exchange it never passed through the account. */
export function volumeDe(v: MovVenda): number {
  if (v.bruto) return v.bruto;
  const m = v.obs?.match(/US\$ ([\d.,]+) · compra [\d.,]+ · venda ([\d.,]+)/);
  if (m) return +(num(m[1]!) * num(m[2]!)).toFixed(2);
  return v.qtd * v.preco;
}

/** Profit over the volume traded; expenses have no margin of their own. */
export function margemDe(m: Mov): number | null {
  return m.operacao === "despesa" || m.volume <= 0 ? null : m.lucro / m.volume;
}

/** Every operation with its full traded volume; profit sums to the Painel net profit. */
export function movimentacoes(vendas: MovVenda[], despesas: MovDespesa[]): Mov[] {
  const vs = vendas.map((v): Mov => {
    const volume = volumeDe(v), naConta = v.qtd * v.preco;
    const direto = Math.abs(volume - naConta) > 0.005;
    return { id: v.id, data: v.data, descricao: v.obs ? `${v.produto} · ${v.obs}` : `${v.produto} ×${v.qtd}`, tipo: direto ? "direto" : "venda", operacao: operacaoDe(v), volume, lucro: v.qtd * (v.preco - v.custo), foraDaConta: direto ? volume - naConta : 0 };
  });
  const ds = despesas.map((d): Mov => ({ id: d.id, data: d.data, descricao: `${d.descricao} (${d.tipo})`, tipo: "despesa", operacao: "despesa", volume: d.valor, lucro: -d.valor, foraDaConta: 0 }));
  return [...vs, ...ds].sort((a, b) => b.data.localeCompare(a.data));
}

export function totaisMov(ms: Mov[]) {
  const vendido = ms.filter((m) => m.tipo !== "despesa").reduce((s, m) => s + m.volume, 0);
  const despesas = ms.filter((m) => m.tipo === "despesa").reduce((s, m) => s + m.volume, 0);
  const lucro = ms.reduce((s, m) => s + m.lucro, 0);
  return { vendido, despesas, total: vendido + despesas, foraDaConta: ms.reduce((s, m) => s + m.foraDaConta, 0), lucro, margem: vendido > 0 ? lucro / vendido : null };
}

/** One line per day: sold, spent, profit and margin (the daily marketing rows no longer flood the list). */
export function resumoPorDia(ms: Mov[]) {
  const dias = new Map<string, { data: string; n: number; vendido: number; despesas: number; lucro: number }>();
  for (const m of ms) {
    const d = dias.get(m.data) ?? { data: m.data, n: 0, vendido: 0, despesas: 0, lucro: 0 };
    d.n++; d.lucro += m.lucro;
    if (m.tipo === "despesa") d.despesas += m.volume; else d.vendido += m.volume;
    dias.set(m.data, d);
  }
  return [...dias.values()].map((d) => ({ ...d, margem: d.vendido > 0 ? d.lucro / d.vendido : null })).sort((a, b) => b.data.localeCompare(a.data));
}
