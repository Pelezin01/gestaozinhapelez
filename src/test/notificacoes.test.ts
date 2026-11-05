import { afterEach, describe, expect, it, vi } from "vitest";
import { mudancasDaLista } from "@/lib/auditoria";
import { foiOUsuario, mensagemDasMudancas, rastrearInteracao } from "@/lib/notificacoes";
import type { ContaPagar } from "@/lib/contas-pagar";

const venda = (id: string, qtd = 1) => ({ id, produto: "Vela", qtd, preco: 10, custo: 4, data: "2026-11-05", categoria: "Físico" });

describe("mensagens de confirmação", () => {
  it("criar, editar, excluir e restaurar um item", () => {
    expect(mensagemDasMudancas(mudancasDaLista("vendas", [], [venda("a")]))).toMatchObject({ tipo: "sucesso", titulo: "Salvo", descricao: "Venda: Vela ×1" });
    expect(mensagemDasMudancas(mudancasDaLista("vendas", [venda("a")], [venda("a", 3)]))).toMatchObject({ titulo: "Alteração salva", descricao: "Venda: Vela ×3 (quantidade: 1 → 3)" });
    const exc = mensagemDasMudancas(mudancasDaLista("vendas", [venda("a")], []))!;
    expect(exc).toMatchObject({ tipo: "info", titulo: "Excluído", descricao: "Venda: Vela ×1. Fica 30 dias na lixeira." });
    expect(exc.desfazer?.item.id).toBe("a");
    expect(mensagemDasMudancas(mudancasDaLista("vendas", [], [venda("a")], new Set(["a"])))?.titulo).toBe("Restaurado");
    expect(mensagemDasMudancas([])).toBeNull();
  });
  it("pagar e desfazer pagamento viram uma mensagem só", () => {
    const conta: ContaPagar = { id: "c", descricao: "Luz", valor: 90, vencimento: "2026-11-10", tipo: "Outros" };
    const pago = [...mudancasDaLista("pagar", [conta], [{ ...conta, pagoEm: "2026-11-05", despesaId: "d" }]), ...mudancasDaLista("despesas", [], [{ id: "d", descricao: "Luz", tipo: "Outros", valor: 90, data: "2026-11-05" }])];
    expect(mensagemDasMudancas(pago)).toMatchObject({ titulo: "Pagamento registrado" });
    const desfeito = mudancasDaLista("pagar", [{ ...conta, pagoEm: "2026-11-05", despesaId: "d" }], [conta]);
    expect(mensagemDasMudancas(desfeito)).toMatchObject({ titulo: "Pagamento desfeito", descricao: "Luz voltou a ficar em aberto." });
    // Undoing a payment also sends its expense to the trash: the message offers to bring it back.
    const comDespesa = [...desfeito, ...mudancasDaLista("despesas", [{ id: "d", descricao: "Luz", tipo: "Outros", valor: 90, data: "2026-11-05" }], [])];
    expect(mensagemDasMudancas(comDespesa)?.desfazer?.item.id).toBe("d");
  });
  it("apagar uma venda que devolveu estoque fala das duas coisas e mantém o Desfazer", () => {
    const trem = { id: "v", produto: "trem", qtd: 1, preco: 50, custo: 20, data: "2026-11-05", categoria: "Físico" };
    const m = [...mudancasDaLista("vendas", [trem], []), ...mudancasDaLista("estoque", [{ id: "t", produto: "trem", qtd: 0 }], [{ id: "t", produto: "trem", qtd: 1 }])];
    const msg = mensagemDasMudancas(m)!;
    expect(msg).toMatchObject({ titulo: "Excluído", descricao: "Venda: trem ×1. Fica 30 dias na lixeira. Estoque de trem: 0 → 1." });
    expect(msg.desfazer?.item.id).toBe("v");
  });
  it("trocar o tipo de uma retirada explica o efeito no lucro", () => {
    const pro = { id: "r", data: "2026-11-05", descricao: "pro labore · Ana", tipo: "pro labore", valor: 300 };
    const dist = { ...pro, descricao: "distribuição de lucros · Ana", tipo: "distribuição de lucros" };
    expect(mensagemDasMudancas(mudancasDaLista("despesas", [pro], [dist]))).toMatchObject({ titulo: "Retirada reclassificada", descricao: "Ana: agora é distribuição de lucros e não diminui o lucro." });
    expect(mensagemDasMudancas(mudancasDaLista("despesas", [dist], [pro]))?.descricao).toBe("Ana: agora é pró-labore e diminui o lucro.");
  });
  it("várias mudanças juntas", () => {
    expect(mensagemDasMudancas(mudancasDaLista("vendas", [venda("a"), venda("b")], []))).toMatchObject({ titulo: "2 itens excluídos" });
    expect(mensagemDasMudancas([...mudancasDaLista("vendas", [], [venda("a")]), ...mudancasDaLista("estoque", [{ id: "p", produto: "Vela", qtd: 5 }], [{ id: "p", produto: "Vela", qtd: 4 }])]))
      .toMatchObject({ titulo: "Salvo", descricao: "Venda: Vela ×1. Estoque de Vela: 5 → 4." });
    expect(mensagemDasMudancas([...mudancasDaLista("vendas", [], [venda("a")]), ...mudancasDaLista("contas", [], [{ id: "c", nome: "Banco" }])]))
      .toMatchObject({ titulo: "2 alterações salvas", descricao: "Venda, Conta" });
  });
});

describe("só avisa o que o usuário fez", () => {
  afterEach(() => vi.useRealTimers());
  it("mudança logo depois de um clique conta; muito depois, não", () => {
    vi.useFakeTimers();
    rastrearInteracao();
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(foiOUsuario()).toBe(true);
    vi.advanceTimersByTime(10000);
    expect(foiOUsuario()).toBe(false);
  });
});
