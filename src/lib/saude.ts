/**
 * Company health (saúde da empresa): cash, profit and working capital in one place.
 * Everything is derived from the same lists the Painel uses, so numbers always agree.
 */
import { COMPRA } from "@/lib/financial-storage";
import { DISTRIBUICAO, ehRetirada } from "@/lib/partner-withdrawals";
import { r2, somarDias, somarMeses, ultimoDiaDoMes } from "@/lib/formatar";
import { dreDoMes, type DespesaR, type VendaR } from "@/lib/relatorios";

export const LIMITES_KEY = "painel-limites-v1";

export type Movimento = { id: string; conta: string; data: string; nome: string; valor: number };
export type Limites = { caixaMinimo?: number | undefined; diasCaixa: number; margemMinima: number; prazoReceberMax: number; diasEstoqueMax: number };
export const LIMITES_PADRAO: Limites = { diasCaixa: 30, margemMinima: 0.1, prazoReceberMax: 30, diasEstoqueMax: 90 };
export type Sinal = "verde" | "amarelo" | "vermelho" | "neutro";

export function carregarLimites(raw: string | null): Limites {
  try {
    const d = JSON.parse(raw ?? "null") as Partial<Limites> | null;
    if (!d || typeof d !== "object") return { ...LIMITES_PADRAO };
    const num = (v: unknown, p: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : p);
    return {
      caixaMinimo: typeof d.caixaMinimo === "number" && d.caixaMinimo >= 0 ? d.caixaMinimo : undefined,
      diasCaixa: num(d.diasCaixa, LIMITES_PADRAO.diasCaixa), margemMinima: num(d.margemMinima, LIMITES_PADRAO.margemMinima),
      prazoReceberMax: num(d.prazoReceberMax, LIMITES_PADRAO.prazoReceberMax), diasEstoqueMax: num(d.diasEstoqueMax, LIMITES_PADRAO.diasEstoqueMax),
    };
  } catch { return { ...LIMITES_PADRAO }; }
}

/** Transfers move money between the company's own accounts: not in or out of the business. */
export const ehTransferencia = (m: Movimento) => /^Transferência (enviada|recebida)$/.test(m.nome);

/* ---------------- 1. Cash ---------------- */

/** Average money leaving per day over the last `dias` days (transfers excluded). */
export function saidaMediaDiaria(movs: Movimento[], hoje: string, dias = 90) {
  const de = somarDias(hoje, -dias + 1);
  return movs.filter((m) => !ehTransferencia(m) && m.valor < 0 && m.data >= de && m.data <= hoje).reduce((s, m) => s - m.valor, 0) / dias;
}

/** How many days the cash pays for itself if nothing else comes in. null when nothing goes out. */
export function diasDeCaixa(saldo: number, saidaDiaria: number) {
  if (saidaDiaria <= 0) return null;
  return Math.max(0, saldo) / saidaDiaria;
}

/** Cash in all accounts at the end of a day: initial balances + every movement up to it. */
export function caixaEm(inicialTotal: number, movs: Movimento[], dia: string) {
  return movs.reduce((s, m) => (m.data <= dia ? s + m.valor : s), inicialTotal);
}

export function sinalCaixa(saldo: number, dias: number | null, l: Limites): Sinal {
  if (saldo < 0 || (l.caixaMinimo !== undefined && saldo < l.caixaMinimo)) return "vermelho";
  if (dias === null) return "verde";
  if (dias < l.diasCaixa / 2) return "vermelho";
  return dias < l.diasCaixa ? "amarelo" : "verde";
}

/* ---------------- 2. Profit vs cash ---------------- */

export type PassoPonte = { rotulo: string; valor: number; ajuda: string };

/**
 * Why profit and cash differ in a month. Starts at net profit and ends at the real change in the
 * accounts; the last step ("outros") closes any remaining difference so the bridge always adds up.
 */
