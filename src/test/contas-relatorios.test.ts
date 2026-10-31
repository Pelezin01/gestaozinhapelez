import { describe, expect, it } from "vitest";
import { fechamentoDoDia, saidaBRL } from "@/components/contas-relatorios";
import { movimentosDeContas, resumoDeContas } from "@/lib/account-balances";

/** pt-BR currency puts a no-break space after "R$"; compare with a plain space. */
const texto = (n: number) => saidaBRL(n).replace(/\u00a0/g, " ");

const caixa = { id: "caixa", nome: "Caixa", tipo: "Caixa", inicial: 1000 };
const banco = { id: "banco", nome: "Banco", tipo: "Banco", inicial: 6000 };
const contas = [caixa, banco];

describe("exibição das saídas no fechamento", () => {
  it("mostra exatamente R$ 0,00 quando não saiu nada", () => {
    expect(saidaBRL(0)).toBe("R$ 0,00");
  });

  it("não repete o sinal de menos quando o valor já vem negativo", () => {
    expect(saidaBRL(-300)).toBe("-R$ 300,00");
    expect(saidaBRL(300)).toBe("-R$ 300,00");
  });

  it("trata centavos de arredondamento como saída zero", () => {
    expect(saidaBRL(0.001)).toBe("R$ 0,00");
    expect(saidaBRL(-0.004)).toBe("R$ 0,00");
  });

  it("um dia só com entradas fecha com saída R$ 0,00 e saldo somando a entrada", () => {
    const movs = movimentosDeContas({
      contas,
      vendas: [{ id: "v1", data: "2026-10-31", produto: "Venda", qtd: 1, preco: 200, conta: "banco" }],
      despesas: [],
      transf: [],
    });
    const fech = fechamentoDoDia(resumoDeContas(contas, movs, []), "2026-10-31");
    const c = fech.find((f) => f.conta.id === "caixa")!;
    const b = fech.find((f) => f.conta.id === "banco")!;
    expect(c.saidas).toBe(0);
    expect(saidaBRL(c.saidas)).toBe("R$ 0,00");
    expect(b.saidas).toBe(0);
    expect(saidaBRL(b.saidas)).toBe("R$ 0,00");
    expect(b.inicial).toBe(6000);
    expect(b.entradas).toBe(200);
    expect(b.final).toBe(6200);
    expect(c.final).toBe(1000);
  });

  it("um dia com despesa mostra a saída com um único sinal de menos", () => {
    const movs = movimentosDeContas({
      contas,
      vendas: [],
      despesas: [{ id: "d1", data: "2026-10-31", descricao: "Uber", tipo: "Transporte", valor: 50, conta: "caixa" }],
      transf: [],
    });
    const fech = fechamentoDoDia(resumoDeContas(contas, movs, []), "2026-10-31");
    const c = fech.find((f) => f.conta.id === "caixa")!;
    expect(c.saidas).toBe(50);
    expect(saidaBRL(c.saidas)).toBe("-R$ 50,00");
    expect(c.final).toBe(950);
    expect(c.variacao).toBe(-50);
  });
});
