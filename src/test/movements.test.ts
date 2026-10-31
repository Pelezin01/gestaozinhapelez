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
