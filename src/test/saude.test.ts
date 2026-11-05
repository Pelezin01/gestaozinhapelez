import { describe, expect, it } from "vitest";
import { COMPRA } from "@/lib/financial-storage";
import { movimentosDeContas } from "@/lib/account-balances";
import {
  acoesSugeridas, caixaEm, capitalDeGiro, carregarLimites, cicloDeCaixa, diasDeCaixa, historico, LIMITES_PADRAO,
  ponteLucroCaixa, saidaMediaDiaria, sinalCaixa, sinalGiro, sinalLucro,
} from "@/lib/saude";

const contas = [{ id: "b", nome: "Banco", tipo: "Banco", inicial: 1000 }];
const venda = (id: string, data: string, qtd: number, preco: number, custo: number) => ({ id, data, produto: "Vela", categoria: "Físico", qtd, preco, custo, conta: "b" });
const desp = (id: string, data: string, tipo: string, valor: number) => ({ id, data, descricao: tipo, tipo, valor, conta: "b" });

describe("caixa", () => {
  const movs = [
    { id: "1", conta: "b", data: "2026-11-01", nome: "Aluguel", valor: -900 },
    { id: "2", conta: "b", data: "2026-11-02", nome: "Transferência enviada", valor: -500 },
    { id: "3", conta: "b", data: "2026-11-03", nome: "Venda", valor: 300 },
    { id: "4", conta: "b", data: "2026-07-01", nome: "Antigo", valor: -999 },
  ];
  it("média de saída por dia ignora transferências e o que é antigo", () => {
    expect(saidaMediaDiaria(movs, "2026-11-05", 90)).toBeCloseTo(10);
  });
  it("dias de caixa", () => {
    expect(diasDeCaixa(300, 10)).toBe(30);
    expect(diasDeCaixa(-50, 10)).toBe(0);
    expect(diasDeCaixa(300, 0)).toBeNull();
  });
  it("saldo em uma data", () => {
    expect(caixaEm(1000, movs, "2026-11-02")).toBe(1000 - 999 - 900 - 500);
  });
  it("semáforo do caixa respeita mínimo e dias", () => {
    const l = { ...LIMITES_PADRAO, caixaMinimo: 500 };
    expect(sinalCaixa(400, 100, l)).toBe("vermelho");
    expect(sinalCaixa(600, 10, l)).toBe("vermelho");
    expect(sinalCaixa(600, 20, l)).toBe("amarelo");
    expect(sinalCaixa(600, 40, l)).toBe("verde");
    expect(sinalCaixa(-1, null, LIMITES_PADRAO)).toBe("vermelho");
  });
});

describe("lucro × caixa", () => {
  it("a ponte sai do lucro e chega exatamente na variação do caixa", () => {
    const vendas = [venda("v1", "2026-11-03", 10, 50, 20)]; // receita 500, custo 200
    const despesas = [desp("d1", "2026-11-04", "Aluguel", 100), desp("d2", "2026-11-05", COMPRA, 600)];
    const emp = [{ id: "empX", conta: "b", data: "2026-11-06", nome: "Empréstimo para Ana", valor: -150 }];
    const movs = [...movimentosDeContas({ contas, vendas, despesas, transf: [{ id: "t", data: "2026-11-02", de: "b", para: "b", valor: 70 }] }), ...emp];
    const p = ponteLucroCaixa(vendas, despesas, movs, "2026-11");
    expect(p.lucro).toBe(200);
    expect(p.variacao).toBe(500 - 100 - 600 - 150);
    expect(p.passos.map((x) => [x.rotulo, x.valor])).toEqual([
      ["Custo dos produtos vendidos", 200], ["Compras de estoque", -600], ["Empréstimos (valor emprestado e devolvido)", -150],
    ]);
    expect(p.lucro + p.passos.reduce((s, x) => s + x.valor, 0)).toBeCloseTo(p.variacao);
  });
  it("a distribuição de lucros aparece na ponte e a conta continua fechando", () => {
    const vendas = [venda("v1", "2026-11-03", 10, 50, 20)];
    const despesas = [desp("d1", "2026-11-04", "distribuição de lucros", 250)];
    const movs = movimentosDeContas({ contas, vendas, despesas, transf: [] });
    const p = ponteLucroCaixa(vendas, despesas, movs, "2026-11");
    expect(p.lucro).toBe(300);
    expect(p.passos.find((x) => x.rotulo === "Lucros distribuídos aos sócios")?.valor).toBe(-250);
    expect(p.passos.some((x) => x.rotulo === "Outros ajustes")).toBe(false);
    expect(p.lucro + p.passos.reduce((s, x) => s + x.valor, 0)).toBeCloseTo(p.variacao);
  });
  it("fecha a conta com 'outros ajustes' quando há diferença", () => {
    const p = ponteLucroCaixa([], [], [{ id: "x", conta: "b", data: "2026-11-01", nome: "Ajuste", valor: 42 }], "2026-11");
    expect(p.passos).toEqual([expect.objectContaining({ rotulo: "Outros ajustes", valor: 42 })]);
  });
  it("semáforo do lucro", () => {
    expect(sinalLucro(-10, -0.1, LIMITES_PADRAO)).toBe("vermelho");
    expect(sinalLucro(10, 0.05, LIMITES_PADRAO)).toBe("amarelo");
    expect(sinalLucro(10, 0.3, LIMITES_PADRAO)).toBe("verde");
    expect(sinalLucro(0, null, LIMITES_PADRAO)).toBe("neutro");
  });
});

