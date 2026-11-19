import { describe, expect, it } from "vitest";
import { comCotacoes, despesasDeTaxas, movimentosDeContas, resumoDeContas, saldoTotal, taxaDaTransferencia, type ContaLike } from "@/lib/account-balances";
import { cotacaoDaMoeda, lerRespostaMercado } from "@/lib/cotacoes";
import { gravarExtra, lerExtra, porProduto, roasAbaixoDaMeta, carregarMetasMkt, contaDosAnuncios } from "@/lib/marketing-metricas";
import { emReaisHoje, gerarRecorrentes, pagarConta, type Recorrente } from "@/lib/contas-pagar";

const catira: ContaLike = { id: "catira", nome: "Catira 2", tipo: "Banco", inicial: 5000 };
const kast: ContaLike = { id: "kast", nome: "Kast (marketing)", tipo: "Carteira Digital", inicial: 0, moeda: "USD", cotacao: 5.5 };
const contas = [catira, kast];

describe("taxa de câmbio como despesa", () => {
  const envio = { id: "t1", data: "2026-11-10", de: "catira", para: "kast", valor: 1000, valorDestino: 166, cotacao: 5.99 };

  it("a diferença entre a cotação combinada e o que chegou é a taxa", () => {
    expect(taxaDaTransferencia(envio, contas)).toBe(5.66);
    expect(taxaDaTransferencia({ ...envio, cotacao: undefined }, contas)).toBe(0);
  });

  it("a taxa vira despesa sem mexer em conta, e o total cai exatamente o valor dela", () => {
    const taxas = despesasDeTaxas([envio], contas);
    expect(taxas).toMatchObject([{ tipo: "Taxa de câmbio", valor: 5.66, semMovimento: true }]);
    const cs = comCotacoes(contas, [envio]);
    expect(cs[1]?.cotacao).toBe(5.99);
    const movs = movimentosDeContas({ contas: cs, vendas: [], despesas: taxas, transf: [envio] });
    const resumo = resumoDeContas(cs, movs, []);
    expect(resumo.find((r) => r.conta.id === "catira")?.saldo).toBe(4000);
    expect(resumo.find((r) => r.conta.id === "kast")?.saldo).toBe(166);
    expect(saldoTotal(resumo)).toBeCloseTo(5000 - 5.66, 6);
  });

  it("na volta (dólar → real) a taxa é o que faltou em reais", () => {
    const volta = { id: "t2", data: "2026-11-12", de: "kast", para: "catira", valor: 100, valorDestino: 590, cotacao: 5.99 };
    expect(taxaDaTransferencia(volta, contas)).toBe(9);
  });
});

describe("cotação do dia", () => {
  it("lê a resposta da API e ignora o que vier estranho", () => {
    const m = lerRespostaMercado({ USDBRL: { bid: "5.883", create_date: "2026-11-18 19:00:10" }, EURBRL: { bid: "x" } }, 1);
    expect(m?.moedas.USD?.valor).toBe(5.883);
    expect(m?.moedas.EUR).toBeUndefined();
    expect(lerRespostaMercado({}, 1)).toBeNull();
  });

  it("prefere a cotação que a empresa pagou; sem conta na moeda, usa a do mercado", () => {
    const mercado = { buscadoEm: 1, moedas: { USD: { valor: 5.88, quando: "" }, EUR: { valor: 6.45, quando: "" } } };
    expect(cotacaoDaMoeda("USD", contas, mercado)).toBe(5.5);
    expect(cotacaoDaMoeda("EUR", contas, mercado)).toBe(6.45);
    expect(cotacaoDaMoeda("BRL", contas, null)).toBe(1);
  });
});

