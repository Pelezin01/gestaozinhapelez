import { useState, useMemo } from "react";
import { Plus, Search, Pencil, Trash2, ShoppingCart, Package, CheckCircle2, Clock, XCircle, AlertTriangle, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
const formatCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
import { cn } from "@/lib/utils";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { subDays, startOfMonth, endOfMonth, subMonths, format as formatDateFns, isValid } from "date-fns";
import MetricCard from "./MetricCard";
import { usePurchaseOrders, PurchaseOrder, PurchaseOrderStatus } from "@/hooks/usePurchaseOrders";

const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export type PedidoProduto = { id: string; name: string; cost_price: number; price: number };

const STATUS_META: Record<PurchaseOrderStatus, { label: string; className: string; icon: any }> = {
  pending: { label: "Pendente", className: "bg-warning/10 text-warning border-warning/20", icon: Clock },
  delivered: { label: "Entregue", className: "bg-primary/10 text-primary border-primary/20", icon: CheckCircle2 },
  lost: { label: "Perdido", className: "bg-destructive/10 text-destructive border-destructive/20", icon: XCircle },
};

type PeriodPreset = "all" | "today" | "last7" | "last30" | "thisMonth" | "lastMonth" | "custom";

const PRESET_LABELS: Record<PeriodPreset, string> = {
  all: "Todo o período",
  today: "Hoje",
  last7: "Últimos 7 dias",
  last30: "Últimos 30 dias",
  thisMonth: "Mês atual",
  lastMonth: "Mês passado",
  custom: "Intervalo personalizado",
};

type FormItem = { product_id: string; product_name: string; quantity: string; delivered_quantity: string; unit_price: string };

const emptyItem = (): FormItem => ({ product_id: "", product_name: "", quantity: "1", delivered_quantity: "0", unit_price: "0" });

export default function Pedidos({ products }: { products: PedidoProduto[] }) {
  const { orders, isLoading, addOrder, updateOrder, updateStatus, deleteOrder } = usePurchaseOrders();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("all");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PurchaseOrder | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PurchaseOrder | null>(null);

  // form state
  const [supplier, setSupplier] = useState("");
  const [orderDate, setOrderDate] = useState(todayISO());
  const [deliveryDate, setDeliveryDate] = useState("");
  const [status, setStatus] = useState<PurchaseOrderStatus>("pending");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<FormItem[]>([emptyItem()]);

  const resetForm = () => {
    setSupplier("");
    setOrderDate(todayISO());
    setDeliveryDate("");
    setStatus("pending");
    setNotes("");
    setItems([emptyItem()]);
    setEditing(null);
  };

  const openNew = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (o: PurchaseOrder) => {
    setEditing(o);
    setSupplier(o.supplier ?? "");
    setOrderDate(o.order_date);
    setDeliveryDate(o.delivery_date ?? "");
    setStatus(o.status);
    setNotes(o.notes ?? "");
    setItems(
      (o.purchase_order_items ?? []).length > 0
        ? (o.purchase_order_items ?? []).map((it) => ({
            product_id: it.product_id ?? "",
            product_name: it.product_name,
            quantity: String(it.quantity),
            delivered_quantity: String(it.delivered_quantity ?? 0),
            unit_price: String(it.unit_price),
          }))
        : [emptyItem()]
    );
    setDialogOpen(true);
  };

  const periodRange = useMemo(() => {
    const today = todayISO();
    switch (periodPreset) {
      case "today":
        return { start: today, end: today };
      case "last7":
        return { start: formatDateFns(subDays(new Date(today), 6), "yyyy-MM-dd"), end: today };
      case "last30":
        return { start: formatDateFns(subDays(new Date(today), 29), "yyyy-MM-dd"), end: today };
      case "thisMonth":
        return { start: formatDateFns(startOfMonth(new Date(today)), "yyyy-MM-dd"), end: formatDateFns(endOfMonth(new Date(today)), "yyyy-MM-dd") };
      case "lastMonth": {
        const lastMonth = subMonths(new Date(today), 1);
        return { start: formatDateFns(startOfMonth(lastMonth), "yyyy-MM-dd"), end: formatDateFns(endOfMonth(lastMonth), "yyyy-MM-dd") };
      }
      case "custom": {
        const start = customStart && isValid(new Date(customStart)) ? customStart : "";
        const end = customEnd && isValid(new Date(customEnd)) ? customEnd : "";
        return { start, end };
      }
      default:
        return { start: "", end: "" };
    }
  }, [periodPreset, customStart, customEnd, todayISO]);

  const matchesPeriod = (orderDate: string) => {
    if (!periodRange.start && !periodRange.end) return true;
    if (periodRange.start && periodRange.end) return orderDate >= periodRange.start && orderDate <= periodRange.end;
    if (periodRange.start) return orderDate >= periodRange.start;
    return orderDate <= periodRange.end;
  };

  const formTotal = useMemo(
    () =>
      items.reduce(
        (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
        0
      ),
    [items]
  );

  const updateItem = (idx: number, patch: Partial<FormItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleSelectProduct = (idx: number, productId: string) => {
    const p = products.find((x) => x.id === productId);
    updateItem(idx, {
      product_id: productId,
      product_name: p?.name ?? "",
      unit_price: p ? String(p.cost_price || p.price || 0) : (items[idx]?.unit_price ?? "0"),
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!orderDate) {
      toast.error("Informe a data do pedido");
      return;
    }
    if (deliveryDate && deliveryDate < orderDate) {
      toast.error("A data de entrega não pode ser anterior à do pedido");
      return;
    }

    const filled = items.filter((it) => it.product_name.trim() || Number(it.quantity) > 0);
    if (filled.length === 0) {
      toast.error("Adicione ao menos um produto ao pedido");
      return;
    }

    const cleanItems: Array<{ product_id: string | null; product_name: string; quantity: number; delivered_quantity: number; unit_price: number; total: number; }> = [];
    for (const it of filled) {
      const name = it.product_name.trim();
      const qty = Number(it.quantity);
      const delivered = Number(it.delivered_quantity) || 0;
      const up = Number(it.unit_price);
      if (!name) { toast.error("Todo item precisa de um nome de produto"); return; }
      if (!qty || qty <= 0) { toast.error(`Quantidade inválida para "${name}"`); return; }
      if (Number.isNaN(up) || up < 0) { toast.error(`Valor unitário inválido para "${name}"`); return; }
      if (delivered < 0 || delivered > qty) {
        toast.error(`Quantidade entregue de "${name}" deve estar entre 0 e ${qty}`);
        return;
      }
      cleanItems.push({
        product_id: it.product_id || null,
        product_name: name,
        quantity: qty,
        delivered_quantity: delivered,
        unit_price: up,
        total: qty * up,
      });
    }

    const totalQty = cleanItems.reduce((s, it) => s + it.quantity, 0);
    const totalDelivered = cleanItems.reduce((s, it) => s + it.delivered_quantity, 0);
    let finalStatus = status;
    if (status === "delivered" && totalDelivered < totalQty) {
      // mantém entregue, mas o sistema sinalizará falta visualmente
    }
    if (status === "pending" && totalDelivered > 0 && totalDelivered >= totalQty) {
      finalStatus = "delivered";
    }

    const payload = {
      supplier: supplier.trim() || null,
      order_date: orderDate,
      delivery_date: deliveryDate || null,
      status: finalStatus,
      notes: notes.trim() || null,
      items: cleanItems,
    };

    if (editing) {
      await updateOrder.mutateAsync({ id: editing.id, ...payload });
    } else {
      await addOrder.mutateAsync(payload);
    }
    setDialogOpen(false);
    resetForm();
  };

  const periodFiltered = useMemo(() => orders.filter((o) => matchesPeriod(o.order_date)), [orders, periodPreset, customStart, customEnd]);

  const filtered = useMemo(() => {
    return periodFiltered.filter((o) => {
      const matchSearch =
        !search ||
        (o.supplier ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (o.notes ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (o.purchase_order_items ?? []).some((it) =>
          it.product_name.toLowerCase().includes(search.toLowerCase())
        );
      const matchStatus = statusFilter === "all" || o.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [periodFiltered, search, statusFilter]);

  const stats = useMemo(() => {
    const total = periodFiltered.length;
    const pending = periodFiltered.filter((o) => o.status === "pending").length;
    const delivered = periodFiltered.filter((o) => o.status === "delivered").length;
    const lost = periodFiltered.filter((o) => o.status === "lost").length;
    const value = periodFiltered
      .filter((o) => o.status === "pending")
      .reduce((s, o) => s + Number(o.total || 0), 0);
    const pendingValue = periodFiltered
      .filter((o) => o.status === "pending")
      .reduce((s, o) => s + Number(o.total || 0), 0);
    const deliveredValue = periodFiltered
      .filter((o) => o.status === "delivered")
      .reduce((s, o) => s + Number(o.total || 0), 0);
    const lostValue = periodFiltered
      .filter((o) => o.status === "lost")
      .reduce((s, o) => s + Number(o.total || 0), 0);
    let shortageUnits = 0;
    let shortageOrders = 0;
    let shortageValue = 0;
    const productShortage: Record<string, { quantity: number; value: number }> = {};
    for (const o of periodFiltered) {
      if (o.status === "lost") continue;
      let orderShortage = 0;
      for (const it of o.purchase_order_items ?? []) {
        const miss = Math.max(0, Number(it.quantity || 0) - Number(it.delivered_quantity || 0));
        if (miss > 0) {
          orderShortage += miss;
          const add = miss * Number(it.unit_price || 0);
          shortageValue += add;
          const name = it.product_name || "Produto sem nome";
          if (!productShortage[name]) productShortage[name] = { quantity: 0, value: 0 };
          productShortage[name].quantity += miss;
          productShortage[name].value += add;
        }
      }
      if (orderShortage > 0) {
        shortageUnits += orderShortage;
        shortageOrders += 1;
      }
    }
    const shortageByProduct = Object.entries(productShortage)
      .map(([name, { quantity, value }]) => ({ name, quantity, value }))
      .sort((a, b) => b.quantity - a.quantity);
    return { total, pending, delivered, lost, value, pendingValue, deliveredValue, lostValue, shortageUnits, shortageOrders, shortageValue, shortageByProduct };
  }, [periodFiltered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pedidos</h1>
          <p className="text-sm text-muted-foreground">
            Controle de pedidos de compra de produtos novos.
          </p>
        </div>
        <Button onClick={openNew} className="gap-2">
          <Plus className="h-4 w-4" /> Novo pedido
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard title="Total de pedidos" value={String(stats.total)} icon={ShoppingCart} />
        <MetricCard title="Pendentes" value={String(stats.pending)} icon={Clock} variant="warning" trend={formatCurrency(stats.pendingValue)} />
        <MetricCard title="Entregues" value={String(stats.delivered)} icon={CheckCircle2} variant="success" trend={formatCurrency(stats.deliveredValue)} />
        <MetricCard title="Perdidos" value={String(stats.lost)} icon={XCircle} variant="destructive" trend={formatCurrency(stats.lostValue)} />
        <MetricCard title="Valor total pendente" value={formatCurrency(stats.value)} icon={Package} variant="primary" />
      </div>

      {stats.shortageUnits > 0 && (
        <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
          <div className="flex-1 space-y-2">
            <div className="font-medium text-warning">
              {stats.shortageUnits} unidade(s) pendente(s) de entrega em {stats.shortageOrders} pedido(s)
            </div>
            <div className="text-xs text-muted-foreground">
              Valor em falta: {formatCurrency(stats.shortageValue)}
            </div>
            <div className="rounded-lg border border-warning/20 bg-warning/5 p-3">
              <div className="text-[11px] uppercase tracking-wider text-warning font-medium mb-2">
                Por produto
              </div>
              <div className="flex flex-wrap gap-2">
                {stats.shortageByProduct.map((p) => (
                  <span
                    key={p.name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs text-warning"
                    title={`Valor em falta: ${formatCurrency(p.value)}`}
                  >
                    <span className="font-medium">{p.name}</span>
                    <span className="opacity-80">{p.quantity} un.</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}


      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 p-4 border-b border-border">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por fornecedor, produto..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="pending">Pendente</SelectItem>
                <SelectItem value="delivered">Entregue</SelectItem>
                <SelectItem value="lost">Perdido</SelectItem>
              </SelectContent>
            </Select>
            <Select value={periodPreset} onValueChange={(v) => setPeriodPreset(v as PeriodPreset)}>
              <SelectTrigger className="w-full sm:w-56">
                <CalendarDays className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Período" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PRESET_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {periodPreset === "custom" && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:pl-0">
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">De</Label>
                <Input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-auto"
                />
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">Até</Label>
                <Input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-auto"
                />
              </div>
              {periodRange.start && periodRange.end && (
                <span className="text-xs text-muted-foreground">
                  {new Date(periodRange.start + "T00:00:00").toLocaleDateString("pt-BR")} — {new Date(periodRange.end + "T00:00:00").toLocaleDateString("pt-BR")}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Fornecedor</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Entrega</th>
                <th className="px-4 py-3">Itens</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Carregando...
                  </td>
                </tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    Nenhum pedido encontrado.
                  </td>
                </tr>
              )}
              {filtered.map((o) => {
                const meta = STATUS_META[o.status];
                const Icon = meta.icon;
                const itemsList = o.purchase_order_items ?? [];
                const qtyTotal = itemsList.reduce((s, it) => s + Number(it.quantity || 0), 0);
                const deliveredTotal = itemsList.reduce((s, it) => s + Number(it.delivered_quantity || 0), 0);
                const missing = Math.max(0, qtyTotal - deliveredTotal);
                const hasShortage = o.status !== "lost" && missing > 0;
                return (
                  <tr key={o.id} className={cn("border-b border-border last:border-0 hover:bg-muted/30", hasShortage && "bg-warning/5")}>
                    <td className="px-4 py-3 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                    <td className="px-4 py-3">{o.supplier || <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-4 py-3">{new Date(o.order_date + "T00:00:00").toLocaleDateString("pt-BR")}</td>
                    <td className="px-4 py-3">
                      {o.delivery_date
                        ? new Date(o.delivery_date + "T00:00:00").toLocaleDateString("pt-BR")
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <span>{itemsList.length} produto(s)</span>
                        <span className="text-xs text-muted-foreground">
                          {deliveredTotal}/{qtyTotal} unidade(s)
                        </span>
                        {hasShortage && (
                          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                            <AlertTriangle className="h-3 w-3" /> Falta {missing}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{formatCurrency(Number(o.total))}</td>
                    <td className="px-4 py-3">
                      <Select
                        value={o.status}
                        onValueChange={(v) => updateStatus.mutate({ id: o.id, status: v as PurchaseOrderStatus })}
                      >
                        <SelectTrigger
                          className={cn(
                            "h-8 w-36 border text-xs font-medium",
                            meta.className
                          )}
                        >
                          <div className="flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5" />
                            <SelectValue />
                          </div>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">Pendente</SelectItem>
                          <SelectItem value="delivered">Entregue</SelectItem>
                          <SelectItem value="lost">Perdido</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(o)} aria-label="Editar pedido">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setConfirmDelete(o)}
                          aria-label="Excluir pedido"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar pedido" : "Novo pedido"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Fornecedor</Label>
                <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Nome do fornecedor" />
              </div>
              <div>
                <Label>Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as PurchaseOrderStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pendente</SelectItem>
                    <SelectItem value="delivered">Entregue</SelectItem>
                    <SelectItem value="lost">Perdido</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Data do pedido</Label>
                <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} required />
              </div>
              <div>
                <Label>Data de entrega</Label>
                <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Produtos do pedido</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => setItems((p) => [...p, emptyItem()])}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar item
                </Button>
              </div>
              <div className="space-y-2">
                {items.map((it, idx) => {
                  const qtyNum = Number(it.quantity) || 0;
                  const deliveredNum = Number(it.delivered_quantity) || 0;
                  const lineTotal = qtyNum * (Number(it.unit_price) || 0);
                  const missing = Math.max(0, qtyNum - deliveredNum);
                  return (
                    <div key={idx} className={cn("grid gap-2 grid-cols-12 items-end rounded-lg border p-3", missing > 0 ? "border-warning/40 bg-warning/5" : "border-border bg-muted/20")}>
                      <div className="col-span-12 sm:col-span-3">
                        <Label className="text-xs">Produto</Label>
                        <Select value={it.product_id || "custom"} onValueChange={(v) => v === "custom" ? updateItem(idx, { product_id: "" }) : handleSelectProduct(idx, v)}>
                          <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="custom">Outro (digitar nome)</SelectItem>
                            {products.map((p) => (
                              <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-12 sm:col-span-3">
                        <Label className="text-xs">Nome</Label>
                        <Input value={it.product_name} onChange={(e) => updateItem(idx, { product_name: e.target.value })} placeholder="Nome do produto" />
                      </div>
                      <div className="col-span-4 sm:col-span-1">
                        <Label className="text-xs">Qtd</Label>
                        <Input type="number" min="0" step="1" value={it.quantity} onChange={(e) => updateItem(idx, { quantity: e.target.value })} />
                      </div>
                      <div className="col-span-4 sm:col-span-1">
                        <Label className="text-xs">Entregue</Label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          max={qtyNum || undefined}
                          value={it.delivered_quantity}
                          onChange={(e) => updateItem(idx, { delivered_quantity: e.target.value })}
                          className={cn(missing > 0 && "border-warning text-warning")}
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Label className="text-xs">Valor unit.</Label>
                        <Input type="number" min="0" step="0.01" value={it.unit_price} onChange={(e) => updateItem(idx, { unit_price: e.target.value })} />
                      </div>
                      <div className="col-span-9 sm:col-span-1 text-right">
                        <Label className="text-xs">Total</Label>
                        <div className="h-10 flex items-center justify-end text-sm font-medium">{formatCurrency(lineTotal)}</div>
                      </div>
                      <div className="col-span-3 sm:col-span-1 flex justify-end">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setItems((p) => p.length > 1 ? p.filter((_, i) => i !== idx) : p)}
                          disabled={items.length === 1}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      {missing > 0 && (
                        <div className="col-span-12 -mt-1 text-xs text-warning flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> {missing} unidade(s) não entregue(s)
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-end gap-2 text-sm">
                <span className="text-muted-foreground">Total do pedido:</span>
                <span className="text-lg font-bold">{formatCurrency(formTotal)}</span>
              </div>
            </div>

            <div>
              <Label>Observações</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => { setDialogOpen(false); resetForm(); }}>Cancelar</Button>
              <Button type="submit" disabled={addOrder.isPending || updateOrder.isPending || formTotal <= 0}>
                {editing ? "Salvar" : "Cadastrar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pedido?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (confirmDelete) await deleteOrder.mutateAsync(confirmDelete.id);
                setConfirmDelete(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