export function ponteLucroCaixa(vendas: VendaR[], despesas: DespesaR[], movs: Movimento[], mes: string) {
  const d = dreDoMes(vendas, despesas, mes);
  const doMes = movs.filter((m) => m.data.startsWith(mes) && !ehTransferencia(m));
  const variacao = doMes.reduce((s, m) => s + m.valor, 0);
  const compras = despesas.filter((x) => x.data.startsWith(mes) && x.tipo === COMPRA).reduce((s, x) => s + x.valor, 0);
  const emprestimos = doMes.filter((m) => m.id.startsWith("emp")).reduce((s, m) => s + m.valor, 0);
  const passos: PassoPonte[] = [
    { rotulo: "Custo dos produtos vendidos", valor: d.cmv, ajuda: "Entra no lucro como custo, mas esse dinheiro saiu antes, quando o estoque foi comprado." },
    { rotulo: "Compras de estoque", valor: -compras, ajuda: "Dinheiro que saiu para repor estoque. Vira custo só quando o produto for vendido." },
    { rotulo: "Lucros distribuídos aos sócios", valor: -despesas.filter((x) => x.data.startsWith(mes) && x.tipo === DISTRIBUICAO).reduce((s, x) => s + x.valor, 0), ajuda: "Parte do lucro que os sócios retiraram. Sai do caixa, mas não é despesa: é o destino do lucro." },
    { rotulo: "Empréstimos (valor emprestado e devolvido)", valor: emprestimos, ajuda: "Emprestar tira dinheiro do caixa e receber de volta devolve, sem ser lucro. Só os juros são lucro." },
    { rotulo: "Entradas de capital (investimento e alavancagem)", valor: doMes.filter((m) => m.id.startsWith("apt")).reduce((s, m) => s + m.valor, 0), ajuda: "Dinheiro que veio de fora (sócio, investidor, banco). Aumenta o caixa sem ser lucro." },
  ].filter((p) => Math.abs(p.valor) >= 0.005);
  const explicado = d.liquido + passos.reduce((s, p) => s + p.valor, 0);
  const outros = r2(variacao - explicado);
  if (Math.abs(outros) >= 0.01) passos.push({ rotulo: "Outros ajustes", valor: outros, ajuda: "Lançamentos sem conta, câmbio pago direto ao fornecedor ou diferenças de arredondamento." });
  return { mes, lucro: d.liquido, receita: d.receita, margem: d.margem, passos, variacao };
}

export function sinalLucro(lucro: number, margem: number | null, l: Limites): Sinal {
  if (margem === null) return lucro < 0 ? "vermelho" : "neutro";
  if (lucro < 0) return "vermelho";
  return margem < l.margemMinima ? "amarelo" : "verde";
}

/* ---------------- 3. Working capital ---------------- */

export function capitalDeGiro(e: { caixa: number; aReceber: number; emprestimosAReceber: number; estoque: number; aPagar: number }) {
  const ativo = e.caixa + e.aReceber + e.emprestimosAReceber + e.estoque;
  const cg = ativo - e.aPagar;
  // Working capital need: what the operation ties up (receivables + stock) minus what suppliers finance.
  const ncg = e.aReceber + e.estoque - e.aPagar;
  return { ...e, ativo, cg, ncg, folga: cg - ncg };
}

export function sinalGiro(cg: number, folga: number): Sinal {
  if (cg < 0) return "vermelho";
  return folga < 0 ? "amarelo" : "verde";
}

/**
 * Cash cycle with the classic balance-based formulas (no extra dates needed):
 * stock days = stock ÷ daily cost of goods sold; receivable days = receivables ÷ daily sales;
 * payable days = bills to pay ÷ daily supplier spending. Cycle = stock + receivable − payable.
 */
export function cicloDeCaixa(e: { vendas: VendaR[]; despesas: DespesaR[]; estoque: number; aReceber: number; aPagar: number; hoje: string; dias?: number }) {
  const dias = e.dias ?? 90;
  const de = somarDias(e.hoje, -dias + 1);
  const v = e.vendas.filter((x) => x.data >= de && x.data <= e.hoje);
  const vendasDia = v.reduce((s, x) => s + x.qtd * x.preco, 0) / dias;
  const cmvDia = v.reduce((s, x) => s + x.qtd * x.custo, 0) / dias;
  const fornecedoresDia = e.despesas.filter((x) => x.data >= de && x.data <= e.hoje && !ehRetirada(x)).reduce((s, x) => s + x.valor, 0) / dias;
  const pme = cmvDia > 0 ? e.estoque / cmvDia : null;
  const pmr = vendasDia > 0 ? e.aReceber / vendasDia : null;
  const pmp = fornecedoresDia > 0 ? e.aPagar / fornecedoresDia : null;
  const ciclo = pme === null && pmr === null ? null : (pme ?? 0) + (pmr ?? 0) - (pmp ?? 0);
  return { pme, pmr, pmp, ciclo, vendasDia, cmvDia, fornecedoresDia, base: dias };
}

/* ---------------- history + actions ---------------- */

/** Profit, revenue and cash at the end of each of the last `n` months. */
export function historico(vendas: VendaR[], despesas: DespesaR[], movs: Movimento[], inicialTotal: number, mesAtual: string, hoje: string, n = 12) {
  return Array.from({ length: n }, (_, i) => somarMeses(mesAtual, i - n + 1)).map((mes) => {
    const d = dreDoMes(vendas, despesas, mes);
    const fim = mes === mesAtual ? hoje : `${mes}-${String(ultimoDiaDoMes(mes)).padStart(2, "0")}`;
    return { mes, receita: d.receita, lucro: d.liquido, margem: d.margem, distribuido: d.distribuido, retido: d.retido, caixa: caixaEm(inicialTotal, movs, fim) };
  });
}

