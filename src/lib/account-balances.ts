import { movimentoDespesa } from "@/lib/partner-withdrawals";

export type Moeda = "BRL" | "USD" | "EUR";
export const MOEDAS: { id: Moeda; nome: string; simbolo: string }[] = [
  { id: "BRL", nome: "Real", simbolo: "R$" },
  { id: "USD", nome: "Dólar", simbolo: "US$" },
  { id: "EUR", nome: "Euro", simbolo: "€" },
];

/** `inicial` is in the account's own currency; `cotacao` = reais per 1 unit of it (foreign accounts only). */
export type ContaLike = { id: string; nome: string; tipo: string; inicial: number; moeda?: Moeda | undefined; cotacao?: number | undefined;
  /** Date the opening balance refers to: bank statement lines before it are already inside it. */
  inicioEm?: string | undefined };
/** `valor` is in the account's own currency; `brl` is the same money in reais (missing = same as valor). */
export type Movimento = { id: string; conta: string; data: string; nome: string; valor: number; brl?: number | undefined };
type VendaLike = { id: string; data: string; produto: string; qtd: number; preco: number; conta?: string | undefined; valorMoeda?: number | undefined };
type DespesaLike = { id: string; data: string; descricao: string; tipo: string; valor: number; conta?: string | undefined; valorMoeda?: number | undefined; semMovimento?: boolean | undefined };
/** `valor` leaves `de` in its currency; `valorDestino` (when set) is what reached `para`, in its currency.
 * `cotacao` (reais per unit) is the agreed rate: whatever arrived short of it was a fee. */
type TransfLike = { id: string; data: string; de: string; para: string; valor: number; valorDestino?: number | undefined; cotacao?: number | undefined };

export const TAXA_CAMBIO = "Taxa de câmbio";
type ReceberLike = { id: string; valor: number; pagamentos: { valor: number }[]; conta?: string | undefined };

export const moedaDe = (c?: { moeda?: Moeda | undefined } | undefined): Moeda => c?.moeda ?? "BRL";
export const ehEstrangeira = (c?: { moeda?: Moeda | undefined } | undefined) => moedaDe(c) !== "BRL";
export const simboloDe = (m: Moeda) => MOEDAS.find((x) => x.id === m)?.simbolo ?? m;
/** Reais per unit of the account's currency (1 for BRL; 1 as a last resort when no rate is known). */
export const cotacaoOuUm = (c?: ContaLike | undefined) => (ehEstrangeira(c) ? (c?.cotacao ?? 1) : 1);
export const emReais = (m: Movimento) => m.brl ?? m.valor;

/** Resolve which account a launch belongs to: untagged/old entries fall into the first account. */
export const contaDaLista = (contas: ContaLike[], c?: string | undefined) =>
  c && contas.some((x) => x.id === c) ? c : (contas[0]?.id ?? "");

export const restaDeConta = (r: ReceberLike) =>
  Math.max(0, r.valor - r.pagamentos.reduce((s, p) => s + p.valor, 0));

/** Fee in reais of a transfer between reais and another currency: agreed amount minus what actually arrived. */
export function taxaDaTransferencia(t: TransfLike, contas: ContaLike[] | Map<string, ContaLike>): number {
  if (!t.cotacao || !t.valorDestino) return 0;
  const porId = contas instanceof Map ? contas : new Map(contas.map((c) => [c.id, c]));
  const origem = porId.get(t.de), destino = porId.get(t.para);
  if (!origem || !destino) return 0;
  let taxa = 0;
  if (!ehEstrangeira(origem) && ehEstrangeira(destino)) taxa = t.valor - t.valorDestino * t.cotacao;
  else if (ehEstrangeira(origem) && !ehEstrangeira(destino)) taxa = t.valor * t.cotacao - t.valorDestino;
  return taxa > 0.004 ? Math.round(taxa * 100) / 100 : 0;
}

