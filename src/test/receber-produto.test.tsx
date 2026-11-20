import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CatsCtx, ContasCtx, FormasCtx } from "@/components/painel/contextos";
import { ReceberTab } from "@/components/painel/receber";
import type { Estoque } from "@/components/painel/tipos";

const estoque: Estoque[] = [{ id: "p1", produto: "Camiseta", qtd: 10, custo: 20, preco: 50 }];

function montar() {
  const onVendaFiado = vi.fn();
  const setItens = vi.fn();
  render(
    <CatsCtx.Provider value={{ receitas: ["Físico"], despesas: [] }}>
      <ContasCtx.Provider value={[{ id: "c1", nome: "Caixa", tipo: "Caixa", inicial: 0 }]}>
        <FormasCtx.Provider value={["Pix"]}>
          <ReceberTab itens={[]} setItens={setItens} estoque={estoque} onVendaFiado={onVendaFiado} />
        </FormasCtx.Provider>
      </ContasCtx.Provider>
    </CatsCtx.Provider>,
  );
  return { onVendaFiado, setItens };
}

describe("venda fiada com produto", () => {
  it("usa o produto do estoque: preço sugerido, custo e quantidade vão para a venda", () => {
    const { onVendaFiado, setItens } = montar();
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Ana" } });
    fireEvent.change(screen.getByLabelText("Produto"), { target: { value: "p1" } });
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "3" } });
    expect((screen.getByLabelText("Valor total (R$)") as HTMLInputElement).value).toBe("150");
    fireEvent.change(screen.getByLabelText("Já pagou (R$)"), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(setItens).not.toHaveBeenCalled();
    expect(onVendaFiado).toHaveBeenCalledTimes(1);
    const [venda, fiado] = onVendaFiado.mock.calls[0]!;
    expect(venda).toMatchObject({ produto: "Camiseta", qtd: 3, preco: 50, custo: 20, categoria: "Físico", conta: "c1" });
    expect(fiado).toMatchObject({ cliente: "Ana", entrada: 50, descricao: undefined });
  });

  it("avisa quando a quantidade passa do estoque", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Produto"), { target: { value: "p1" } });
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "12" } });
    expect(screen.getByRole("alert").textContent).toContain("Só há 10");
  });

  it("sem produto continua como antes (só descrição, sem mexer no estoque)", () => {
    const { onVendaFiado, setItens } = montar();
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Bia" } });
    fireEvent.change(screen.getByLabelText("O que comprou"), { target: { value: "Serviço" } });
    fireEvent.change(screen.getByLabelText("Valor total (R$)"), { target: { value: "80" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(onVendaFiado).not.toHaveBeenCalled();
    expect(setItens).toHaveBeenCalledTimes(1);
  });
});