export type Acao = { id: string; prioridade: 1 | 2 | 3; texto: string; detalhe: string; aba: string };

export function acoesSugeridas(e: {
  caixa: number; diasCaixa: number | null; limites: Limites; lucroMes: number; margemMes: number | null;
  receberVencidos: { cliente: string; resta: number }[]; pagarVencidas: { descricao: string; valor: number }[];
  parados: { produto: string; valorParado: number }[]; pmr: number | null; pme: number | null; primeiroNegativo: { data: string; saldo: number } | null;
}): Acao[] {
  const l = e.limites, a: Acao[] = [];
  const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (e.caixa < 0) a.push({ id: "neg", prioridade: 1, texto: "O caixa está negativo", detalhe: `Saldo de ${brl(e.caixa)}. Confira lançamentos e priorize recebimentos.`, aba: "contas" });
  else if (l.caixaMinimo !== undefined && e.caixa < l.caixaMinimo) a.push({ id: "min", prioridade: 1, texto: "Caixa abaixo do mínimo que você definiu", detalhe: `Faltam ${brl(l.caixaMinimo - e.caixa)} para a reserva de ${brl(l.caixaMinimo)}.`, aba: "fluxo" });
  if (e.primeiroNegativo) a.push({ id: "prev", prioridade: 1, texto: `Caixa previsto negativo em ${e.primeiroNegativo.data.split("-").reverse().join("/")}`, detalhe: `Previsão de ${brl(e.primeiroNegativo.saldo)}. Antecipe recebimentos ou renegocie vencimentos.`, aba: "fluxo" });
  if (e.pagarVencidas.length) a.push({ id: "pagar", prioridade: 1, texto: `Pagar ${e.pagarVencidas.length} conta(s) vencida(s)`, detalhe: `${brl(e.pagarVencidas.reduce((s, c) => s + c.valor, 0))} em atraso gera juros e multa.`, aba: "pagar" });
  if (e.receberVencidos.length) {
    const top = [...e.receberVencidos].sort((x, y) => y.resta - x.resta)[0]!;
    a.push({ id: "cobrar", prioridade: 2, texto: `Cobrar ${e.receberVencidos.length} cliente(s) atrasado(s)`, detalhe: `${brl(e.receberVencidos.reduce((s, r) => s + r.resta, 0))} vencidos. Maior: ${top.cliente} (${brl(top.resta)}).`, aba: "receber" });
  }
  if (e.lucroMes < 0) a.push({ id: "prejuizo", prioridade: 2, texto: "O mês está com prejuízo até agora", detalhe: `Resultado de ${brl(e.lucroMes)}. Veja as maiores despesas no DRE.`, aba: "relatorios" });
  else if (e.margemMes !== null && e.margemMes < l.margemMinima) a.push({ id: "margem", prioridade: 2, texto: "Margem abaixo do mínimo", detalhe: `Margem de ${(e.margemMes * 100).toFixed(1)}%, abaixo dos ${(l.margemMinima * 100).toFixed(0)}% definidos. Revise preços e custos.`, aba: "relatorios" });
  if (e.diasCaixa !== null && e.diasCaixa < l.diasCaixa && e.caixa >= 0) a.push({ id: "dias", prioridade: 2, texto: `Caixa para só ${Math.floor(e.diasCaixa)} dias`, detalhe: `O ideal definido é ${l.diasCaixa} dias. Segure gastos não essenciais.`, aba: "fluxo" });
  if (e.pmr !== null && e.pmr > l.prazoReceberMax) a.push({ id: "pmr", prioridade: 3, texto: `Clientes levam ${Math.round(e.pmr)} dias para pagar, em média`, detalhe: `Acima dos ${l.prazoReceberMax} dias definidos. Reduza o prazo do fiado ou peça entrada.`, aba: "receber" });
  if (e.pme !== null && e.pme > l.diasEstoqueMax) a.push({ id: "pme", prioridade: 3, texto: `Estoque dura ${Math.round(e.pme)} dias`, detalhe: `Acima dos ${l.diasEstoqueMax} dias definidos: dinheiro parado na prateleira.`, aba: "estoque" });
  const parado = e.parados.reduce((s, p) => s + p.valorParado, 0);
  if (parado > 0) a.push({ id: "parados", prioridade: 3, texto: `${brl(parado)} parados em produtos sem venda há 60 dias`, detalhe: e.parados.slice(0, 3).map((p) => p.produto).join(", ") + ". Considere promoção ou kit.", aba: "relatorios" });
  return a.sort((x, y) => x.prioridade - y.prioridade);
}
