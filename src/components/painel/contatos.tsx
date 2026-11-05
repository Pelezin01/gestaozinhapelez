import { useMemo, useState } from "react";
import { Building2, Mail, Pencil, Phone, Search, Trash2, UserPlus, Users } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { brl, dataBR, uid } from "@/lib/formatar";
import { chaveNome, nomesSemCadastro, type Contato, type TipoContato } from "@/lib/contatos";
import type { ContaPagar } from "@/lib/contas-pagar";
import { Card } from "@/components/painel/ui";
import { inp2, restaDe, type Receber, type Venda } from "@/components/painel/tipos";

type Pedido = { id: string; supplier: string | null; order_date: string; total: number; status: string };
type Evento = { data: string; texto: string; valor: number; tom: string };
const TIPO: Record<TipoContato, string> = { cliente: "Cliente", fornecedor: "Fornecedor", ambos: "Cliente e fornecedor" };

export function ContatosTab({ contatos, setContatos, vendas, receber, pagar, pedidos }: {
  contatos: Contato[]; setContatos: React.Dispatch<React.SetStateAction<Contato[]>>;
  vendas: Venda[]; receber: Receber[]; pagar: ContaPagar[]; pedidos: Pedido[];
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "cliente" | "fornecedor">("todos");
  const [editando, setEditando] = useState<Contato | null>(null);
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);

  const stats = useMemo(() => {
    const m = new Map<string, { comprou: number; deve: number; pagoA: number; aPagar: number; eventos: Evento[] }>();
    const de = (n: string | null | undefined) => { const k = chaveNome(n); if (!k) return null; const e = m.get(k) ?? { comprou: 0, deve: 0, pagoA: 0, aPagar: 0, eventos: [] }; m.set(k, e); return e; };
    for (const v of vendas) { const e = de(v.cliente); if (e) { e.comprou += v.qtd * v.preco; e.eventos.push({ data: v.data, texto: `Comprou ${v.produto} ×${v.qtd}`, valor: v.qtd * v.preco, tom: "text-primary" }); } }
    for (const r of receber) {
      const e = de(r.cliente); if (!e) continue;
      const pago = r.pagamentos.reduce((s, p) => s + p.valor, 0);
      e.comprou += pago; e.deve += restaDe(r);
      e.eventos.push({ data: r.vencimento, texto: `Fiado: ${r.descricao}${restaDe(r) > 0 ? ` · falta ${brl(restaDe(r))}` : " · quitado"}`, valor: r.valor, tom: restaDe(r) > 0 ? "text-accent" : "text-primary" });
    }
    for (const c of pagar) {
      const e = de(c.fornecedor); if (!e) continue;
      if (c.pagoEm) e.pagoA += c.valor; else e.aPagar += c.valor;
      e.eventos.push({ data: c.pagoEm ?? c.vencimento, texto: `${c.descricao}${c.pagoEm ? " · pago" : " · a pagar"}`, valor: -c.valor, tom: c.pagoEm ? "text-muted-foreground" : "text-destructive" });
    }
    for (const p of pedidos) { const e = de(p.supplier); if (e) e.eventos.push({ data: p.order_date, texto: `Pedido (${p.status === "delivered" ? "entregue" : p.status === "lost" ? "perdido" : "pendente"})`, valor: -Number(p.total), tom: "text-muted-foreground" }); }
    for (const e of m.values()) e.eventos.sort((a, b) => b.data.localeCompare(a.data));
    return m;
  }, [vendas, receber, pagar, pedidos]);

  const sugestoes = nomesSemCadastro(contatos, [...vendas.map((v) => v.cliente), ...receber.map((r) => r.cliente)], [...pagar.map((c) => c.fornecedor), ...pedidos.map((p) => p.supplier ?? undefined)]);
  const lista = contatos
    .filter((c) => filtro === "todos" || c.tipo === filtro || c.tipo === "ambos")
    .filter((c) => (c.nome + " " + (c.telefone ?? "") + " " + (c.email ?? "") + " " + (c.documento ?? "")).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const devem = contatos.reduce((s, c) => s + (stats.get(chaveNome(c.nome))?.deve ?? 0), 0);

  function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "").trim() || undefined;
    const nome = g("nome"); if (!nome) return;
    const dados = { nome, tipo: (g("tipo") ?? "cliente") as TipoContato, telefone: g("telefone"), email: g("email"), documento: g("documento"), obs: g("obs") };
    if (editando) setContatos((s) => s.map((x) => (x.id === editando.id ? { ...x, ...dados } : x)));
    else {
      if (contatos.some((c) => chaveNome(c.nome) === chaveNome(nome))) { alert("Já existe um cadastro com esse nome."); return; }
      setContatos((s) => [...s, { id: uid(), ...dados }]);
    }
    setEditando(null); setNovo(false);
  }

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-3 gap-2 sm:gap-4">
        <Box t="Clientes" v={String(contatos.filter((c) => c.tipo !== "fornecedor").length)} />
        <Box t="Fornecedores" v={String(contatos.filter((c) => c.tipo !== "cliente").length)} />
        <Box t="Clientes devem" v={brl(devem)} tom="text-accent" />
      </section>

      {sugestoes.length > 0 && <Card title={`Encontrados nos lançamentos (${sugestoes.length})`}>
        <p className="mb-3 text-xs text-muted-foreground">Nomes usados em vendas, fiado, contas a pagar e pedidos que ainda não têm cadastro.</p>
        <div className="flex flex-wrap gap-2">
          {sugestoes.slice(0, 30).map((s) => <button key={s.nome} onClick={() => setContatos((c) => [...c, { id: uid(), nome: s.nome, tipo: s.tipo }])} className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary/60 px-3 py-1 text-sm hover:bg-primary/10"><UserPlus size={13} />{s.nome} <span className="text-xs text-muted-foreground">({TIPO[s.tipo].toLowerCase()})</span></button>)}
          {sugestoes.length > 1 && <button onClick={() => setContatos((c) => [...c, ...sugestoes.map((s) => ({ id: uid(), nome: s.nome, tipo: s.tipo }))])} className="rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground">Cadastrar todos</button>}
        </div>
      </Card>}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input placeholder="Buscar por nome, telefone, e-mail ou documento…" value={busca} onChange={(e) => setBusca(e.target.value)} className={`${inp2} pl-9`} /></div>
        <select aria-label="Tipo" value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)} className={`${inp2} sm:w-44`}><option value="todos">Todos</option><option value="cliente">Clientes</option><option value="fornecedor">Fornecedores</option></select>
        <button onClick={() => setNovo(true)} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><UserPlus size={16} />Novo cadastro</button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((c) => {
          const st = stats.get(chaveNome(c.nome));
          return (
            <div key={c.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{c.tipo === "fornecedor" ? <Building2 size={18} /> : <Users size={18} />}</span>
                  <div className="min-w-0"><p className="truncate font-semibold">{c.nome}</p><p className="text-xs text-muted-foreground">{TIPO[c.tipo]}{c.documento ? ` · ${c.documento}` : ""}</p></div>
                </div>
                <div className="flex shrink-0 gap-1 text-muted-foreground">
                  <button aria-label={`Editar ${c.nome}`} onClick={() => setEditando(c)} className="rounded p-1.5 hover:bg-muted hover:text-foreground"><Pencil size={14} /></button>
                  <button aria-label={`Excluir ${c.nome}`} onClick={() => { if (confirm(`Excluir o cadastro de ${c.nome}? Os lançamentos continuam com o nome.`)) setContatos((s) => s.filter((x) => x.id !== c.id)); }} className="rounded p-1.5 hover:bg-muted hover:text-destructive"><Trash2 size={14} /></button>
                </div>
              </div>
              {(c.telefone || c.email) && <div className="mt-3 space-y-1 text-xs text-muted-foreground">{c.telefone && <p><Phone size={12} className="mr-1 inline" />{c.telefone}</p>}{c.email && <p className="truncate"><Mail size={12} className="mr-1 inline" />{c.email}</p>}</div>}
              <div className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
                {c.tipo !== "fornecedor" && <><span className="text-muted-foreground">Comprou</span><span className="text-right font-semibold">{brl(st?.comprou ?? 0)}</span><span className="text-muted-foreground">Deve</span><span className={`text-right font-semibold ${(st?.deve ?? 0) > 0 ? "text-accent" : ""}`}>{brl(st?.deve ?? 0)}</span></>}
                {c.tipo !== "cliente" && <><span className="text-muted-foreground">Já pago</span><span className="text-right font-semibold">{brl(st?.pagoA ?? 0)}</span><span className="text-muted-foreground">A pagar</span><span className={`text-right font-semibold ${(st?.aPagar ?? 0) > 0 ? "text-destructive" : ""}`}>{brl(st?.aPagar ?? 0)}</span></>}
              </div>
              {c.obs && <p className="mt-2 text-xs text-muted-foreground">{c.obs}</p>}
              <button onClick={() => setAberto(aberto === c.id ? null : c.id)} className="mt-3 text-xs font-semibold text-primary underline">{aberto === c.id ? "Ocultar histórico" : `Ver histórico (${st?.eventos.length ?? 0})`}</button>
              {aberto === c.id && <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-xs">
                {(st?.eventos ?? []).map((e, i) => <li key={i} className="flex justify-between gap-2 rounded px-1 py-0.5 hover:bg-muted"><span className="truncate">{dataBR(e.data)} · {e.texto}</span><span className={e.tom}>{brl(Math.abs(e.valor))}</span></li>)}
                {!st?.eventos.length && <li className="text-muted-foreground">Nada lançado com esse nome ainda.</li>}
              </ul>}
            </div>
          );
        })}
      </div>
      {!lista.length && <p className="py-8 text-center text-sm text-muted-foreground">{contatos.length ? "Ninguém encontrado com esse filtro." : "Nenhum cliente ou fornecedor cadastrado ainda."}</p>}
      <p className="text-xs text-muted-foreground">O histórico junta vendas com o nome do cliente, fiado, contas a pagar e pedidos do fornecedor. Os nomes são comparados sem acento nem maiúsculas.</p>

      <Dialog open={novo || !!editando} onOpenChange={(o) => { if (!o) { setNovo(false); setEditando(null); } }}>
        <DialogContent><DialogHeader><DialogTitle>{editando ? "Editar cadastro" : "Novo cliente ou fornecedor"}</DialogTitle></DialogHeader>
          <form key={editando?.id ?? "novo"} onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">Nome<input name="nome" required defaultValue={editando?.nome} className={inp2} /></label>
            <label className="text-sm">Tipo<select name="tipo" defaultValue={editando?.tipo ?? "cliente"} className={inp2}>{Object.entries(TIPO).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="text-sm">CPF / CNPJ<input name="documento" defaultValue={editando?.documento} className={inp2} /></label>
            <label className="text-sm">Telefone / WhatsApp<input name="telefone" type="tel" defaultValue={editando?.telefone} className={inp2} /></label>
            <label className="text-sm">E-mail<input name="email" type="email" defaultValue={editando?.email} className={inp2} /></label>
            <label className="text-sm sm:col-span-2">Observação<input name="obs" defaultValue={editando?.obs} className={inp2} /></label>
            {editando && chaveNome(editando.nome) && <p className="text-xs text-muted-foreground sm:col-span-2">Mudar o nome não altera lançamentos antigos; o histórico usa o nome escrito em cada lançamento.</p>}
            <button className="rounded-lg bg-primary py-2 font-semibold text-primary-foreground sm:col-span-2">Salvar</button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Box({ t, v, tom = "" }: { t: string; v: string; tom?: string }) {
  return <div className="rounded-xl border border-border bg-card p-3 sm:p-5"><p className="mb-1 text-xs text-muted-foreground">{t}</p><p className={`font-display text-sm font-bold sm:text-2xl ${tom}`}>{v}</p></div>;
}
