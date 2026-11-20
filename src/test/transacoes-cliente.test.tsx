import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TransacoesTab, type TxVenda } from "@/components/transacoes";

const venda: TxVenda = { id: "v1", data: "2026-11-10", produto: "Camiseta", categoria: "Físico", qtd: 2, preco: 50, custo: 20, conta: "c1", forma: "Pix", cliente: "Joao" };
const recebida: TxVenda = { id: "pg1", data: "2026-11-12", produto: "Boné", categoria: "Físico", qtd: 1, preco: 30, custo: 10, conta: "c1", forma: "Pix", cliente: "Bia" };

function montar() {
  const onEditVenda = vi.fn(), onEditClienteFiado = vi.fn();
  render(<TransacoesTab vendas={[venda]} recebidas={[recebida]} vendasMkt={[]} despesas={[]} despMkt={[]} transf={[]}
    contas={[{ id: "c1", nome: "Caixa" }]} contaPadrao="c1" categorias={["Físico"]} tipos={[]} formas={["Pix"]} noPeriodo={() => true}
    onEditVenda={onEditVenda} onDelVenda={vi.fn()} onEditDespesa={vi.fn()} onDelDespesa={vi.fn()} onDelTransf={vi.fn()}
    clientes={["Ana", "Joao"]} onEditClienteFiado={onEditClienteFiado} />);
  return { onEditVenda, onEditClienteFiado };
}

describe("editar cliente em Transações", () => {
  it("mostra o cliente na linha e troca o cliente de uma venda sem mexer no resto", () => {
    const { onEditVenda } = montar();
    expect(screen.getByText("Venda · Joao")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Editar transação" }));
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "João Silva" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(onEditVenda).toHaveBeenCalledWith({ ...venda, cliente: "João Silva" });
  });

  it("troca o cliente de um recebimento de fiado pela conta a receber", () => {
    const { onEditClienteFiado } = montar();
    fireEvent.click(screen.getByRole("button", { name: "Editar cliente" }));
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Beatriz" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(onEditClienteFiado).toHaveBeenCalledWith("pg1", "Beatriz");
  });

  it("encontra a transação buscando pelo cliente", () => {
    montar();
    fireEvent.change(screen.getByPlaceholderText("Buscar transações..."), { target: { value: "bia" } });
    expect(screen.queryByText("Camiseta")).toBeNull();
    expect(screen.getByText("Boné")).toBeTruthy();
  });
});
