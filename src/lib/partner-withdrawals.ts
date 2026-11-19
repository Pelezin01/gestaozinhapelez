/**
 * Money partners take out of the company.
 * - Pró-labore: the partner's pay for working in the business. Leaves the account AND is an expense.
 * - Distribuição de lucros: the partner takes part of the profit. Leaves the account but is NOT an
 *   expense: it is what was done with the profit, so it never lowers net profit.
 */
export const PRO_LABORE = "pro labore";
export const DISTRIBUICAO = "distribuição de lucros";
export type TipoRetirada = "prolabore" | "distribuicao";

export type Despesa = {
  id: string;
  data: string;
  descricao: string;
  tipo: string;
  valor: number;
  conta?: string | undefined;
  forma?: string | undefined;
  /** Amount in the account's own currency when paid from a foreign account (valor stays in reais for the P&L). */
  valorMoeda?: number | undefined;
  /** Expense that moves no account (an exchange fee: the transfer already moved the money). */
  semMovimento?: boolean | undefined;
};

const ROTULO: Record<TipoRetirada, string> = { prolabore: PRO_LABORE, distribuicao: DISTRIBUICAO };

/** Both kinds of partner withdrawal. */
export const ehRetirada = (d: { tipo: string }) => d.tipo === PRO_LABORE || d.tipo === DISTRIBUICAO;
export const tipoDaRetirada = (d: { tipo: string }): TipoRetirada => (d.tipo === DISTRIBUICAO ? "distribuicao" : "prolabore");
/** The partner's name, taken from "pro labore · Ana" / "distribuição de lucros · Ana". */
export const socioDe = (d: { descricao: string }) => d.descricao.replace(/^(pro labore|distribuição de lucros)\s*·\s*/i, "");

export function criarRetirada(dados: { id: string; data: string; socio: string; valor: number; conta: string; tipo?: TipoRetirada }): Despesa {
  if (!dados.socio.trim() || !dados.conta || !dados.data || !Number.isFinite(dados.valor) || dados.valor <= 0) {
    throw new Error("Informe o sócio, a conta, a data e um valor maior que zero.");
  }
  const rotulo = ROTULO[dados.tipo ?? "prolabore"];
  return { id: dados.id, data: dados.data, descricao: `${rotulo} · ${dados.socio.trim()}`, tipo: rotulo, valor: dados.valor, conta: dados.conta };
}

/** Reclassifies a withdrawal (pró-labore ⇄ distribuição); amount, date and account stay the same. */
export function trocarTipoRetirada(d: Despesa, para: TipoRetirada): Despesa {
  const rotulo = ROTULO[para];
  return { ...d, tipo: rotulo, descricao: `${rotulo} · ${socioDe(d)}` };
}

export function movimentoDespesa(despesa: Despesa, conta: string) {
  return { id: "d" + despesa.id, conta, data: despesa.data, nome: despesa.descricao, valor: -despesa.valor };
}