/** Each exchange fee becomes an expense for the P&L; it moves no account (the transfer already did). */
export function despesasDeTaxas(transf: TransfLike[], contas: ContaLike[]) {
  const porId = new Map(contas.map((c) => [c.id, c]));
  return transf.flatMap((t) => {
    const valor = taxaDaTransferencia(t, porId);
    if (!valor) return [];
    const nome = (id: string) => porId.get(id)?.nome ?? "conta removida";
    return [{ id: "tx" + t.id, data: t.data, descricao: `Taxa de câmbio · ${nome(t.de)} → ${nome(t.para)}`, tipo: TAXA_CAMBIO, valor, conta: t.de, semMovimento: true as const }];
  });
}

/** Rate of the latest transfer between a foreign account and a real (BRL) account, in reais per unit. */
export function cotacaoDasTransferencias(conta: ContaLike, contas: ContaLike[], transf: TransfLike[]): { cotacao: number; data: string } | undefined {
  const porId = new Map(contas.map((c) => [c.id, c]));
  let melhor: { cotacao: number; data: string } | undefined;
  for (const t of transf) {
    if (!(t.valor > 0 && t.valorDestino && t.valorDestino > 0)) continue;
    const saiu = t.de === conta.id && porId.has(t.para) && !ehEstrangeira(porId.get(t.para));
    const entrou = t.para === conta.id && porId.has(t.de) && !ehEstrangeira(porId.get(t.de));
    if (!saiu && !entrou) continue;
    // The agreed rate when the transfer kept one (fee apart); otherwise the effective rate.
    const cotacao = t.cotacao ?? (saiu ? t.valorDestino / t.valor : t.valor / t.valorDestino);
    if (!melhor || t.data >= melhor.data) melhor = { cotacao, data: t.data };
  }
  return melhor;
}

/** Foreign accounts take the rate of their latest transfer with a BRL account; the typed rate is the fallback. */
export function comCotacoes<C extends ContaLike>(contas: C[], transf: TransfLike[]): C[] {
  return contas.map((c) => {
    if (!ehEstrangeira(c)) return c;
    const t = cotacaoDasTransferencias(c, contas, transf);
    return t ? { ...c, cotacao: t.cotacao } : c;
  });
}

/** Launches typed in reais (loans…) land in a foreign account converted by its rate. */
export function emMoedaDaConta(contas: ContaLike[], movs: Movimento[]): Movimento[] {
  const porId = new Map(contas.map((c) => [c.id, c]));
  return movs.map((m) => {
    const c = porId.get(m.conta);
    return ehEstrangeira(c) ? { ...m, brl: m.valor, valor: m.valor / cotacaoOuUm(c) } : m;
  });
}

/** Every money movement that changes an account balance: sales in, expenses out, transfers both ways.
 * Each movement is in its account's currency, with its value in reais alongside. */
export function movimentosDeContas(dados: { contas: ContaLike[]; vendas: VendaLike[]; despesas: DespesaLike[]; transf: TransfLike[] }): Movimento[] {
  const { vendas, despesas, transf } = dados;
  const contas = comCotacoes(dados.contas, transf);
  const porId = new Map(contas.map((c) => [c.id, c]));
  const de = (c?: string | undefined) => contaDaLista(contas, c);
  // Sales and expenses are recorded in reais; on a foreign account the amount actually paid there wins.
  const naMoeda = (conta: string, brl: number, proprio?: number | undefined) => {
    const c = porId.get(conta);
    return ehEstrangeira(c) ? { valor: proprio ?? brl / cotacaoOuUm(c), brl } : { valor: brl };
  };
  return [
    ...vendas.map((v) => {
      const conta = de(v.conta);
      return { id: "v" + v.id, conta, data: v.data, nome: v.produto, ...naMoeda(conta, v.qtd * v.preco, v.valorMoeda) };
    }),
    ...despesas.filter((d) => !d.semMovimento).map((d) => {
      const m = movimentoDespesa(d, de(d.conta));
      return { ...m, ...naMoeda(m.conta, m.valor, d.valorMoeda === undefined ? undefined : -d.valorMoeda) };
    }),
    ...transf.flatMap((t) => {
      const origem = porId.get(t.de), destino = porId.get(t.para);
      const recebido = t.valorDestino ?? t.valor;
      // The value in reais comes from whichever side is in reais, so both legs cancel out in the total,
      // except for an exchange fee, which leaves the total (and is an expense).
      const taxa = taxaDaTransferencia(t, porId);
      const enviado = !ehEstrangeira(origem) ? t.valor : !ehEstrangeira(destino) ? recebido + taxa : t.valor * cotacaoOuUm(origem);
      return [
        { id: t.id + "s", conta: t.de, data: t.data, nome: "Transferência enviada", valor: -t.valor, brl: -enviado },
        { id: t.id + "e", conta: t.para, data: t.data, nome: "Transferência recebida", valor: recebido, brl: enviado - taxa },
      ];
    }),
  ].sort((a, b) => b.data.localeCompare(a.data));
}

