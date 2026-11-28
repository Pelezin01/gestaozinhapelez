import { describe, expect, it } from "vitest";
import { criarSaque, movimentosDeContas, resumoDeContas, saldoPorDisponibilidade, saldoTotal, TIPO_PLATAFORMA } from "@/lib/account-balances";

const contas = [
  { id: "nu", nome: "Nubank", tipo: "Banco", inicial: 100 },
  { id: "pp", nome: "PerfectPay", tipo: TIPO_PLATAFORMA, inicial: 0 },
];

describe("conta de plataforma de vendas", () => {
  it("separa o disponível do que está na plataforma e o saque move o dinheiro com a taxa", () => {
    const vendas = [{ id: "v", data: "2026-11-20", produto: "Zap", qtd: 1, preco: 500, conta: "pp" }];
    const antes = resumoDeContas(contas, movimentosDeContas({ contas, vendas, despesas: [], transf: [] }), []);
    expect(saldoPorDisponibilidade(antes)).toEqual({ disponivel: 100, naPlataforma: 500 });

    const { transf, despesa } = criarSaque({ id: "s", data: "2026-11-25", de: "pp", para: "nu", valor: 300, taxa: 3.67, nomePlataforma: "PerfectPay" });
    expect(transf.valor).toBe(296.33);
    expect(despesa).toMatchObject({ tipo: "Taxa de saque", valor: 3.67, conta: "pp" });
    const depois = resumoDeContas(contas, movimentosDeContas({ contas, vendas, despesas: [despesa!], transf: [transf] }), []);
    const s = saldoPorDisponibilidade(depois);
    expect(s.disponivel).toBeCloseTo(396.33, 2);
    expect(s.naPlataforma).toBeCloseTo(200, 2);
    expect(saldoTotal(depois)).toBeCloseTo(596.33, 2);
  });

  it("recusa saque inválido", () => {
    expect(() => criarSaque({ id: "s", data: "2026-11-25", de: "pp", para: "nu", valor: 0, nomePlataforma: "P" })).toThrow();
    expect(() => criarSaque({ id: "s", data: "2026-11-25", de: "pp", para: "nu", valor: 10, taxa: 10, nomePlataforma: "P" })).toThrow();
    expect(() => criarSaque({ id: "s", data: "2026-11-25", de: "pp", para: "pp", valor: 10, nomePlataforma: "P" })).toThrow();
    expect(criarSaque({ id: "s", data: "2026-11-25", de: "pp", para: "nu", valor: 10, nomePlataforma: "P" }).despesa).toBeUndefined();
  });
});
