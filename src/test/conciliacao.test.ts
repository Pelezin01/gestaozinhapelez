import { describe, expect, it } from "vitest";
import { conciliar, dataBR, decodificar, detectarColunas, lerCSV, lerOFX, linhasDoCSV, valorBR } from "@/lib/conciliacao";

describe("leitura de valores e datas", () => {
  it("entende os formatos de valor dos bancos", () => {
    expect(valorBR("1.234,56")).toBe(1234.56);
    expect(valorBR("-1.234,56")).toBe(-1234.56);
    expect(valorBR("R$ 1.234,56")).toBe(1234.56);
    expect(valorBR("-R$ 50,00")).toBe(-50);
    expect(valorBR("(10,00)")).toBe(-10);
    expect(valorBR("1234.56")).toBe(1234.56);
    expect(valorBR("1,234.56")).toBe(1234.56);
    expect(valorBR("150,00 D")).toBe(-150);
    expect(valorBR("150,00 C")).toBe(150);
    expect(valorBR("abc")).toBeNaN();
  });
  it("entende as datas", () => {
    expect(dataBR("05/11/2026")).toBe("2026-11-05");
    expect(dataBR("5/1/26")).toBe("2026-01-05");
    expect(dataBR("2026-11-05")).toBe("2026-11-05");
    expect(dataBR("20261105120000[-3:BRT]")).toBe("2026-11-05");
    expect(dataBR("ontem")).toBe("");
  });
  it("decodifica arquivos em UTF-8 e no padrão antigo do Windows", () => {
    expect(decodificar(new TextEncoder().encode("Pagamento à vista").buffer)).toBe("Pagamento à vista");
    expect(decodificar(new Uint8Array([0x50, 0x49, 0x58, 0x20, 0xe0]).buffer)).toBe("PIX à");
  });
});

const OFX = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261103100000[-3:BRT]<TRNAMT>150.00<FITID>A1<MEMO>PIX RECEBIDO ANA</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261104<TRNAMT>-80,50<FITID>A2<NAME>ENEL<MEMO>CONTA DE LUZ</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe("extrato OFX", () => {
  it("lê as transações", () => {
    expect(lerOFX(OFX)).toEqual([
      { id: "A1", data: "2026-11-03", descricao: "PIX RECEBIDO ANA", valor: 150 },
      { id: "A2", data: "2026-11-04", descricao: "ENEL · CONTA DE LUZ", valor: -80.5 },
    ]);
  });
});

describe("extrato CSV", () => {
  it("detecta separador, cabeçalho e colunas", () => {
    const t = lerCSV('Data;Histórico;Valor\n03/11/2026;"PIX; Ana";150,00\n04/11/2026;Luz;-80,50\n');
    const { mapa, temCabecalho } = detectarColunas(t);
    expect(temCabecalho).toBe(true);
    expect(mapa).toEqual({ data: 0, descricao: 1, valor: 2 });
    const l = linhasDoCSV(t, mapa, temCabecalho);
    expect(l.map((x) => [x.data, x.descricao, x.valor])).toEqual([["2026-11-03", "PIX; Ana", 150], ["2026-11-04", "Luz", -80.5]]);
    expect(new Set(l.map((x) => x.id)).size).toBe(2);
  });
  it("aceita colunas separadas de crédito e débito", () => {
    const t = lerCSV("Data,Descrição,Crédito,Débito\n03/11/2026,Venda,150,\n04/11/2026,Luz,,80.5\n");
    const { mapa, temCabecalho } = detectarColunas(t);
    expect(linhasDoCSV(t, mapa, temCabecalho).map((x) => x.valor)).toEqual([150, -80.5]);
  });
  it("funciona sem cabeçalho", () => {
    const t = lerCSV("03/11/2026;Venda;150,00\n");
    const { mapa, temCabecalho } = detectarColunas(t);
    expect(temCabecalho).toBe(false);
    expect(linhasDoCSV(t, mapa, temCabecalho)).toHaveLength(1);
  });
});

describe("conciliação", () => {
  const extrato = [
    { id: "e1", data: "2026-11-03", descricao: "PIX Ana", valor: 150 },
    { id: "e2", data: "2026-11-04", descricao: "Luz", valor: -80.5 },
    { id: "e3", data: "2026-11-04", descricao: "Tarifa", valor: -12 },
  ];
  const movs = [
    { id: "m1", conta: "b", data: "2026-11-02", nome: "Venda vela", valor: 150 },
    { id: "m2", conta: "b", data: "2026-11-04", nome: "Conta de luz", valor: -80.5 },
    { id: "m3", conta: "b", data: "2026-11-04", nome: "Venda não está no banco", valor: 99 },
    { id: "m4", conta: "b", data: "2026-09-01", nome: "Fora do período", valor: 5 },
  ];
  it("casa valor igual com data próxima e separa as sobras", () => {
    const r = conciliar(extrato, movs);
    expect(r.pares.map((p) => [p.linha.id, p.mov.id])).toEqual([["e2", "m2"], ["e1", "m1"]]);
    expect(r.soExtrato.map((l) => l.id)).toEqual(["e3"]);
    expect(r.soSistema.map((m) => m.id)).toEqual(["m3"]);
  });
  it("não casa datas muito distantes nem usa o mesmo lançamento duas vezes", () => {
    const r = conciliar([{ id: "x", data: "2026-11-20", descricao: "", valor: 150 }, { id: "y", data: "2026-11-03", descricao: "", valor: 150 }], movs);
    expect(r.pares.map((p) => p.linha.id)).toEqual(["y"]);
  });
  it("respeita pares confirmados antes", () => {
    const r = conciliar(extrato, movs, { m3: "e3" });
    expect(r.pares.find((p) => p.mov.id === "m3")).toMatchObject({ confirmado: true, linha: { id: "e3" } });
  });
});
