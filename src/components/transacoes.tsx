import { useState } from "react";
import { ArrowDownRight, ArrowRightLeft, ArrowUpRight, Pencil, Search, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Despesa } from "@/lib/partner-withdrawals";
import { comFormasUsadas } from "@/lib/payment-methods";

export type TxVenda = { id: string; data: string; produto: string; categoria: string; qtd: number; preco: number; custo: number; conta?: string | undefined; forma?: string | undefined; obs?: string | undefined; cliente?: string | undefined };
export type TxTransf = { id: string; data: string; de: string; para: string; valor: number; valorDestino?: number | undefined };
type Conta = { id: string; nome: string };

type Linha = {
  id: string; data: string; descricao: string; categoria: string; conta: string; valor: number; forma?: string | undefined;
  tipo: "receita" | "despesa" | "transferencia"; origem: "venda" | "despesa" | "transf" | "fiado" | "marketing"; qtd?: number; cliente?: string | undefined;
  /** Product a line belongs to (sales, and marketing ads/operation of that product); `custo` = units × unit cost. */
  produto?: string | undefined; custo?: number | undefined;
};

/** Summary of the filtered lines: per product (sales and their marketing costs) and expenses per category. */
export function resumirTransacoes(linhas: { tipo: Linha["tipo"]; categoria: string; valor: number; qtd?: number | undefined; produto?: string | undefined; custo?: number | undefined }[]) {
  const prod = new Map<string, { produto: string; qtd: number; entradas: number; custo: number; marketing: number }>();
  const cat = new Map<string, { categoria: string; n: number; total: number }>();
  const p = (nome: string) => { const x = prod.get(nome) ?? { produto: nome, qtd: 0, entradas: 0, custo: 0, marketing: 0 }; prod.set(nome, x); return x; };
  for (const l of linhas) {
    if (l.tipo === "receita") { const x = p(l.produto ?? l.categoria); x.qtd += l.qtd ?? 0; x.entradas += l.valor; x.custo += l.custo ?? 0; }
    else if (l.tipo === "despesa" && l.produto) p(l.produto).marketing += l.valor;
    else if (l.tipo === "despesa") { const x = cat.get(l.categoria) ?? { categoria: l.categoria, n: 0, total: 0 }; x.n++; x.total += l.valor; cat.set(l.categoria, x); }
  }
  return {
    produtos: [...prod.values()].map((x) => ({ ...x, resultado: x.entradas - x.custo - x.marketing })).sort((a, b) => b.entradas - a.entradas || b.marketing - a.marketing),
    despesas: [...cat.values()].sort((a, b) => b.total - a.total),
  };
}

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (d: string) => d.split("-").reverse().join("/");
const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
const ORIGEM: Record<Linha["origem"], string> = { venda: "Venda", despesa: "Despesa", transf: "Transferência", fiado: "Recebimento de fiado", marketing: "Marketing digital" };

