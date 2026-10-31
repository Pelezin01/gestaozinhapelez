import { describe, expect, it } from "vitest";
import { movimentacoes, totaisMov, margemDe, operacaoDe } from "@/lib/movements";
import { criarCambio, criarCambioDireto } from "@/lib/exchange";

let n = 0; const id = () => "m" + ++n;
const direto = criarCambioDireto({ data: "2026-10-31", dolares: 1000, compra: 5.32, venda: 5.42, conta: "bc" }, id).venda;
const normal = criarCambio({ data: "2026-10-31", dolares: 1000, compra: 5.42, venda: 5.52, contaEntrada: "bc", contaRepasse: "bc" }, id).venda;

describe("movimentações", () => {
  it("câmbio direto conta R$ 5.420 movimentados e R$ 100 de lucro", () => {
    const t = totaisMov(movimentacoes([direto], []));
    expect(t.vendido).toBeCloseTo(5420); expect(t.foraDaConta).toBeCloseTo(5320); expect(t.lucro).toBeCloseTo(100);
  });
  it("lançamentos antigos sem valor bruto usam as cotações da descrição", () => {
    const { bruto: _b, ...antigo } = direto;
    expect(totaisMov(movimentacoes([antigo], [])).vendido).toBeCloseTo(5420);
  });
  it("soma vendas e despesas; lucro = vendas − custo − despesas", () => {
    const t = totaisMov(movimentacoes([direto, normal], [{ id: "d", data: "2026-10-31", descricao: "Aluguel", tipo: "Aluguel", valor: 50 }]));
    expect(t.vendido).toBeCloseTo(10940); expect(t.despesas).toBe(50); expect(t.total).toBeCloseTo(10990); expect(t.lucro).toBeCloseTo(150);
  });
});

const camiseta = { id: "p1", data: "2026-10-31", produto: "Camiseta", categoria: "Físico", qtd: 2, preco: 50, custo: 30 };

describe("margem e tipo de operação", () => {
  it("câmbio direto é operação de câmbio com margem de 100 sobre 5.420", () => {
    const m = movimentacoes([direto], [])[0]!;
    expect(m.operacao).toBe("cambio");
    expect(margemDe(m)).toBeCloseTo(100 / 5420, 6);
  });
  it("câmbio com dinheiro na conta é operação de câmbio, não venda comum", () => {
    const m = movimentacoes([normal], [])[0]!;
    expect(m.operacao).toBe("cambio");
    expect(margemDe(m)).toBeCloseTo(100 / 5520, 6);
  });
  it("venda de produto é venda comum com margem de 40%", () => {
    const m = movimentacoes([camiseta], [])[0]!;
    expect(operacaoDe(camiseta)).toBe("venda");
    expect(m.operacao).toBe("venda");
    expect(margemDe(m)).toBeCloseTo(0.4, 6);
  });
  it("despesa não tem margem própria e o total usa lucro ÷ volume vendido", () => {
    const ms = movimentacoes([camiseta], [{ id: "d", data: "2026-10-31", descricao: "Aluguel", tipo: "Aluguel", valor: 50 }]);
    expect(margemDe(ms.find((m) => m.operacao === "despesa")!)).toBeNull();
    const t = totaisMov(ms);
    expect(t.vendido).toBeCloseTo(100);
    expect(t.margem).toBeCloseTo(-10 / 100, 6);
  });
  it("filtrar por operação deixa só o câmbio no fechamento", () => {
    const soCambio = movimentacoes([camiseta, direto], []).filter((m) => m.operacao === "cambio");
    const t = totaisMov(soCambio);
    expect(t.vendido).toBeCloseTo(5420);
    expect(t.lucro).toBeCloseTo(100);
    expect(t.margem).toBeCloseTo(100 / 5420, 6);
  });
});
