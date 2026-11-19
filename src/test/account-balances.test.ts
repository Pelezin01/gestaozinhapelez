import { describe, expect, it } from "vitest";
import { comCotacoes, contaDaLista, cotacaoDasTransferencias, emMoedaDaConta, emReais, movimentosDeContas, resumoDeContas, saldoTotal, type ContaLike } from "@/lib/account-balances";

const caixa = { id: "caixa", nome: "Caixa", tipo: "Caixa", inicial: 100 };
const banco = { id: "banco", nome: "Banco", tipo: "Banco", inicial: 0 };
const contas = [caixa, banco];

describe("saldo total das contas", () => {
  it("soma o saldo inicial de todas as contas quando não há lançamentos", () => {
    const resumo = resumoDeContas(contas, [], []);
    expect(saldoTotal(resumo)).toBe(100);
  });

  it("soma entrada menos saída de cada conta", () => {
    const movs = movimentosDeContas({
      contas,
      vendas: [{ id: "v1", data: "2026-10-01", produto: "Venda", qtd: 2, preco: 50, conta: "banco" }],
      despesas: [{ id: "d1", data: "2026-10-02", descricao: "Aluguel", tipo: "Aluguel", valor: 30, conta: "caixa" }],
      transf: [],
    });
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "banco")?.saldo).toBe(100);
    expect(resumo.find((r) => r.conta.id === "caixa")?.saldo).toBe(70);
    expect(saldoTotal(resumo)).toBe(170);
  });

  it("transferência muda o saldo das duas contas sem alterar o total", () => {
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [], transf: [{ id: "t1", data: "2026-10-03", de: "caixa", para: "banco", valor: 40 }] });
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "caixa")?.saldo).toBe(60);
    expect(resumo.find((r) => r.conta.id === "banco")?.saldo).toBe(40);
    expect(saldoTotal(resumo)).toBe(100);
  });

  it("não deixa um lançamento de conta removida sumir do total", () => {
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [{ id: "d1", data: "2026-10-02", descricao: "Frete", tipo: "Frete", valor: 25, conta: "sumiu" }], transf: [] });
    const resumo = resumoDeContas(contas, movs, []);
    expect(resumo.find((r) => r.conta.id === "caixa")?.saldo).toBe(75);
    expect(saldoTotal(resumo)).toBe(75);
  });

  it("fiado ainda não pago não entra no saldo, mas aparece como pendente", () => {
    const receber = [{ id: "r1", valor: 500, pagamentos: [{ valor: 120 }], conta: "banco" }];
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [], transf: [] });
    const resumo = resumoDeContas(contas, movs, receber);
    expect(saldoTotal(resumo)).toBe(100);
    expect(resumo.find((r) => r.conta.id === "banco")?.pendente).toBe(380);
    expect(resumo.find((r) => r.conta.id === "banco")?.nPendentes).toBe(1);
  });

  it("resolve a conta de um lançamento sem marca para a primeira conta", () => {
    expect(contaDaLista(contas, undefined)).toBe("caixa");
    expect(contaDaLista(contas, "banco")).toBe("banco");
  });
});

describe("contas em outra moeda", () => {
  const catira = { id: "catira", nome: "Catira 2", tipo: "Banco", inicial: 5000 };
  const kast = { id: "kast", nome: "Kast (marketing)", tipo: "Carteira Digital", inicial: 0, moeda: "USD" as const, cotacao: 5.5 };
  const todas: ContaLike[] = [catira, kast];
  const envio = { id: "t1", data: "2026-11-10", de: "catira", para: "kast", valor: 1000, valorDestino: 166 };

  it("transferência entre moedas tira reais de uma conta e põe dólares na outra", () => {
    const cs = comCotacoes(todas, [envio]);
    const resumo = resumoDeContas(cs, movimentosDeContas({ contas: cs, vendas: [], despesas: [], transf: [envio] }), []);
    expect(resumo.find((r) => r.conta.id === "catira")?.saldo).toBe(4000);
    expect(resumo.find((r) => r.conta.id === "kast")?.saldo).toBe(166);
    // 166 dólares valem os 1000 reais que custaram: o total não muda com a transferência.
    expect(saldoTotal(resumo)).toBeCloseTo(5000, 6);
  });

  it("a cotação da conta passa a ser a da transferência mais recente", () => {
    const depois = { id: "t2", data: "2026-11-15", de: "catira", para: "kast", valor: 600, valorDestino: 100 };
    expect(cotacaoDasTransferencias(kast, todas, [depois, envio])?.cotacao).toBe(6);
    expect(comCotacoes(todas, [])[1]?.cotacao).toBe(5.5);
  });

  it("despesa paga em dólar sai em dólar da conta e entra em reais no resultado", () => {
    const cs = comCotacoes(todas, [envio]);
    const ads = { id: "d1", data: "2026-11-11", descricao: "Facebook Ads", tipo: "Marketing", valor: 602.41, valorMoeda: 100, conta: "kast" };
    const movs = movimentosDeContas({ contas: cs, vendas: [], despesas: [ads], transf: [envio] });
    const m = movs.find((x) => x.id === "dd1");
    expect(m?.valor).toBe(-100);
    expect(emReais(m!)).toBe(-602.41);
    expect(resumoDeContas(cs, movs, []).find((r) => r.conta.id === "kast")?.saldo).toBe(66);
  });

  it("lançamento em reais numa conta em dólar é convertido pela cotação", () => {
    const movs = movimentosDeContas({ contas: todas, vendas: [], despesas: [{ id: "d2", data: "2026-11-11", descricao: "Anúncios", tipo: "Anúncios (MKT)", valor: 55, conta: "kast" }], transf: [] });
    expect(movs[0]?.valor).toBe(-10);
    expect(emMoedaDaConta(todas, [{ id: "e", conta: "kast", data: "2026-11-11", nome: "Empréstimo", valor: -110 }])[0]).toMatchObject({ valor: -20, brl: -110 });
  });

  it("transferência de dólar para reais devolve reais pela cotação informada", () => {
    const volta = { id: "t3", data: "2026-11-12", de: "kast", para: "catira", valor: 50, valorDestino: 300 };
    const cs = comCotacoes(todas, [envio, volta]);
    const resumo = resumoDeContas(cs, movimentosDeContas({ contas: cs, vendas: [], despesas: [], transf: [envio, volta] }), []);
    expect(resumo.find((r) => r.conta.id === "kast")?.saldo).toBe(116);
    expect(resumo.find((r) => r.conta.id === "catira")?.saldo).toBe(4300);
    expect(cs[1]?.cotacao).toBe(6);
  });
});