describe("capital de giro", () => {
  it("calcula capital de giro, necessidade e folga", () => {
    const g = capitalDeGiro({ caixa: 1000, aReceber: 600, emprestimosAReceber: 200, estoque: 900, aPagar: 500 });
    expect(g).toMatchObject({ ativo: 2700, cg: 2200, ncg: 1000, folga: 1200 });
    expect(sinalGiro(g.cg, g.folga)).toBe("verde");
    expect(sinalGiro(500, -100)).toBe("amarelo");
    expect(sinalGiro(-1, 0)).toBe("vermelho");
  });
  it("ciclo de caixa pelas fórmulas clássicas", () => {
    const vendas = [venda("v", "2026-11-01", 90, 10, 4)]; // 90 dias: vendas 10/dia, custo 4/dia
    const despesas = [desp("d", "2026-11-01", "Aluguel", 450), desp("p", "2026-11-01", "pro labore", 9999)]; // fornecedores 5/dia
    const c = cicloDeCaixa({ vendas, despesas, estoque: 200, aReceber: 150, aPagar: 50, hoje: "2026-11-05" });
    expect(c.pme).toBeCloseTo(50);
    expect(c.pmr).toBeCloseTo(15);
    expect(c.pmp).toBeCloseTo(10);
    expect(c.ciclo).toBeCloseTo(55);
  });
  it("sem vendas não inventa prazos", () => {
    const c = cicloDeCaixa({ vendas: [], despesas: [], estoque: 100, aReceber: 0, aPagar: 0, hoje: "2026-11-05" });
    expect(c).toMatchObject({ pme: null, pmr: null, pmp: null, ciclo: null });
  });
});

describe("histórico, limites e ações", () => {
  it("histórico mensal com caixa no fim de cada mês", () => {
    const movs = [{ id: "1", conta: "b", data: "2026-10-10", nome: "x", valor: 100 }, { id: "2", conta: "b", data: "2026-11-02", nome: "y", valor: -30 }];
    const h = historico([], [], movs, 1000, "2026-11", "2026-11-05", 3);
    expect(h.map((x) => [x.mes, x.caixa])).toEqual([["2026-09", 1000], ["2026-10", 1100], ["2026-11", 1070]]);
  });
  it("limites lidos com segurança", () => {
    expect(carregarLimites("lixo")).toEqual(LIMITES_PADRAO);
    expect(carregarLimites(JSON.stringify({ caixaMinimo: 2000, diasCaixa: -5 }))).toMatchObject({ caixaMinimo: 2000, diasCaixa: 30 });
  });
  it("ações em ordem de prioridade", () => {
    const a = acoesSugeridas({
      caixa: 300, diasCaixa: 10, limites: { ...LIMITES_PADRAO, caixaMinimo: 1000 }, lucroMes: 50, margemMes: 0.05,
      receberVencidos: [{ cliente: "Ana", resta: 80 }, { cliente: "Bruno", resta: 200 }], pagarVencidas: [{ descricao: "Luz", valor: 90 }],
      parados: [{ produto: "Difusor", valorParado: 120 }], pmr: 45, pme: 120, primeiroNegativo: null,
    });
    expect(a.map((x) => x.id)).toEqual(["min", "pagar", "cobrar", "margem", "dias", "pmr", "pme", "parados"]);
    expect(a.find((x) => x.id === "cobrar")?.detalhe).toContain("Bruno");
    expect(acoesSugeridas({ caixa: 5000, diasCaixa: 90, limites: LIMITES_PADRAO, lucroMes: 900, margemMes: 0.3, receberVencidos: [], pagarVencidas: [], parados: [], pmr: 5, pme: 20, primeiroNegativo: null })).toEqual([]);
  });
});
