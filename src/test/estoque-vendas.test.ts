import { describe, expect, it } from "vitest";
import { ajustarEdicao, baixarAoRestaurar, baixarEstoque, devolverEstoque, SEM_BAIXA } from "@/lib/estoque-vendas";

const estoque = [{ id: "t", produto: "trem", qtd: 1 }, { id: "v", produto: "Vela", qtd: 10 }];

describe("estoque acompanha as vendas", () => {
  it("vender desconta e guarda quanto saiu", () => {
    const r = baixarEstoque(estoque, "trem", 1);
    expect(r.estoque[0]?.qtd).toBe(0);
    expect(r.baixa).toEqual({ produtoId: "t", qtd: 1 });
  });
  it("apagar a venda devolve ao estoque (o caso do produto trem)", () => {
    const { estoque: depois, baixa } = baixarEstoque(estoque, "trem", 1);
    const r = devolverEstoque(depois, { produto: "trem", qtd: 1, baixa });
    expect(r.estoque[0]?.qtd).toBe(1);
    expect(r).toMatchObject({ devolvido: 1, produto: "trem" });
  });
  it("devolve só o que realmente saiu quando o estoque não dava", () => {
    const { estoque: depois, baixa } = baixarEstoque(estoque, "trem", 3); // only 1 in stock
    expect(baixa?.qtd).toBe(1);
    expect(devolverEstoque(depois, { produto: "trem", qtd: 3, baixa }).estoque[0]?.qtd).toBe(1);
  });
  it("devolve pelo produto certo mesmo se o nome mudou", () => {
    const { estoque: depois, baixa } = baixarEstoque(estoque, "trem", 1);
    const renomeado = depois.map((e) => (e.id === "t" ? { ...e, produto: "Trem elétrico" } : e));
    expect(devolverEstoque(renomeado, { produto: "trem", qtd: 1, baixa }).estoque[0]).toMatchObject({ produto: "Trem elétrico", qtd: 1 });
  });
  it("vendas antigas (sem registro) devolvem pelo nome, como foram descontadas", () => {
    expect(devolverEstoque([{ id: "t", produto: "trem", qtd: 0 }], { produto: "trem", qtd: 2 }).estoque[0]?.qtd).toBe(2);
  });
  it("venda sem produto cadastrado não mexe no estoque", () => {
    expect(baixarEstoque(estoque, "Serviço avulso", 1)).toEqual({ estoque, baixa: undefined });
    expect(devolverEstoque(estoque, { produto: "Serviço avulso", qtd: 1 })).toEqual({ estoque, devolvido: 0 });
  });
  it("vendas que não mexeram no estoque (ex.: conciliação) não devolvem nada", () => {
    expect(devolverEstoque(estoque, { produto: "trem", qtd: 1, baixa: SEM_BAIXA })).toEqual({ estoque, devolvido: 0 });
    expect(baixarAoRestaurar(estoque, { produto: "trem", qtd: 1, baixa: SEM_BAIXA }).estoque).toBe(estoque);
  });
  it("restaurar da lixeira desconta de novo", () => {
    const r = baixarAoRestaurar(estoque, { produto: "trem", qtd: 1, baixa: { produtoId: "t", qtd: 1 } });
    expect(r.estoque[0]?.qtd).toBe(0);
    expect(r.venda.baixa).toEqual({ produtoId: "t", qtd: 1 });
    expect(baixarAoRestaurar(estoque, { produto: "Serviço", qtd: 1, baixa: undefined }).venda.baixa).toEqual(SEM_BAIXA);
  });
  it("editar a quantidade ajusta só a diferença", () => {
    const { estoque: e1, baixa } = baixarEstoque(estoque, "Vela", 3); // 10 → 7
    const r = ajustarEdicao(e1, { produto: "Vela", qtd: 3, baixa }, { produto: "Vela", qtd: 5, baixa });
    expect(r.estoque[1]?.qtd).toBe(5);
    expect(r.venda.baixa).toEqual({ produtoId: "v", qtd: 5 });
  });
  it("trocar o produto de uma venda devolve um e desconta o outro", () => {
    const { estoque: e1, baixa } = baixarEstoque(estoque, "Vela", 2);
    const r = ajustarEdicao(e1, { produto: "Vela", qtd: 2, baixa }, { produto: "trem", qtd: 1, baixa });
    expect(r.estoque.map((e) => e.qtd)).toEqual([0, 10]);
    expect(r.venda.baixa).toEqual({ produtoId: "t", qtd: 1 });
  });
});
