// Older records have no demo marker: never infer provenance from names or amounts.
export function carregarFinanceiro<Venda, Despesa>(raw: string | null): { vendas: Venda[]; despesas: Despesa[] } {
  return raw ? JSON.parse(raw) : { vendas: [], despesas: [] };
}