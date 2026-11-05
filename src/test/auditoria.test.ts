import { describe, expect, it } from "vitest";
import { camposAlterados, diasRestantes, diferencas, limparLixeira, mudancasDaLista, paraLixeira, registrar, LIMITE_HISTORICO, type ItemLixeira } from "@/lib/auditoria";

const v = (id: string, qtd = 1) => ({ id, produto: "Vela", qtd, preco: 10, custo: 4, data: "2026-11-01", categoria: "Físico" });
let n = 0; const id = () => "h" + ++n;

describe("histórico de alterações", () => {
  it("detecta criação, edição e exclusão", () => {
    const d = diferencas([v("a"), v("b")], [v("a", 2), v("c")]);
    expect(d.criados.map((x) => x.id)).toEqual(["c"]);
    expect(d.editados.map((x) => x.depois.id)).toEqual(["a"]);
    expect(d.excluidos.map((x) => x.id)).toEqual(["b"]);
  });
  it("não registra nada quando a lista não mudou", () => {
    expect(mudancasDaLista("vendas", [v("a")], [v("a")])).toEqual([]);
  });
  it("descreve o que mudou numa edição", () => {
    const [m] = mudancasDaLista("vendas", [v("a", 1)], [v("a", 3)]);
    expect(m?.acao).toBe("editou");
    expect(m?.detalhe).toBe("quantidade: 1 → 3");
    expect(camposAlterados({ preco: 10 }, { preco: 12.5 })).toContain("R$");
    expect(camposAlterados({ qtd: 10 }, { qtd: 7 }, "estoque")).toBe("estoque: 10 → 7");
  });
  it("marca como restaurado o que volta da lixeira", () => {
    const [m] = mudancasDaLista("vendas", [], [v("a")], new Set(["a"]));
    expect(m?.acao).toBe("restaurou");
  });
  it("grava quem, quando e o valor, mais recente primeiro, com limite", () => {
    const h = registrar([], mudancasDaLista("vendas", [], [v("a", 2)]), "eu@x.com", "2026-11-05T10:00:00.000Z", id);
    expect(h[0]).toMatchObject({ usuario: "eu@x.com", acao: "criou", area: "vendas", descricao: "Vela ×2", valor: 20 });
    const muitos = Array.from({ length: LIMITE_HISTORICO }, (_, i) => ({ ...h[0]!, id: "x" + i }));
    expect(registrar(muitos, mudancasDaLista("vendas", [], [v("z")]), "eu", "t", id)).toHaveLength(LIMITE_HISTORICO);
  });
});

describe("lixeira", () => {
  const agora = "2026-11-05T12:00:00.000Z";
  it("guarda o registro excluído completo para restaurar", () => {
    const l = paraLixeira([], mudancasDaLista("vendas", [v("a")], []), "eu", agora, id);
    expect(l).toHaveLength(1);
    expect(l[0]?.item).toEqual(v("a"));
    expect(l[0]?.area).toBe("vendas");
  });
  it("não duplica o mesmo registro na lixeira", () => {
    const m = mudancasDaLista("vendas", [v("a")], []);
    const l = paraLixeira([], m, "eu", agora, id);
    expect(paraLixeira(l, m, "eu", agora, id)).toBe(l);
  });
  it("ignora criações e edições", () => {
    expect(paraLixeira([], mudancasDaLista("vendas", [v("a")], [v("a", 2), v("b")]), "eu", agora, id)).toEqual([]);
  });
  it("apaga de vez depois de 30 dias", () => {
    const item = (dias: number): ItemLixeira => ({ id: "l" + dias, area: "vendas", item: { id: "a" }, descricao: "", excluidoEm: new Date(new Date(agora).getTime() - dias * 86400000).toISOString(), usuario: "" });
    const l = [item(1), item(29), item(31)];
    expect(limparLixeira(l, agora).map((x) => x.id)).toEqual(["l1", "l29"]);
    expect(diasRestantes(item(1), agora)).toBe(29);
    const semVelhos = [item(1)];
    expect(limparLixeira(semVelhos, agora)).toBe(semVelhos);
  });
});
