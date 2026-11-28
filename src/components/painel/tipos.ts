import { COMPRA } from "@/lib/financial-storage";
import { DISTRIBUICAO, PRO_LABORE } from "@/lib/partner-withdrawals";
import { TAXA_CAMBIO, TAXA_SAQUE, TIPO_PLATAFORMA } from "@/lib/account-balances";
import type { Baixa } from "@/lib/estoque-vendas";
import type { Moeda } from "@/lib/account-balances";

export type Categoria = string;
export type Mkt = { id: string; data: string; produto: string; faturamento: number; anuncios: number; operacao: number; obs: string; conta: string };
/** `inicial` is in the account's currency; `cotacao` (reais per unit) is the typed rate of a foreign account. */
export type Conta = { id: string; nome: string; tipo: string; inicial: number; moeda?: Moeda | undefined; cotacao?: number | undefined; inicioEm?: string | undefined };
/** `valor` leaves `de` in its currency; `valorDestino` is what reached `para` when the currencies differ. */
export type Transf = { id: string; data: string; de: string; para: string; valor: number; valorDestino?: number | undefined;
  /** Agreed rate (reais per unit); the shortfall of what arrived is a "Taxa de câmbio" expense. */
  cotacao?: number | undefined };
export type Cats = { receitas: string[]; despesas: string[] };
export type Venda = { id: string; data: string; produto: string; categoria: Categoria; qtd: number; preco: number; custo: number; conta?: string | undefined; forma?: string | undefined; obs?: string | undefined; bruto?: number | undefined; cliente?: string | undefined;
  /** Amount in the account's own currency when the sale went to a foreign account (valor stays in reais). */
  valorMoeda?: number | undefined;
  /** Units this sale took from the stock, so deleting or editing it gives them back. */
  baixa?: Baixa | undefined };
export type Estoque = { id: string; produto: string; qtd: number; custo: number; preco: number; minimo?: number | undefined; sku?: string | undefined };
export type Pagamento = { id: string; data: string; valor: number; conta?: string | undefined; forma?: string | undefined };
export type Receber = {
  id: string; cliente: string; descricao: string; valor: number; vencimento: string; pagamentos: Pagamento[]; conta?: string | undefined; forma?: string | undefined;
  venda?: { produto: string; categoria: Categoria; qtd: number; preco: number; custo: number };
  /** Units the credit sale took from the stock. */
  baixa?: Baixa | undefined;
};

export const pagoDe = (r: Receber) => r.pagamentos.reduce((s, p) => s + p.valor, 0);
export const restaDe = (r: Receber) => Math.max(0, r.valor - pagoDe(r));

export const TIPOS_CONTA = ["Banco", "Caixa", "Carteira Digital", "Corretora", TIPO_PLATAFORMA, "Outro"];
export const CATS: Categoria[] = ["Dólar", "Físico", "Digital", "Serviço", "Marketing Digital"];
// System categories used by automatic launches; they cannot be removed.
export const CATS_FIXAS = ["Marketing Digital"];
export const TIPOS_FIXOS = [COMPRA, PRO_LABORE, DISTRIBUICAO, "Anúncios (MKT)", "Operação (MKT)", TAXA_CAMBIO, TAXA_SAQUE];
export const TIPOS = [COMPRA, "Anúncios (MKT)", "Operação (MKT)", "Marketing", "Aluguel", "Salários", PRO_LABORE, "Ferramentas", "Impostos", "Frete", TAXA_SAQUE, "Outros"];

export const KEY = "painel-financeiro-v1";
export const KEY2 = "painel-estoque-receber-v1";
export const KEY3 = "painel-marketing-v1";
export const KEY4 = "painel-contas-v1";
export const KEY5 = "painel-categorias-v1";

export const inp2 = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
