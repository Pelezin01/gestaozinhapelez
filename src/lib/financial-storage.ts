export const LIMPEZA_EXEMPLOS = "painel-exemplos-removidos-v1";
const produtosConfirmados = new Set(["Venda de Dólar (USD)", "Curso Online", "E-book", "Fone Bluetooth", "Smartwatch", "Consultoria"]);
const despesasConfirmadas = new Set(["Anúncios", "Aluguel escritório", "Softwares", "Impostos (Simples)"]);

// The owner confirmed all original examples; account-tagged records are not seeds.
export function carregarFinanceiro<Venda extends { produto: string; conta?: string | undefined }, Despesa extends { descricao: string; conta?: string | undefined }>(raw: string | null, limparExemplos = false): { vendas: Venda[]; despesas: Despesa[] } {
  const dados: { vendas: Venda[]; despesas: Despesa[] } = raw ? JSON.parse(raw) : { vendas: [], despesas: [] };
  if (!limparExemplos) return dados;
  return {
    vendas: dados.vendas.filter((v) => v.conta || !produtosConfirmados.has(v.produto)),
    despesas: dados.despesas.filter((d) => d.conta || !despesasConfirmadas.has(d.descricao)),
  };
}

export function limparEstoqueExemplo<T extends { produto: string; custo: number; preco: number }>(itens: T[]): T[] {
  return itens.filter((i) => !(i.produto === "Fone Bluetooth" && i.custo === 92 && i.preco === 189) && !(i.produto === "Smartwatch" && i.custo === 210 && i.preco === 349));
}
export const COMPRA = "Compra de mercadoria (estoque/dólar)";
export const RECLASSIFICA_COMPRAS = "painel-compras-reclassificadas-v1";
const ehCompraAntiga = (descricao: string) => /compra\s+de\s+d[oó]lar|devolu[cç][aã]o/i.test(descricao);

/** Old purchase/return expenses duplicated the product cost already counted at sale; mark them as purchases. */
export function reclassificarCompras<D extends { descricao: string; tipo: string }>(despesas: D[]): D[] {
  return despesas.map((d) => (d.tipo !== COMPRA && ehCompraAntiga(d.descricao) ? { ...d, tipo: COMPRA } : d));
}
