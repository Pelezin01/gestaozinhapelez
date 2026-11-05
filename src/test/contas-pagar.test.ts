import { describe, expect, it } from "vitest";
import { carregarRecorrentes, desfazerPagamento, gerarRecorrentes, mesesDevidos, ocorrenciasFuturas, pagarConta, reabrirPorExclusao, religarDespesa, statusPagar, vencendo, vencimentoNoMes, type ContaPagar, type Recorrente } from "@/lib/contas-pagar";

let n = 0; const id = () => "id" + ++n;
const rec = (p: Partial<Recorrente> = {}): Recorrente => ({ id: "r1", descricao: "Aluguel", valor: 1200, dia: 10, tipo: "Aluguel", inicio: "2026-09", ativo: true, gerados: [], ...p });
const conta = (p: Partial<ContaPagar> = {}): ContaPagar => ({ id: "c1", descricao: "Luz", valor: 300, vencimento: "2026-11-10", tipo: "Outros", ...p });

describe("contas a pagar", () => {
  it("classifica vencida, vence hoje, a vencer e paga", () => {
    expect(statusPagar(conta({ vencimento: "2026-11-01" }), "2026-11-05")).toBe("vencida");
    expect(statusPagar(conta({ vencimento: "2026-11-05" }), "2026-11-05")).toBe("vence-hoje");
    expect(statusPagar(conta(), "2026-11-05")).toBe("a-vencer");
    expect(statusPagar(conta({ vencimento: "2026-11-01", pagoEm: "2026-11-02" }), "2026-11-05")).toBe("paga");
  });
  it("lista as que vencem em até 7 dias, incluindo atrasadas", () => {
    const l = [conta({ id: "a", vencimento: "2026-11-01" }), conta({ id: "b", vencimento: "2026-11-12" }), conta({ id: "c", vencimento: "2026-11-30" }), conta({ id: "d", vencimento: "2026-11-02", pagoEm: "x" })];
    expect(vencendo(l, "2026-11-05").map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("pagar cria uma despesa ligada e desfazer remove o vínculo", () => {
    const r = pagarConta(conta({ fornecedor: "Enel" }), "2026-11-05", "banco", "Pix", id);
    expect(r.despesa).toMatchObject({ data: "2026-11-05", descricao: "Luz · Enel", tipo: "Outros", valor: 300, conta: "banco", forma: "Pix" });
    expect(r.conta.pagoEm).toBe("2026-11-05");
    expect(r.conta.despesaId).toBe(r.despesa.id);
    const d = desfazerPagamento(r.conta);
    expect(d.pagoEm).toBeUndefined();
    expect(d.despesaId).toBeUndefined();
  });
  it("excluir a despesa reabre a conta, e restaurar a despesa paga a conta de novo", () => {
    const { conta: paga, despesa } = pagarConta(conta(), "2026-11-05", "banco", "Pix", id);
    const aberta = reabrirPorExclusao(paga);
    expect(aberta).toMatchObject({ despesaExcluida: despesa.id });
    expect(aberta.pagoEm).toBeUndefined();
    const [volta] = religarDespesa([aberta], despesa);
    expect(volta).toMatchObject({ pagoEm: "2026-11-05", despesaId: despesa.id });
    expect(volta?.despesaExcluida).toBeUndefined();
    const outras = [conta({ id: "x" })];
    expect(religarDespesa(outras, despesa)).toBe(outras);
  });
});

describe("recorrentes", () => {
  it("dia 31 vira o último dia do mês", () => {
    expect(vencimentoNoMes("2026-02", 31)).toBe("2026-02-28");
    expect(vencimentoNoMes("2026-11", 5)).toBe("2026-11-05");
  });
  it("gera uma conta por mês desde o início até o mês atual", () => {
    const r = gerarRecorrentes([rec()], [], "2026-11", id)!;
    expect(r.pagar.map((c) => c.vencimento)).toEqual(["2026-09-10", "2026-10-10", "2026-11-10"]);
    expect(r.recs[0]?.gerados).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(r.pagar.every((c) => c.recorrenteId === "r1" && c.valor === 1200)).toBe(true);
  });
  it("não gera de novo um mês já gerado, mesmo se a conta foi excluída", () => {
    expect(gerarRecorrentes([rec({ gerados: ["2026-09", "2026-10", "2026-11"] })], [], "2026-11", id)).toBeNull();
  });
  it("respeita término e pausa", () => {
    expect(mesesDevidos(rec({ fim: "2026-10" }), "2026-12")).toEqual(["2026-09", "2026-10"]);
    expect(mesesDevidos(rec({ ativo: false }), "2026-12")).toEqual([]);
  });
  it("prevê meses futuros ainda não gerados", () => {
    const o = ocorrenciasFuturas([rec({ gerados: ["2026-09", "2026-10", "2026-11"] })], "2026-11-05", "2027-01-31");
    expect(o.map((x) => x.vencimento)).toEqual(["2026-12-10", "2027-01-10"]);
  });
  it("lê dados antigos ou corrompidos sem quebrar", () => {
    expect(carregarRecorrentes("lixo")).toEqual([]);
    expect(carregarRecorrentes('[{"id":"r","valor":"10"}]')[0]).toMatchObject({ valor: 10, gerados: [], ativo: true });
  });
});