export type ResumoConta = {
  conta: ContaLike;
  movimentos: Movimento[];
  /** In the account's own currency. */
  entrou: number;
  saiu: number;
  saldo: number;
  /** Balance converted to reais by the account's rate. */
  saldoBRL: number;
  /** Open receivables, always in reais. */
  pendente: number;
  nPendentes: number;
};

export function resumoDeContas(contas: ContaLike[], movs: Movimento[], receber: ReceberLike[]): ResumoConta[] {
  return contas.map((conta) => {
    const m = movs.filter((x) => x.conta === conta.id);
    const entrou = m.filter((x) => x.valor > 0).reduce((s, x) => s + x.valor, 0);
    const saiu = -m.filter((x) => x.valor < 0).reduce((s, x) => s + x.valor, 0);
    const pend = receber.filter((r) => restaDeConta(r) > 0 && contaDaLista(contas, r.conta) === conta.id);
    const saldo = conta.inicial + entrou - saiu;
    return {
      conta,
      movimentos: m,
      entrou,
      saiu,
      saldo,
      saldoBRL: saldo * cotacaoOuUm(conta),
      pendente: pend.reduce((s, r) => s + restaDeConta(r), 0),
      nPendentes: pend.length,
    };
  });
}

/** Money actually sitting in the accounts, all-time, in reais (foreign accounts converted by their rate). */
export const saldoTotal = (resumo: ResumoConta[]) => resumo.reduce((s, r) => s + r.saldoBRL, 0);

/** Account type for money still held by a sales platform (PerfectPay, Kiwify, Hotmart…) until it is withdrawn. */
export const TIPO_PLATAFORMA = "Plataforma de vendas";
export const TAXA_SAQUE = "Taxa de saque";
export const ehPlataforma = (c?: { tipo: string } | undefined) => c?.tipo === TIPO_PLATAFORMA;
/** Total in reais split into money already available (banks, cash…) and money still in sales platforms. */
export function saldoPorDisponibilidade(resumo: ResumoConta[]) {
  let disponivel = 0, naPlataforma = 0;
  for (const r of resumo) { if (ehPlataforma(r.conta)) naPlataforma += r.saldoBRL; else disponivel += r.saldoBRL; }
  return { disponivel, naPlataforma };
}
/** A withdrawal from a platform: the transfer of what reached the bank plus the platform's fee as an expense
 * taken from the platform account, so the platform balance drops by the whole amount withdrawn. */
export function criarSaque(d: { id: string; data: string; de: string; para: string; valor: number; taxa?: number | undefined; nomePlataforma: string }) {
  const taxa = Math.round((d.taxa ?? 0) * 100) / 100;
  if (!(d.valor > 0)) throw new Error("Informe o valor sacado.");
  if (taxa < 0 || taxa >= d.valor) throw new Error("A taxa precisa ser menor que o valor sacado.");
  if (d.de === d.para) throw new Error("Escolha uma conta de destino diferente da plataforma.");
  const transf = { id: d.id, data: d.data, de: d.de, para: d.para, valor: Math.round((d.valor - taxa) * 100) / 100 };
  const despesa = taxa > 0 ? { id: "sq" + d.id, data: d.data, descricao: `${TAXA_SAQUE} · ${d.nomePlataforma}`, tipo: TAXA_SAQUE, valor: taxa, conta: d.de } : undefined;
  return { transf, despesa };
}
