/** Adds a stock purchase; unit cost becomes the weighted average of old and new units. */
export function entradaEstoque(p: { qtd: number; custo: number }, qtd: number, total: number) {
  const novaQtd = p.qtd + qtd;
  if (!(qtd > 0)) return { qtd: p.qtd, custo: p.custo };
  if (!(total > 0)) return { qtd: novaQtd, custo: p.custo };
  const base = Math.max(0, p.qtd);
  return { qtd: novaQtd, custo: (base * p.custo + total) / (base + qtd) };
}
