import { describe, it, expect } from "vitest";
import { reconciliarEstoque } from "@/lib/order-stock";

const est = [{ id: "v", produto: "Vela", qtd: 10 }];
const ped = (status: string, q: number) => [{ id: "p1", status, purchase_order_items: [{ product_id: "v", product_name: "Vela", delivered_quantity: q }] }];

describe("baixa de estoque por pedido entregue", () => {
  it("desconta a quantidade entregue uma única vez", () => {
    const r = reconciliarEstoque(ped("delivered", 3), est, {})!;
    expect(r.estoque[0]?.qtd).toBe(7);
    expect(reconciliarEstoque(ped("delivered", 3), r.estoque, r.aplicado)).toBeNull();
  });
  it("devolve ao estoque se o pedido deixa de estar entregue ou é excluído", () => {
    const r = reconciliarEstoque(ped("delivered", 3), est, {})!;
    expect(reconciliarEstoque(ped("pending", 3), r.estoque, r.aplicado)!.estoque[0]?.qtd).toBe(10);
    expect(reconciliarEstoque([], r.estoque, r.aplicado)!.estoque[0]?.qtd).toBe(10);
  });
  it("ajusta só a diferença quando a quantidade entregue muda", () => {
    const r = reconciliarEstoque(ped("delivered", 3), est, {})!;
    expect(reconciliarEstoque(ped("delivered", 5), r.estoque, r.aplicado)!.estoque[0]?.qtd).toBe(5);
  });
});
