import { movimentoDespesa } from "@/lib/partner-withdrawals";

export type ContaLike = { id: string; nome: string; tipo: string; inicial: number };
export type Movimento = { id: string; conta: string; data: string; nome: string; valor: number };
type VendaLike = { id: string; data: string; produto: string; qtd: number; preco: number; conta?: string | undefined };
type DespesaLike = { id: string; data: string; descricao: string; tipo: string; valor: number; conta?: string | undefined };
type TransfLike = { id: string; data: string; de: string; para: string; valor: number };
type ReceberLike = { id: string; valor: number; pagamentos: { valor: number }[]; conta?: string | undefined };

/** Resolve which account a launch belongs to: untagged/old entries fall into the first account. */
export const contaDaLista = (contas: ContaLike[], c?: string | undefined) =>
  c && contas.some((x) => x.id === c) ? c : (contas[0]?.id ?? "");

export const restaDeConta = (r: ReceberLike) =>
  Math.max(0, r.valor - r.pagamentos.reduce((s, p) => s + p.valor, 0));

/** Every money movement that changes an account balance: sales in, expenses out, transfers both ways. */
export function movimentosDeContas(dados: { contas: ContaLike[]; vendas: VendaLike[]; despesas: DespesaLike[]; transf: TransfLike[] }): Movimento[] {
  const { contas, vendas, despesas, transf } = dados;
  const de = (c?: string | undefined) => contaDaLista(contas, c);
  return [
    ...vendas.map((v) => ({ id: "v" + v.id, conta: de(v.conta), data: v.data, nome: v.produto, valor: v.qtd * v.preco })),
    ...despesas.map((d) => movimentoDespesa(d, de(d.conta))),
    ...transf.flatMap((t) => [
      { id: t.id + "s", conta: t.de, data: t.data, nome: "Transferência enviada", valor: -t.valor },
      { id: t.id + "e", conta: t.para, data: t.data, nome: "Transferência recebida", valor: t.valor },
    ]),
  ].sort((a, b) => b.data.localeCompare(a.data));
}

export type ResumoConta = {
  conta: ContaLike;
  movimentos: Movimento[];
  entrou: number;
  saiu: number;
  saldo: number;
  pendente: number;
  nPendentes: number;
};

export function resumoDeContas(contas: ContaLike[], movs: Movimento[], receber: ReceberLike[]): ResumoConta[] {
  return contas.map((conta) => {
    const m = movs.filter((x) => x.conta === conta.id);
    const entrou = m.filter((x) => x.valor > 0).reduce((s, x) => s + x.valor, 0);
    const saiu = -m.filter((x) => x.valor < 0).reduce((s, x) => s + x.valor, 0);
    const pend = receber.filter((r) => restaDeConta(r) > 0 && contaDaLista(contas, r.conta) === conta.id);
    return {
      conta,
      movimentos: m,
      entrou,
      saiu,
      saldo: conta.inicial + entrou - saiu,
      pendente: pend.reduce((s, r) => s + restaDeConta(r), 0),
      nPendentes: pend.length,
    };
  });
}

/** Money actually sitting in the accounts, all-time (initial balance + what came in - what went out). */
export const saldoTotal = (resumo: ResumoConta[]) => resumo.reduce((s, r) => s + r.saldo, 0);
