// Baixa automática de estoque para pedidos entregues.
// Mantém um registro do que já foi descontado por pedido+produto, para que
// recarregar, editar ou reabrir a aba nunca desconte duas vezes.

export type Aplicado = Record<string, number>; // chave: `${orderId}|${produto}`
type Item = { product_id: string | null; product_name: string; delivered_quantity: number };
type Pedido = { id: string; status: string; purchase_order_items?: Item[] };
type Est = { id: string; produto: string; qtd: number };

export function reconciliarEstoque<E extends Est>(pedidos: Pedido[], estoque: E[], aplicado: Aplicado) {
  const alvo: Aplicado = {};
  for (const p of pedidos) {
    if (p.status !== "delivered") continue;
    for (const it of p.purchase_order_items ?? []) {
      const prod = estoque.find((e) => e.id === it.product_id) ?? estoque.find((e) => e.produto.trim().toLowerCase() === it.product_name.trim().toLowerCase());
      if (!prod) continue;
      const k = `${p.id}|${prod.id}`;
      alvo[k] = (alvo[k] ?? 0) + (Number(it.delivered_quantity) || 0);
    }
  }
  const delta: Record<string, number> = {};
  for (const k of new Set([...Object.keys(alvo), ...Object.keys(aplicado)])) {
    const d = (alvo[k] ?? 0) - (aplicado[k] ?? 0);
    if (d) { const pid = k.split("|")[1] ?? ""; delta[pid] = (delta[pid] ?? 0) + d; }
  }
  if (!Object.keys(delta).length) return null;
  return { estoque: estoque.map((e) => { const d = delta[e.id]; return d ? { ...e, qtd: e.qtd - d } : e; }), aplicado: alvo };
}
