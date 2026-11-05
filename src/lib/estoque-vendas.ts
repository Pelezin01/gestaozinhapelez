/**
 * Stock follows sales: a sale takes units out of the product with the same name, and deleting or
 * editing the sale gives them back. Each sale remembers exactly what it took (`baixa`), so it returns
 * that amount even when the stock had hit zero. Older sales without `baixa` fall back to the same
 * name rule the sale used when it was created.
 */
export type Baixa = { produtoId: string; qtd: number };
/** Marks a sale that did not touch the stock (no product with that name, or created outside the sale form). */
export const SEM_BAIXA: Baixa = { produtoId: "", qtd: 0 };
type Prod = { id: string; produto: string; qtd: number };
type VendaComBaixa = { produto: string; qtd: number; baixa?: Baixa | undefined };

const doProduto = <E extends Prod>(estoque: E[], nome: string) => estoque.find((e) => e.produto === nome);

/** Takes units out for a sale (never below zero, as before). Returns the new stock and what was taken. */
export function baixarEstoque<E extends Prod>(estoque: E[], produto: string, qtd: number): { estoque: E[]; baixa: Baixa | undefined } {
  const p = doProduto(estoque, produto);
  if (!p || !(qtd > 0)) return { estoque, baixa: undefined };
  const depois = Math.max(0, p.qtd - qtd);
  const tirado = Math.max(0, p.qtd - depois);
  return { estoque: estoque.map((e) => (e.id === p.id ? { ...e, qtd: depois } : e)), baixa: { produtoId: p.id, qtd: tirado } };
}

/** Gives back what a sale took. Returns the new stock and how many units went back (0 when none). */
export function devolverEstoque<E extends Prod>(estoque: E[], venda: VendaComBaixa): { estoque: E[]; devolvido: number; produto?: string | undefined } {
  const alvo = venda.baixa ? estoque.find((e) => e.id === venda.baixa!.produtoId) : doProduto(estoque, venda.produto);
  const qtd = venda.baixa ? venda.baixa.qtd : venda.qtd;
  if (!alvo || !(qtd > 0)) return { estoque, devolvido: 0 };
  return { estoque: estoque.map((e) => (e.id === alvo.id ? { ...e, qtd: e.qtd + qtd } : e)), devolvido: qtd, produto: alvo.produto };
}

/** Editing a sale: return what the old version took, then take for the new version. */
export function ajustarEdicao<E extends Prod, V extends VendaComBaixa>(estoque: E[], antes: V, depois: V): { estoque: E[]; venda: V } {
  const volta = devolverEstoque(estoque, antes);
  const sai = baixarEstoque(volta.estoque, depois.produto, depois.qtd);
  return { estoque: sai.estoque, venda: { ...depois, baixa: sai.baixa ?? SEM_BAIXA } };
}

/**
 * A sale coming back from the trash takes its units again, mirroring what deleting it gave back:
 * sales marked SEM_BAIXA never touch the stock; the others take by product name.
 */
export function baixarAoRestaurar<E extends Prod, V extends VendaComBaixa>(estoque: E[], venda: V): { estoque: E[]; venda: V } {
  if (venda.baixa && venda.baixa.qtd === 0) return { estoque, venda };
  const r = baixarEstoque(estoque, venda.produto, venda.qtd);
  return { estoque: r.estoque, venda: { ...venda, baixa: r.baixa ?? SEM_BAIXA } };
}