describe("marketing em dólar, vendas e ROAS", () => {
  it("guarda conta, valor em dólar, cotação e vendas na observação sem perder o texto", () => {
    const obs = gravarExtra("criativo X", { contaAds: "kast", ads: 100, cot: 5.99, vendas: 3 });
    expect(obs).toBe("criativo X ⟦contaAds=kast;ads=100;cot=5.99;vendas=3⟧");
    expect(lerExtra(obs)).toEqual({ texto: "criativo X", extra: { contaAds: "kast", ads: 100, cot: 5.99, vendas: 3 } });
    expect(lerExtra("só texto")).toEqual({ texto: "só texto", extra: {} });
    expect(gravarExtra("", {})).toBe("");
  });

  const linha = (id: string, data: string, produto: string, faturamento: number, anuncios: number, vendas?: number) =>
    ({ id, data, produto, faturamento, anuncios, operacao: 0, conta: "catira", obs: vendas ? gravarExtra("", { vendas, contaAds: "kast" }) : "" });

  it("anúncios saem da conta escolhida para eles", () => {
    expect(contaDosAnuncios(linha("1", "2026-11-18", "Curso", 0, 10, 1))).toBe("kast");
    expect(contaDosAnuncios(linha("2", "2026-11-18", "Curso", 0, 10))).toBe("catira");
  });

  it("calcula custo por venda e ticket médio por produto", () => {
    const [curso] = porProduto([linha("1", "2026-11-18", "Curso", 1000, 400, 4), linha("2", "2026-11-17", "Curso", 500, 200, 1)], []);
    expect(curso).toMatchObject({ p: "Curso", vendas: 5, cpa: 120, ticket: 300, roas: 2.5 });
  });

  it("avisa só produtos com anúncio e ROAS abaixo da meta nos últimos 7 dias", () => {
    const metas = { roasMinimo: 2, porProduto: { Ebook: 4 } };
    const itens = [
      linha("1", "2026-11-18", "Curso", 300, 200), // 1,5x < 2
      linha("2", "2026-11-01", "Curso", 5000, 100), // fora da janela
      linha("3", "2026-11-18", "Ebook", 300, 100), // 3x < meta própria 4
      linha("4", "2026-11-18", "Mentoria", 900, 100), // 9x ok
      linha("5", "2026-11-18", "Sem anúncio", 0, 0),
    ];
    expect(roasAbaixoDaMeta(itens, metas, "2026-11-19").map((a) => a.produto)).toEqual(["Curso", "Ebook"]);
    expect(carregarMetasMkt('{"roasMinimo":-1,"porProduto":{"A":3,"B":"x"}}')).toEqual({ roasMinimo: undefined, porProduto: { A: 3 } });
  });
});

describe("recorrentes em dólar", () => {
  const assinatura: Recorrente = { id: "r1", descricao: "Ferramenta", valor: 110, moeda: "USD", valorMoeda: 20, dia: 5, tipo: "Ferramentas", inicio: "2026-11", ativo: true, gerados: [] };

  it("a conta do mês leva o valor em dólar e a estimativa em reais pela cotação de hoje", () => {
    const r = gerarRecorrentes([assinatura], [], "2026-11", () => "c1", () => 5.9);
    expect(r?.pagar[0]).toMatchObject({ moeda: "USD", valorMoeda: 20, valor: 118 });
    expect(emReaisHoje(assinatura, () => 6).valor).toBe(120);
    expect(emReaisHoje({ valor: 50 }, () => 6).valor).toBe(50);
  });

  it("paga pela conta em dólar: sai em dólar e entra no resultado em reais", () => {
    const conta = { id: "c1", descricao: "Ferramenta", valor: 118, moeda: "USD" as const, valorMoeda: 20, vencimento: "2026-11-05", tipo: "Ferramentas" };
    const r = pagarConta(conta, "2026-11-05", "kast", undefined, () => "d1", { valor: 110, valorMoeda: 20 });
    expect(r.despesa).toMatchObject({ valor: 110, valorMoeda: 20, conta: "kast" });
    expect(r.conta.valor).toBe(110);
    const movs = movimentosDeContas({ contas, vendas: [], despesas: [r.despesa], transf: [] });
    expect(movs[0]?.valor).toBe(-20);
  });
});
