export type MovVenda = { id: string; data: string; produto: string; qtd: number; preco: number; custo: number; obs?: string | undefined; bruto?: number | undefined };
export type MovDespesa = { id: string; data: string; descricao: string; tipo: string; valor: number };
export type Mov = { id: string; data: string; descricao: string; tipo: "venda" | "direto" | "despesa"; volume: number; lucro: number; foraDaConta: number };

const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

/** Gross amount the client paid; for direct exchange it never passed through the account. */
export function volumeDe(v: MovVenda): number {
  if (v.bruto) return v.bruto;
  const m = v.obs?.match(/US\$ ([\d.,]+) · compra [\d.,]+ · venda ([\d.,]+)/);
  if (m) return +(num(m[1]!) * num(m[2]!)).toFixed(2);
  return v.qtd * v.preco;
}

/** Every operation with its full traded volume; profit sums to the Painel net profit. */
export function movimentacoes(vendas: MovVenda[], despesas: MovDespesa[]): Mov[] {
  const vs = vendas.map((v): Mov => {
    const volume = volumeDe(v), naConta = v.qtd * v.preco;
    const direto = Math.abs(volume - naConta) > 0.005;
    return { id: v.id, data: v.data, descricao: v.obs ? `${v.produto} · ${v.obs}` : `${v.produto} ×${v.qtd}`, tipo: direto ? "direto" : "venda", volume, lucro: v.qtd * (v.preco - v.custo), foraDaConta: direto ? volume - naConta : 0 };
  });
  const ds = despesas.map((d): Mov => ({ id: d.id, data: d.data, descricao: `${d.descricao} (${d.tipo})`, tipo: "despesa", volume: d.valor, lucro: -d.valor, foraDaConta: 0 }));
  return [...vs, ...ds].sort((a, b) => b.data.localeCompare(a.data));
}

export function totaisMov(ms: Mov[]) {
  const vendido = ms.filter((m) => m.tipo !== "despesa").reduce((s, m) => s + m.volume, 0);
  const despesas = ms.filter((m) => m.tipo === "despesa").reduce((s, m) => s + m.volume, 0);
  return { vendido, despesas, total: vendido + despesas, foraDaConta: ms.reduce((s, m) => s + m.foraDaConta, 0), lucro: ms.reduce((s, m) => s + m.lucro, 0) };
}
