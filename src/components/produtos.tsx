import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowDownToLine, Eye, EyeOff, Package, Pencil, Plus, Search, Trash2, TrendingUp } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { entradaEstoque } from "@/lib/stock-entry";
import type { Despesa } from "@/lib/partner-withdrawals";

export type Produto = { id: string; produto: string; qtd: number; custo: number; preco: number; minimo?: number | undefined; sku?: string | undefined };
type Mov = { id: string; data: string; produtoId: string; produto: string; qtd: number; total: number };
type Conta = { id: string; nome: string };

const MOVS = "painel-produtos-movs-v1";
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
const uid = () => Math.random().toString(36).slice(2, 10);
const minimoDe = (p: Produto) => p.minimo ?? 5;

export function ProdutosTab({ itens, setItens, contas, formas, hoje, compra, onCompra }: {
  itens: Produto[]; setItens: React.Dispatch<React.SetStateAction<Produto[]>>; contas: Conta[]; formas: string[]; hoje: () => string; compra: string; onCompra: (d: Despesa) => void;
}) {
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const [entrada, setEntrada] = useState(false);
  const [editando, setEditando] = useState<Produto | null>(null);
  const [ocultos, setOcultos] = useState<Set<string>>(new Set());
  const [movs, setMovs] = useState<Mov[]>([]);
  const [ok, setOk] = useState(false);
  const [qtdE, setQtdE] = useState(""); const [totalE, setTotalE] = useState("");
  useEffect(() => { setMovs(JSON.parse(localStorage.getItem(MOVS) || "[]")); setOk(true); }, []);
  useEffect(() => { if (ok) localStorage.setItem(MOVS, JSON.stringify(movs)); }, [movs, ok]);

  const visiveis = itens.filter((p) => !ocultos.has(p.id));
  const lista = itens.filter((p) => (p.produto + " " + (p.sku ?? "")).toLowerCase().includes(busca.toLowerCase()));
  const baixo = itens.filter((p) => minimoDe(p) > 0 && p.qtd <= minimoDe(p));
  const valorCusto = useMemo(() => visiveis.reduce((s, p) => s + p.custo * p.qtd, 0), [visiveis]);
  const valorVenda = useMemo(() => visiveis.reduce((s, p) => s + p.preco * p.qtd, 0), [visiveis]);

  const debitar = (conta: string, valor: number, produto: string, forma: string) => {
    // Paying for stock leaves the account; the cost hits profit only when sold.
    if (conta && valor > 0) onCompra({ id: uid(), data: hoje(), descricao: `Compra de estoque · ${produto}`, tipo: compra, valor, conta, forma: forma || undefined });
  };

  function criar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const p: Produto = { id: uid(), produto: String(f.get("produto")), sku: String(f.get("sku") || "") || undefined, qtd: Number(f.get("qtd")) || 0, custo: Number(f.get("custo")) || 0, preco: Number(f.get("preco")) || 0, minimo: Number(f.get("minimo")) || 0 };
    setItens((s) => [...s, p]);
    if (p.qtd > 0) setMovs((m) => [{ id: uid(), data: hoje(), produtoId: p.id, produto: p.produto, qtd: p.qtd, total: p.qtd * p.custo }, ...m]);
    debitar(String(f.get("conta") || ""), p.qtd * p.custo, p.produto, String(f.get("forma") || ""));
    setNovo(false);
  }
  function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!editando) return; const f = new FormData(e.currentTarget);
    const p = { ...editando, produto: String(f.get("produto")), sku: String(f.get("sku") || "") || undefined, qtd: Number(f.get("qtd")) || 0, custo: Number(f.get("custo")) || 0, preco: Number(f.get("preco")) || 0, minimo: Number(f.get("minimo")) || 0 };
    setItens((s) => s.map((x) => x.id === p.id ? p : x)); setEditando(null);
  }
  function darEntrada(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const p = itens.find((x) => x.id === f.get("produto")); if (!p) return;
    const qtd = Number(f.get("qtd")), total = Number(f.get("total")) || 0;
    const novo = entradaEstoque(p, qtd, total);
    setItens((s) => s.map((x) => x.id === p.id ? { ...x, ...novo } : x));
    setMovs((m) => [{ id: uid(), data: hoje(), produtoId: p.id, produto: p.produto, qtd, total }, ...m]);
    debitar(String(f.get("conta") || ""), total, p.produto, String(f.get("forma") || ""));
    setEntrada(false); setQtdE(""); setTotalE("");
  }
  const contaSelect = <><label className="text-sm">Pago com a conta<select name="conta" defaultValue="" className={inp}><option value="">Não descontar de nenhuma conta (já pago antes)</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
    <label className="text-sm">Forma de pagamento<select name="forma" className={inp}>{formas.map((f) => <option key={f}>{f}</option>)}</select></label></>;
  const campos = (p?: Produto) => <>
    <label className="text-sm">Nome<input name="produto" required defaultValue={p?.produto} placeholder="Ex: Vela aromática" className={inp} /></label>
    <div className="grid grid-cols-2 gap-3">
      <label className="text-sm">SKU / Código<input name="sku" defaultValue={p?.sku} placeholder="Opcional" className={inp} /></label>
      <label className="text-sm">Preço de venda (R$)<input name="preco" type="number" step="any" min="0" required defaultValue={p?.preco} className={inp} /></label>
      <label className="text-sm">Custo unitário (R$)<input name="custo" type="number" step="any" min="0" defaultValue={p?.custo} className={inp} /></label>
      <label className="text-sm">{p ? "Estoque" : "Estoque inicial"}<input name="qtd" type="number" step="any" min="0" defaultValue={p?.qtd ?? 0} className={inp} /></label>
      <label className="text-sm">Estoque mínimo<input name="minimo" type="number" min="0" defaultValue={p ? minimoDe(p) : 5} className={inp} /></label>
    </div>
  </>;
  const unit = Number(qtdE) > 0 && Number(totalE) > 0 ? Number(totalE) / Number(qtdE) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{itens.length} produtos cadastrados</p>
        <div className="flex gap-2">
          <button disabled={!itens.length} onClick={() => setEntrada(true)} className="inline-flex items-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50"><ArrowDownToLine size={16} />Entrada de estoque</button>
          <button onClick={() => setNovo(true)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus size={16} />Novo produto</button>
        </div>
      </div>

      <section className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="rounded-xl border border-border bg-card p-3 sm:p-5"><p className="mb-1 text-xs text-muted-foreground">Total de itens em estoque</p><p className="font-display text-sm font-bold sm:text-2xl">{visiveis.reduce((s, p) => s + p.qtd, 0).toLocaleString("pt-BR")} un.</p>{ocultos.size > 0 && <p className="mt-1 text-xs text-muted-foreground">{ocultos.size} produto(s) oculto(s)</p>}</div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-5"><p className="mb-1 text-xs text-muted-foreground">Valor em estoque (custo)</p><p className="font-display text-sm font-bold sm:text-2xl text-primary">{brl(valorCusto)}</p></div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-5"><p className="mb-1 text-xs text-muted-foreground">Valor de faturamento total</p><p className="font-display text-sm font-bold sm:text-2xl text-primary">{brl(valorVenda)}</p></div>
      </section>

      {baixo.length > 0 && <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4">
        <AlertTriangle size={20} className="mt-0.5 shrink-0 text-warning" />
        <div><p className="text-sm font-medium">Estoque baixo</p><p className="text-xs text-muted-foreground">{baixo.map((p) => `${p.produto} (${p.qtd} un.)`).join(", ")}</p></div>
      </div>}

      <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input placeholder="Buscar produtos..." value={busca} onChange={(e) => setBusca(e.target.value)} className={`${inp} pl-9`} /></div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lista.length === 0 ? <p className="col-span-full py-12 text-center text-sm text-muted-foreground">Nenhum produto encontrado. Clique em "Novo produto" para começar.</p>
          : lista.map((p) => {
            const lucro = p.preco - p.custo, margem = p.preco > 0 && p.custo > 0 ? lucro / p.preco * 100 : null, oculto = ocultos.has(p.id), low = minimoDe(p) > 0 && p.qtd <= minimoDe(p);
            return (
              <div key={p.id} className={`rounded-xl border bg-card p-5 ${low ? "border-warning/40" : "border-border"} ${oculto ? "opacity-50" : ""}`}>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Package size={20} /></span>
                    <div className="min-w-0"><p className="truncate font-semibold">{p.produto}</p>{p.sku && <p className="text-xs text-muted-foreground">SKU: {p.sku}</p>}</div>
                  </div>
                  <div className="flex shrink-0 gap-1 text-muted-foreground">
                    <button aria-label={oculto ? "Mostrar no total" : "Ocultar do total"} onClick={() => setOcultos((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} className="rounded p-1.5 hover:bg-muted hover:text-foreground">{oculto ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                    <button aria-label="Editar produto" onClick={() => setEditando(p)} className="rounded p-1.5 hover:bg-muted hover:text-foreground"><Pencil size={15} /></button>
                    <button aria-label="Excluir produto" onClick={() => { if (confirm(`Excluir "${p.produto}"? O histórico de vendas não é apagado.`)) setItens((s) => s.filter((x) => x.id !== p.id)); }} className="rounded p-1.5 hover:bg-muted hover:text-destructive"><Trash2 size={15} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-y-2 text-sm">
                  <span className="text-muted-foreground">Preço</span><span className="text-right font-semibold">{brl(p.preco)}</span>
                  <span className="text-muted-foreground">Custo</span><span className="text-right">{brl(p.custo)}</span>
                  <span className="text-muted-foreground">Lucro un.</span><span className={`text-right font-semibold ${lucro >= 0 ? "text-primary" : "text-destructive"}`}>{brl(lucro)}</span>
                  <span className="text-muted-foreground">Margem</span><span className={`flex items-center justify-end gap-1 ${margem === null ? "text-muted-foreground" : margem < 10 ? "text-destructive" : margem < 40 ? "text-accent" : "text-primary"}`}>{margem !== null && <TrendingUp size={13} />}{margem === null ? "—" : `${margem.toFixed(1)}%`}</span>
                  <span className="text-muted-foreground">Estoque</span><span className={`text-right font-semibold ${low ? "text-warning" : ""}`}>{p.qtd} un.{minimoDe(p) > 0 && <span className="font-normal text-muted-foreground"> / mín. {minimoDe(p)}</span>}</span>
                </div>
              </div>
            );
          })}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="mb-3 font-display font-semibold">Entradas de estoque</h3>
        {movs.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma entrada registrada.</p> :
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>Produto</th><th className="text-right">Qtd</th><th className="text-right">Custo total</th><th className="text-right">Custo un.</th></tr></thead>
            <tbody>{movs.slice(0, 50).map((m) => <tr key={m.id} className="border-b border-border/50"><td className="py-2">{m.data.split("-").reverse().join("/")}</td><td>{m.produto}</td><td className="text-right text-primary">+{m.qtd}</td><td className="text-right">{brl(m.total)}</td><td className="text-right text-muted-foreground">{m.qtd ? brl(m.total / m.qtd) : "—"}</td></tr>)}</tbody>
          </table></div>}
        <p className="mt-3 text-xs text-muted-foreground">Ao lançar uma venda com o mesmo nome do produto, a quantidade é descontada automaticamente.</p>
      </div>

      <Dialog open={novo} onOpenChange={setNovo}><DialogContent><DialogHeader><DialogTitle>Novo produto</DialogTitle></DialogHeader>
        <form onSubmit={criar} className="grid gap-3">{campos()}{contaSelect}<button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Cadastrar produto</button></form>
      </DialogContent></Dialog>

      <Dialog open={!!editando} onOpenChange={(o) => { if (!o) setEditando(null); }}><DialogContent><DialogHeader><DialogTitle>Editar produto</DialogTitle></DialogHeader>
        {editando && <form key={editando.id} onSubmit={salvar} className="grid gap-3">{campos(editando)}<p className="text-xs text-muted-foreground">Editar não mexe no saldo das contas. Para compras novas use "Entrada de estoque".</p><button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Salvar alterações</button></form>}
      </DialogContent></Dialog>

      <Dialog open={entrada} onOpenChange={setEntrada}><DialogContent><DialogHeader><DialogTitle>Entrada de estoque</DialogTitle></DialogHeader>
        <form onSubmit={darEntrada} className="grid gap-3">
          <label className="text-sm">Produto<select name="produto" required className={inp}>{itens.map((p) => <option key={p.id} value={p.id}>{p.produto} ({p.qtd} un.)</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Quantidade<input name="qtd" type="number" step="any" min="0.01" required value={qtdE} onChange={(e) => setQtdE(e.target.value)} className={inp} /></label>
            <label className="text-sm">Custo total (R$)<input name="total" type="number" step="any" min="0" value={totalE} onChange={(e) => setTotalE(e.target.value)} className={inp} /></label>
          </div>
          {unit !== null && <p className="text-sm text-muted-foreground">Custo unitário desta compra: <b className="text-foreground">{brl(unit)}</b> — o custo do produto vira a média ponderada.</p>}
          {contaSelect}
          <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Registrar entrada</button>
        </form>
      </DialogContent></Dialog>
    </div>
  );
}
