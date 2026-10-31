import { COMPRA } from "@/lib/financial-storage";

export type Cambio = { data: string; dolares: number; compra: number; venda: number; contaEntrada: string; contaRepasse: string; forma?: string | undefined };

/** One exchange operation = a "Dólar" sale (client pays) + a COMPRA payout (passed to the dollar seller).
 * COMPRA leaves the account but not the P&L, so only the spread counts as profit. */
export function criarCambio(c: Cambio, id: () => string) {
  const venda = { id: id(), data: c.data, produto: "Dólar (USD)", categoria: "Dólar", qtd: c.dolares, preco: c.venda, custo: c.compra, conta: c.contaEntrada, forma: c.forma };
  const despesa = { id: id(), data: c.data, descricao: `Repasse câmbio US$ ${c.dolares} × ${c.compra}`, tipo: COMPRA, valor: +(c.dolares * c.compra).toFixed(2), conta: c.contaRepasse, forma: c.forma };
  return { venda, despesa, spread: +(c.dolares * (c.venda - c.compra)).toFixed(2) };
}

/** Client paid the supplier directly: only the spread enters the chosen account; quantity and quotes are kept in obs. */
export function criarCambioDireto(c: { data: string; dolares: number; compra: number; venda: number; conta: string; forma?: string | undefined }, id: () => string) {
  const spread = +(c.dolares * (c.venda - c.compra)).toFixed(2);
  const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
  const venda = { id: id(), data: c.data, produto: "Dólar (USD)", categoria: "Dólar", qtd: c.dolares, preco: spread / c.dolares, custo: 0, conta: c.conta, forma: c.forma, bruto: +(c.dolares * c.venda).toFixed(2),
    obs: `Direto ao fornecedor: US$ ${fmt(c.dolares)} · compra ${fmt(c.compra)} · venda ${fmt(c.venda)}` };
  return { venda, spread };
}
