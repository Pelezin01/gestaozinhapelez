import { describe, expect, it } from "vitest";
import { entradaEstoque } from "@/lib/stock-entry";

describe("entradaEstoque", () => {
  it("soma a quantidade e calcula o custo médio ponderado", () => {
    expect(entradaEstoque({ qtd: 10, custo: 5 }, 10, 70)).toEqual({ qtd: 20, custo: 6 });
  });
  it("sem custo informado mantém o custo atual", () => {
    expect(entradaEstoque({ qtd: 2, custo: 5 }, 3, 0)).toEqual({ qtd: 5, custo: 5 });
  });
});