export function TransacoesTab(props: {
  vendas: TxVenda[]; recebidas: TxVenda[]; vendasMkt: TxVenda[]; despesas: Despesa[]; despMkt: Despesa[]; transf: TxTransf[];
  contas: Conta[]; contaPadrao: string; categorias: string[]; tipos: string[]; formas: string[]; noPeriodo: (data: string) => boolean;
  onEditVenda: (v: TxVenda) => void; onDelVenda: (id: string) => void;
  onEditDespesa: (d: Despesa) => void; onDelDespesa: (id: string) => void; onDelTransf: (id: string) => void;
  /** Names suggested in the client field (registered clients and past ones). */
  clientes?: string[];
  /** Renames the client of the credit sale a received payment belongs to. */
  onEditClienteFiado?: (pagamentoId: string, cliente: string) => void;
}) {
  const { contas } = props;
  const nome = (id?: string) => contas.find((c) => c.id === (id || props.contaPadrao))?.nome ?? "—";
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("all");
  const [conta, setConta] = useState("all");
  const [forma, setForma] = useState("all");
  const [editV, setEditV] = useState<TxVenda | null>(null);
  const [editD, setEditD] = useState<Despesa | null>(null);
  const [editF, setEditF] = useState<TxVenda | null>(null);
  // Opens on the summary; the full list (where entries are edited) is one click away.
  const [visao, setVisao] = useState<"resumo" | "todas">("resumo");

  const v2l = (v: TxVenda, origem: Linha["origem"]): Linha => ({ id: v.id, data: v.data, descricao: v.obs ? `${v.produto} · ${v.obs}` : v.produto, categoria: v.categoria, conta: v.conta || props.contaPadrao, valor: v.qtd * v.preco, tipo: "receita", origem, qtd: v.qtd, forma: v.forma, cliente: v.cliente, produto: v.produto, custo: v.qtd * v.custo });
  const d2l = (d: Despesa, origem: Linha["origem"]): Linha => ({ id: d.id, data: d.data, descricao: d.descricao, categoria: d.tipo, conta: d.conta || props.contaPadrao, valor: d.valor, tipo: "despesa", origem, forma: d.forma, produto: origem === "marketing" ? d.descricao.split(" · ").slice(1).join(" · ") || undefined : undefined });
  const todas: Linha[] = [
    ...props.vendas.map((v) => v2l(v, "venda")), ...props.recebidas.map((v) => v2l(v, "fiado")), ...props.vendasMkt.map((v) => v2l(v, "marketing")),
    ...props.despesas.map((d) => d2l(d, "despesa")), ...props.despMkt.map((d) => d2l(d, "marketing")),
    ...props.transf.map((t): Linha => ({ id: t.id, data: t.data, descricao: `${nome(t.de)} → ${nome(t.para)}${t.valorDestino ? ` (${t.valor.toLocaleString("pt-BR")} → ${t.valorDestino.toLocaleString("pt-BR")})` : ""}`, categoria: "Transferência", conta: t.de, valor: t.valor, tipo: "transferencia", origem: "transf" })),
  ].sort((a, b) => b.data.localeCompare(a.data));

  // Methods already used by entries stay listed even if removed from the managed list.
  const formasLista = comFormasUsadas(props.formas, todas.map((l) => l.forma));

  const lista = todas.filter((l) => props.noPeriodo(l.data)
    && (tipo === "all" || l.tipo === tipo)
    && (conta === "all" || l.conta === conta || (l.origem === "transf" && props.transf.find((t) => t.id === l.id)?.para === conta))
    && (forma === "all" || (l.forma ?? "") === forma)
    && (l.descricao + " " + l.categoria + " " + (l.forma ?? "") + " " + (l.cliente ?? "")).toLowerCase().includes(busca.toLowerCase()));
  const entradas = lista.filter((l) => l.tipo === "receita").reduce((s, l) => s + l.valor, 0);
  const saidas = lista.filter((l) => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0);

  const editar = (l: Linha) => {
    if (l.origem === "venda") setEditV(props.vendas.find((v) => v.id === l.id) ?? null);
    if (l.origem === "despesa") setEditD(props.despesas.find((d) => d.id === l.id) ?? null);
    if (l.origem === "fiado") setEditF(props.recebidas.find((v) => v.id === l.id) ?? null);
  };
  const clientes = [...new Set([...(props.clientes ?? []), ...todas.map((l) => l.cliente ?? "")])].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const excluir = (l: Linha) => {
    if (!confirm("Excluir esta transação? Isso altera o saldo da conta e o fechamento.")) return;
    if (l.origem === "venda") props.onDelVenda(l.id);
    if (l.origem === "despesa") props.onDelDespesa(l.id);
    if (l.origem === "transf") props.onDelTransf(l.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{lista.length} transações encontradas no período</p>
        <div role="tablist" aria-label="Visão" className="inline-flex rounded-lg border border-input p-0.5 text-sm">
          {([["resumo", "Resumo"], ["todas", "Ver todas as transações"]] as const).map(([k, n]) => (
            <button key={k} role="tab" aria-selected={visao === k} onClick={() => setVisao(k)} className={`rounded-md px-3 py-1.5 font-semibold ${visao === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{n}</button>
          ))}
        </div>
      </div>
      <section className="grid grid-cols-3 gap-2 sm:gap-4">
        <Resumo label="Entradas" valor={brl(entradas)} tom="text-primary" />
        <Resumo label="Saídas" valor={brl(saidas)} tom="text-destructive" />
        <Resumo label="Resultado" valor={brl(entradas - saidas)} tom={entradas - saidas >= 0 ? "text-primary" : "text-destructive"} />
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input placeholder="Buscar transações..." value={busca} onChange={(e) => setBusca(e.target.value)} className={`${inp} pl-9`} />
        </div>
        <select aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={`${inp} sm:w-44`}>
          <option value="all">Todos os tipos</option><option value="receita">Receitas</option><option value="despesa">Despesas</option><option value="transferencia">Transferências</option>
        </select>
        <select aria-label="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value)} className={`${inp} sm:w-44`}>
          <option value="all">Todas as formas</option>{formasLista.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <select aria-label="Conta" value={conta} onChange={(e) => setConta(e.target.value)} className={`${inp} sm:w-44`}>
          <option value="all">Todas as contas</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>

      {visao === "resumo" && <ResumoTransacoes linhas={lista} transferencias={lista.filter((l) => l.tipo === "transferencia").length} onVerTodas={() => setVisao("todas")} />}

      {visao === "todas" && <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Transação</th><th className="px-4 py-3 font-medium">Qtd</th><th className="px-4 py-3 font-medium">Categoria</th>
              <th className="px-4 py-3 font-medium">Forma</th><th className="px-4 py-3 font-medium">Conta</th><th className="px-4 py-3 font-medium">Data</th><th className="px-4 py-3 text-right font-medium">Valor</th><th className="px-4 py-3"></th>
            </tr></thead>
            <tbody>
              {lista.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">Nenhuma transação encontrada. Use "+ Nova transação" para começar.</td></tr>
              ) : lista.map((l) => {
                const Icone = l.tipo === "receita" ? ArrowUpRight : l.tipo === "despesa" ? ArrowDownRight : ArrowRightLeft;
                const tom = l.tipo === "receita" ? "text-primary" : l.tipo === "despesa" ? "text-destructive" : "text-muted-foreground";
                const editavel = l.origem === "venda" || l.origem === "despesa";
                const editaCliente = l.origem === "fiado" && !!props.onEditClienteFiado;
                return (
                  <tr key={l.origem + l.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3"><div className="flex items-center gap-3">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted ${tom}`}><Icone size={16} /></span>
                      <div><p className="font-medium">{l.descricao}</p><p className="text-xs text-muted-foreground">{ORIGEM[l.origem]}{l.cliente ? ` · ${l.cliente}` : ""}</p></div>
                    </div></td>
                    <td className="px-4 py-3 text-muted-foreground">{l.qtd !== undefined ? Number(l.qtd.toFixed(2)) : "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{l.categoria}</td>
                    <td className="px-4 py-3 text-muted-foreground">{l.forma ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{nome(l.conta)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dataBR(l.data)}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${tom}`}>{l.tipo === "receita" ? "+" : l.tipo === "despesa" ? "−" : ""}{brl(l.valor)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {(editavel || editaCliente) && <button aria-label={editaCliente ? "Editar cliente" : "Editar transação"} title={editaCliente ? "Editar cliente" : undefined} onClick={() => editar(l)} className="mr-2 text-muted-foreground hover:text-foreground"><Pencil size={14} /></button>}
                      {editaCliente ? null : (editavel || l.origem === "transf") ? <button aria-label="Excluir transação" onClick={() => excluir(l)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                        : <span className="text-xs text-muted-foreground" title="Edite na aba de origem">aba de origem</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>}

      <Dialog open={!!editV} onOpenChange={(o) => { if (!o) setEditV(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Editar venda</DialogTitle></DialogHeader>
          {editV && <form key={editV.id} className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            props.onEditVenda({ ...editV, data: String(f.get("data")), produto: String(f.get("produto")), categoria: String(f.get("categoria")), qtd: Number(f.get("qtd")), preco: Number(f.get("preco")), custo: Number(f.get("custo")), conta: String(f.get("conta")), forma: String(f.get("forma")), cliente: String(f.get("cliente") ?? "").trim() || undefined }); setEditV(null); }}>
            <label className="text-sm">Produto<input name="produto" required defaultValue={editV.produto} className={inp} /></label>
            <label className="text-sm">Cliente<input name="cliente" list="tx-clientes" defaultValue={editV.cliente ?? ""} placeholder="Sem cliente" className={inp} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Data<input name="data" type="date" required defaultValue={editV.data} className={inp} /></label>
              <label className="text-sm">Categoria<select name="categoria" defaultValue={editV.categoria} className={inp}>{[...new Set([...props.categorias, editV.categoria])].map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="text-sm">Quantidade<input name="qtd" type="number" step="any" min="0" required defaultValue={editV.qtd} className={inp} /></label>
              <label className="text-sm">Preço un.<input name="preco" type="number" step="any" min="0" required defaultValue={editV.preco} className={inp} /></label>
              <label className="text-sm">Custo un.<input name="custo" type="number" step="any" min="0" required defaultValue={editV.custo} className={inp} /></label>
              <label className="text-sm">Conta<select name="conta" defaultValue={editV.conta || props.contaPadrao} className={inp}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
              <label className="text-sm col-span-2">Forma de pagamento<select name="forma" defaultValue={editV.forma ?? formasLista[0]} className={inp}>{comFormasUsadas(formasLista, [editV.forma]).map((f) => <option key={f}>{f}</option>)}</select></label>
            </div>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Salvar alterações</button>
          </form>}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editF} onOpenChange={(o) => { if (!o) setEditF(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Editar cliente do fiado</DialogTitle></DialogHeader>
          {editF && <form key={editF.id} className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            const cliente = String(f.get("cliente") ?? "").trim(); if (!cliente) return;
            props.onEditClienteFiado?.(editF.id, cliente); setEditF(null); }}>
            <p className="text-sm text-muted-foreground">{editF.produto} · recebido em {dataBR(editF.data)} · {brl(editF.qtd * editF.preco)}</p>
            <label className="text-sm">Cliente<input name="cliente" list="tx-clientes" required defaultValue={editF.cliente ?? ""} className={inp} /></label>
            <p className="text-xs text-muted-foreground">Muda o cliente da conta a receber inteira: todos os pagamentos dela passam para o novo nome. Valores, datas e estoque não mudam.</p>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Salvar alterações</button>
          </form>}
        </DialogContent>
      </Dialog>
      <datalist id="tx-clientes">{clientes.map((c) => <option key={c} value={c} />)}</datalist>

      <Dialog open={!!editD} onOpenChange={(o) => { if (!o) setEditD(null); }}>
        <DialogContent><DialogHeader><DialogTitle>Editar despesa</DialogTitle></DialogHeader>
          {editD && <form key={editD.id} className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            const valor = Number(f.get("valor")), conta = String(f.get("conta"));
            // The amount paid in a foreign currency only holds while amount and account stay the same.
            const valorMoeda = valor === editD.valor && conta === (editD.conta || props.contaPadrao) ? editD.valorMoeda : undefined;
            props.onEditDespesa({ ...editD, data: String(f.get("data")), descricao: String(f.get("descricao")), tipo: String(f.get("tipo")), valor, conta, forma: String(f.get("forma")), valorMoeda }); setEditD(null); }}>
            <label className="text-sm">Descrição<input name="descricao" required defaultValue={editD.descricao} className={inp} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Data<input name="data" type="date" required defaultValue={editD.data} className={inp} /></label>
              <label className="text-sm">Tipo<select name="tipo" defaultValue={editD.tipo} className={inp}>{[...new Set([...props.tipos, editD.tipo])].map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="text-sm">Valor (R$)<input name="valor" type="number" step="any" min="0" required defaultValue={editD.valor} className={inp} /></label>
              <label className="text-sm">Conta<select name="conta" defaultValue={editD.conta || props.contaPadrao} className={inp}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
              <label className="text-sm col-span-2">Forma de pagamento<select name="forma" defaultValue={editD.forma ?? formasLista[0]} className={inp}>{comFormasUsadas(formasLista, [editD.forma]).map((f) => <option key={f}>{f}</option>)}</select></label>
            </div>
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Salvar alterações</button>
          </form>}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Resumo({ label, valor, tom }: { label: string; valor: string; tom: string }) {
  return <div className="rounded-xl border border-border bg-card p-3 sm:p-5"><p className="mb-1 text-xs text-muted-foreground">{label}</p><p className={`font-display text-sm sm:text-2xl font-bold ${tom}`}>{valor}</p></div>;
}

function ResumoTransacoes({ linhas, transferencias, onVerTodas }: { linhas: Parameters<typeof resumirTransacoes>[0]; transferencias: number; onVerTodas: () => void }) {
  const { produtos, despesas } = resumirTransacoes(linhas);
  const tom = (v: number) => (v >= 0 ? "text-primary" : "text-destructive");
  const th = "px-4 py-3 font-medium";
  const totD = despesas.reduce((s, d) => s + d.total, 0);
  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <p className="border-b border-border px-4 py-3 font-semibold">Por produto</p>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-muted/50 text-left text-muted-foreground"><th className={th}>Produto</th><th className={`${th} text-right`}>Qtd</th><th className={`${th} text-right`}>Entradas</th><th className={`${th} text-right`}>Custo</th><th className={`${th} text-right`}>Anúncios / operação</th><th className={`${th} text-right`}>Resultado</th></tr></thead>
          <tbody>{produtos.length ? produtos.map((p) => <tr key={p.produto} className="border-b border-border last:border-0">
            <td className="px-4 py-3 font-medium">{p.produto}</td>
            <td className="px-4 py-3 text-right text-muted-foreground">{p.qtd ? Number(p.qtd.toFixed(2)) : "—"}</td>
            <td className="px-4 py-3 text-right text-primary">{brl(p.entradas)}</td>
            <td className="px-4 py-3 text-right text-muted-foreground">{p.custo ? brl(p.custo) : "—"}</td>
            <td className="px-4 py-3 text-right text-muted-foreground">{p.marketing ? brl(p.marketing) : "—"}</td>
            <td className={`px-4 py-3 text-right font-semibold ${tom(p.resultado)}`}>{brl(p.resultado)}</td>
          </tr>) : <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Nenhuma venda no período.</td></tr>}</tbody>
        </table></div>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <p className="border-b border-border px-4 py-3 font-semibold">Despesas por categoria</p>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-border bg-muted/50 text-left text-muted-foreground"><th className={th}>Categoria</th><th className={`${th} text-right`}>Lançamentos</th><th className={`${th} text-right`}>Total</th></tr></thead>
          <tbody>{despesas.length ? <>{despesas.map((d) => <tr key={d.categoria} className="border-b border-border">
            <td className="px-4 py-3 font-medium">{d.categoria}</td><td className="px-4 py-3 text-right text-muted-foreground">{d.n}</td><td className="px-4 py-3 text-right text-destructive">{brl(d.total)}</td>
          </tr>)}<tr className="bg-muted/30"><td className="px-4 py-3 font-semibold">Total</td><td /><td className="px-4 py-3 text-right font-semibold text-destructive">{brl(totD)}</td></tr></>
            : <tr><td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">Nenhuma despesa fora do marketing no período.</td></tr>}</tbody>
        </table></div>
      </div>
      <p className="text-xs text-muted-foreground">Anúncios e operação de marketing aparecem no produto a que pertencem. {transferencias ? `${transferencias} transferência(s) entre contas não entram no resumo (não são entrada nem saída). ` : ""}Para editar ou excluir um lançamento, <button type="button" onClick={onVerTodas} className="font-semibold text-primary underline">veja todas as transações</button>.</p>
    </div>
  );
}
