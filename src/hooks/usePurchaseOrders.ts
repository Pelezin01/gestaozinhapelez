import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type PurchaseOrderStatus = "pending" | "delivered" | "lost";

export type PurchaseOrderItem = {
  id: string;
  user_id: string;
  purchase_order_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  delivered_quantity: number;
  unit_price: number;
  total: number;
  created_at: string;
};

export type PurchaseOrder = {
  id: string;
  user_id: string;
  supplier: string | null;
  order_date: string;
  delivery_date: string | null;
  status: PurchaseOrderStatus;
  total: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  purchase_order_items?: PurchaseOrderItem[];
};

export type PurchaseOrderInput = {
  supplier?: string | null;
  order_date: string;
  delivery_date?: string | null;
  status: PurchaseOrderStatus;
  notes?: string | null;
  items: Array<{
    product_id?: string | null;
    product_name: string;
    quantity: number;
    delivered_quantity?: number;
    unit_price: number;
    total: number;
  }>;
};

export function usePurchaseOrders() {
  const qc = useQueryClient();
  const db = supabase as any;

  const { data: orders = [], isLoading, isSuccess } = useQuery<PurchaseOrder[]>({
    queryKey: ["purchase_orders"],
    queryFn: async () => {
      const { data, error } = await db
        .from("purchase_orders")
        .select("*, purchase_order_items(*)")
        .order("order_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const addOrder = useMutation({
    mutationFn: async (input: PurchaseOrderInput) => {
      const total = input.items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
      const { data: order, error } = await db
        .from("purchase_orders")
        .insert({
                    supplier: input.supplier || null,
          order_date: input.order_date,
          delivery_date: input.delivery_date || null,
          status: input.status,
          notes: input.notes || null,
          total,
        })
        .select()
        .single();
      if (error) throw error;

      if (input.items.length > 0) {
        const { error: e2 } = await db.from("purchase_order_items").insert(
          input.items.map((it) => ({
                        purchase_order_id: order.id,
            product_id: it.product_id || null,
            product_name: it.product_name,
            quantity: it.quantity,
            delivered_quantity: it.delivered_quantity ?? 0,
            unit_price: it.unit_price,
            total: it.total,
          }))
        );
        if (e2) throw e2;
      }
      return order;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["purchase_orders"] });
      toast.success("Pedido cadastrado");
    },
    onError: (e: any) => toast.error("Erro ao cadastrar pedido: " + (e.message || "")),
  });

  const updateOrder = useMutation({
    mutationFn: async ({ id, ...input }: PurchaseOrderInput & { id: string }) => {
      const total = input.items.reduce((sum, it) => sum + (Number(it.total) || 0), 0);
      const { error } = await db
        .from("purchase_orders")
        .update({
          supplier: input.supplier || null,
          order_date: input.order_date,
          delivery_date: input.delivery_date || null,
          status: input.status,
          notes: input.notes || null,
          total,
        })
        .eq("id", id);
      if (error) throw error;

      await db.from("purchase_order_items").delete().eq("purchase_order_id", id);
      if (input.items.length > 0) {
        const { error: e2 } = await db.from("purchase_order_items").insert(
          input.items.map((it) => ({
                        purchase_order_id: id,
            product_id: it.product_id || null,
            product_name: it.product_name,
            quantity: it.quantity,
            delivered_quantity: it.delivered_quantity ?? 0,
            unit_price: it.unit_price,
            total: it.total,
          }))
        );
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["purchase_orders"] });
      toast.success("Pedido atualizado");
    },
    onError: (e: any) => toast.error("Erro ao atualizar pedido: " + (e.message || "")),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: PurchaseOrderStatus }) => {
      const { error } = await db.from("purchase_orders").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["purchase_orders"] });
      toast.success("Status atualizado");
    },
    onError: () => toast.error("Erro ao atualizar status"),
  });

  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from("purchase_orders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["purchase_orders"] });
      toast.success("Pedido removido");
    },
    onError: () => toast.error("Erro ao remover pedido"),
  });

  return { orders, isLoading, isSuccess, addOrder, updateOrder, updateStatus, deleteOrder };
}
