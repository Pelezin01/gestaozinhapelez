/** Builds every export sheet from the dashboard data (pure, so it can be tested). */
import { lerExtra } from "@/lib/marketing-metricas";
import type { Planilha } from "@/lib/exportar";
import type { LinhaDRE } from "@/lib/relatorios";
import { mesCurto } from "@/lib/formatar";

type V = { data: string; produto: string; categoria: string; qtd: number; preco: number; custo: number; conta?: string | undefined; forma?: string | undefined; cliente?: string | undefined; obs?: string | undefined };
type D = { data: string; descricao: string; tipo: string; valor: number; conta?: string | undefined; forma?: string | undefined };

export type DadosPlanilhas = {
  nomeConta: (id?: string) => string;
  vendas: V[]; despesas: D[];
  transf: { data: string; de: string; para: string; valor: number }[];
  saldos: { nome: string; tipo: string; inicial: number; entrou: number; saiu: number; saldo: number }[];
  receber: { cliente: string; descricao: string; vencimento: string; valor: number; pago: number; resta: number }[];
  pagar: { descricao: string; fornecedor?: string | undefined; tipo: string; vencimento: string; valor: number; pagoEm?: string | undefined; conta?: string | undefined }[];
  estoque: { produto: string; sku?: string | undefined; qtd: number; minimo?: number | undefined; custo: number; preco: number }[];
  emprestimos: { pessoa: string; valor: number; data: string; vencimento: string; juros: number; pago: number; resta: number; status: string }[];
  marketing: { data: string; produto: string; faturamento: number; anuncios: number; operacao: number; obs: string }[];
  pedidos: { order_date: string; supplier: string | null; status: string; total: number; delivery_date: string | null; notes: string | null }[];
  contatos: { nome: string; tipo: string; telefone?: string | undefined; email?: string | undefined; documento?: string | undefined; obs?: string | undefined }[];
  dre: LinhaDRE[];
};

const STATUS_PEDIDO: Record<string, string> = { pending: "Pendente", delivered: "Entregue", lost: "Perdido" };
const ord = <T extends { data: string }>(l: T[]) => [...l].sort((a, b) => b.data.localeCompare(a.data));

export function montarPlanilhas(d: DadosPlanilhas): Planilha[] {
  return [
    { nome: "Vendas e receitas", colunas: ["Data", "Produto/descrição", "Categoria", "Cliente", "Qtd", "Preço un.", "Custo un.", "Total", "Lucro", "Conta", "Forma"], moeda: [5, 6, 7, 8],
      linhas: ord(d.vendas).map((v) => [v.data, v.obs ? `${v.produto} · ${v.obs}` : v.produto, v.categoria, v.cliente ?? "", v.qtd, v.preco, v.custo, v.qtd * v.preco, v.qtd * (v.preco - v.custo), d.nomeConta(v.conta), v.forma ?? ""]) },
    { nome: "Despesas", colunas: ["Data", "Descrição", "Tipo", "Valor", "Conta", "Forma"], moeda: [3],
      linhas: ord(d.despesas).map((x) => [x.data, x.descricao, x.tipo, x.valor, d.nomeConta(x.conta), x.forma ?? ""]) },
    { nome: "Transferências", colunas: ["Data", "De", "Para", "Valor"], moeda: [3], linhas: ord(d.transf).map((t) => [t.data, d.nomeConta(t.de), d.nomeConta(t.para), t.valor]) },
    { nome: "Saldo das contas", colunas: ["Conta", "Tipo", "Saldo inicial", "Entrou", "Saiu", "Saldo atual"], moeda: [2, 3, 4, 5], linhas: d.saldos.map((s) => [s.nome, s.tipo, s.inicial, s.entrou, s.saiu, s.saldo]) },
    { nome: "Contas a receber", colunas: ["Vencimento", "Cliente", "Descrição", "Valor", "Pago", "Falta"], moeda: [3, 4, 5], linhas: d.receber.map((r) => [r.vencimento, r.cliente, r.descricao, r.valor, r.pago, r.resta]) },
    { nome: "Contas a pagar", colunas: ["Vencimento", "Descrição", "Fornecedor", "Categoria", "Valor", "Situação", "Pago em", "Conta"], moeda: [4],
      linhas: d.pagar.map((c) => [c.vencimento, c.descricao, c.fornecedor ?? "", c.tipo, c.valor, c.pagoEm ? "Paga" : "Em aberto", c.pagoEm ?? "", d.nomeConta(c.conta)]) },
    { nome: "Produtos", colunas: ["Produto", "Código", "Estoque", "Mínimo", "Custo un.", "Preço", "Valor em estoque (custo)"], moeda: [4, 5, 6],
      linhas: d.estoque.map((p) => [p.produto, p.sku ?? "", p.qtd, p.minimo ?? "", p.custo, p.preco, p.qtd * p.custo]) },
    { nome: "Empréstimos", colunas: ["Pessoa", "Valor", "Data", "Vencimento", "Juros % mês", "Pago", "Falta", "Status"], moeda: [1, 5, 6],
      linhas: d.emprestimos.map((e) => [e.pessoa, e.valor, e.data, e.vencimento, e.juros, e.pago, e.resta, e.status]) },
    { nome: "Marketing digital", colunas: ["Data", "Produto", "Faturamento", "Anúncios", "Operação", "Resultado", "Vendas", "Anúncios na moeda da conta", "Cotação", "Observação"], moeda: [2, 3, 4, 5],
      linhas: ord(d.marketing).map((m) => { const { texto, extra } = lerExtra(m.obs); return [m.data, m.produto, m.faturamento, m.anuncios, m.operacao, m.faturamento - m.anuncios - m.operacao, extra.vendas ?? "", extra.ads ?? "", extra.cot ?? "", texto]; }) },
    { nome: "Pedidos", colunas: ["Data", "Fornecedor", "Status", "Total", "Entrega", "Observação"], moeda: [3],
      linhas: [...d.pedidos].sort((a, b) => b.order_date.localeCompare(a.order_date)).map((p) => [p.order_date, p.supplier ?? "", STATUS_PEDIDO[p.status] ?? p.status, Number(p.total), p.delivery_date ?? "", p.notes ?? ""]) },
    { nome: "Clientes e fornecedores", colunas: ["Nome", "Tipo", "Telefone", "E-mail", "Documento", "Observação"], linhas: d.contatos.map((c) => [c.nome, c.tipo, c.telefone ?? "", c.email ?? "", c.documento ?? "", c.obs ?? ""]) },
    { nome: "DRE mensal", colunas: ["Mês", "Receita", "Custo dos produtos", "Lucro bruto", "Despesas", "Lucro líquido", "Margem %"], moeda: [1, 2, 3, 4, 5],
      linhas: d.dre.map((l) => [mesCurto(l.mes), l.receita, l.cmv, l.bruto, l.despesas, l.liquido, l.margem === null ? null : Math.round(l.margem * 1000) / 10]) },
  ];
}
