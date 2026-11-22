import { useState } from "react";
import { BotaoOcultar, useOculto } from "@/lib/hide-values";
import { movimentacoes, totaisMov, margemDe, resumoPorDia, ROTULO_OPERACAO, type Mov, type MovDespesa, type MovVenda, type Operacao } from "@/lib/movements";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (d: string) => d.split("-").reverse().join("/");
const pct = (n: number) => (n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const ROTULO = { venda: "Venda", direto: "Direto ao fornecedor", despesa: "Despesa" } as const;
const FILTROS: { valor: Operacao | "all"; rotulo: string }[] = [
  { valor: "all", rotulo: "Todas" },
  { valor: "venda", rotulo: "Vendas" },
  { valor: "cambio", rotulo: "Operações de câmbio" },
  { valor: "despesa", rotulo: "Despesas" },
];
const rotuloLinha = (m: Mov) => (m.operacao === "cambio" ? (m.tipo === "direto" ? "Câmbio direto" : "Câmbio") : ROTULO[m.tipo]);

export function MovimentacoesTab({ vendas, despesas }: { vendas: MovVenda[]; despesas: MovDespesa[] }) {
  const [operacao, setOperacao] = useState<Operacao | "all">("all");
  // Opens on one line per day; every single movement is one click away.
  const [visao, setVisao] = useState<"dia" | "todas">("dia");
  const todas = movimentacoes(vendas, despesas);
  const ms = operacao === "all" ? todas : todas.filter((m) => m.operacao === operacao);
  const t = totaisMov(ms);
  const cards: [string, string, string, string][] = [
    ["Total movimentado", brl(t.total), "Vendas + despesas, inclusive o que não passou pela conta", ""],
    ["Vendido (volume)", brl(t.vendido), `${brl(t.foraDaConta)} não passaram pela sua conta`, ""],
    ["Despesas", brl(t.despesas), "Gastos operacionais do período", ""],
    ["Lucro do período", brl(t.lucro), "Igual ao Lucro líquido do Painel", t.lucro >= 0 ? "text-primary" : "text-destructive"],
    ["Margem de lucro", t.margem === null ? "—" : pct(t.margem), "Lucro ÷ volume vendido no período", t.margem !== null && t.margem >= 0 ? "text-primary" : "text-destructive"],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {FILTROS.map((f) => {
          const ativo = operacao === f.valor;
          const qtd = f.valor === "all" ? todas.length : todas.filter((m) => m.operacao === f.valor).length;
          return (
            <button key={f.valor} onClick={() => setOperacao(f.valor)} aria-pressed={ativo}
              className={`rounded-full border px-3 py-1.5 text-sm ${ativo ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>
              {f.rotulo} <span className="opacity-70">({qtd})</span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map(([l, v, s, tom]) => <CardMov key={l} l={l} v={v} s={s} tom={tom} />)}
      </div>
      <div role="tablist" aria-label="Visão" className="inline-flex rounded-lg border border-input p-0.5 text-sm">
        {([["dia", "Resumo por dia"], ["todas", "Ver todas as movimentações"]] as const).map(([k, n]) => (
          <button key={k} role="tab" aria-selected={visao === k} onClick={() => setVisao(k)} className={`rounded-md px-3 py-1.5 font-semibold ${visao === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{n}</button>
        ))}
      </div>
      {visao === "dia" && <PorDia ms={ms} />}
      {visao === "todas" && <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-[11px] sm:text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground"><tr className="border-b border-border">
            <th className="p-1.5 sm:p-3">Data</th><th className="p-1.5 sm:p-3">Movimentação</th><th className="hidden p-1.5 sm:table-cell sm:p-3">Tipo</th><th className="p-1.5 text-right sm:p-3"><span className="sm:hidden">Valor</span><span className="hidden sm:inline">Valor movimentado</span></th><th className="p-1.5 text-right sm:p-3">Lucro</th><th className="p-1.5 text-right sm:p-3"><span className="sm:hidden">Mrg.</span><span className="hidden sm:inline">Margem</span></th>
          </tr></thead>
          <tbody>
            {ms.map((m) => {
              const mg = margemDe(m);
              return (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <td className="whitespace-nowrap p-1.5 sm:p-3"><span className="sm:hidden">{m.data.slice(8, 10)}/{m.data.slice(5, 7)}</span><span className="hidden sm:inline">{dt(m.data)}</span></td>
                  <td className="p-1.5 sm:p-3"><span className="block max-w-[16vw] truncate sm:max-w-[42ch]" title={m.descricao}>{m.descricao}</span></td>
                  <td className="hidden whitespace-nowrap p-2 text-muted-foreground sm:table-cell sm:p-3">{rotuloLinha(m)}</td>
                  <td className="whitespace-nowrap p-1.5 text-right sm:p-3">{brl(m.volume)}</td>
                  <td className={`whitespace-nowrap p-1.5 text-right font-semibold sm:p-3 ${m.lucro >= 0 ? "text-primary" : "text-destructive"}`}>{brl(m.lucro)}</td>
                  <td className={`whitespace-nowrap p-1.5 text-right sm:p-3 ${mg === null ? "text-muted-foreground" : mg >= 0 ? "text-primary" : "text-destructive"}`}>{mg === null ? "—" : pct(mg)}</td>
                </tr>
              );
            })}
            {!ms.length && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Nenhuma movimentação no período{operacao !== "all" ? ` para ${ROTULO_OPERACAO[operacao].toLowerCase()}` : ""}.</td></tr>}
          </tbody>
        </table>
      </div>}
    </div>
  );
}

function PorDia({ ms }: { ms: Mov[] }) {
  const dias = resumoPorDia(ms);
  const t = totaisMov(ms);
  const cor = (v: number) => (v >= 0 ? "text-primary" : "text-destructive");
  const c = "p-1.5 sm:p-3";
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full text-[11px] sm:text-sm">
        <thead className="text-left text-xs uppercase text-muted-foreground"><tr className="border-b border-border">
          <th className={c}>Data</th><th className={`${c} text-right`}>Lançamentos</th><th className={`${c} text-right`}>Vendido</th><th className={`${c} text-right`}>Despesas</th><th className={`${c} text-right`}>Lucro</th><th className={`${c} text-right`}>Margem</th>
        </tr></thead>
        <tbody>
          {dias.map((d) => <tr key={d.data} className="border-b border-border">
            <td className={`whitespace-nowrap ${c}`}>{dt(d.data)}</td>
            <td className={`${c} text-right text-muted-foreground`}>{d.n}</td>
            <td className={`whitespace-nowrap ${c} text-right`}>{brl(d.vendido)}</td>
            <td className={`whitespace-nowrap ${c} text-right text-destructive`}>{d.despesas ? brl(d.despesas) : "—"}</td>
            <td className={`whitespace-nowrap ${c} text-right font-semibold ${cor(d.lucro)}`}>{brl(d.lucro)}</td>
            <td className={`whitespace-nowrap ${c} text-right ${d.margem === null ? "text-muted-foreground" : cor(d.margem)}`}>{d.margem === null ? "—" : pct(d.margem)}</td>
          </tr>)}
          {dias.length > 0 && <tr className="bg-muted/30 font-semibold">
            <td className={c}>Total</td><td className={`${c} text-right`}>{ms.length}</td><td className={`${c} text-right`}>{brl(t.vendido)}</td><td className={`${c} text-right text-destructive`}>{brl(t.despesas)}</td>
            <td className={`${c} text-right ${cor(t.lucro)}`}>{brl(t.lucro)}</td><td className={`${c} text-right`}>{t.margem === null ? "—" : pct(t.margem)}</td>
          </tr>}
          {!dias.length && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Nenhuma movimentação no período.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function CardMov({ l, v, s, tom }: { l: string; v: string; s: string; tom: string }) {
  const [oculto, alternar] = useOculto("mov:" + l);
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-2"><p className="text-xs uppercase tracking-wider text-muted-foreground">{l}</p><BotaoOcultar oculto={oculto} onClick={alternar} nome={l} /></div>
      <p className={`mt-2 font-display text-2xl font-bold ${tom}`}>{oculto ? "••••••" : v}</p>
      <p className="mt-1 text-xs text-muted-foreground">{oculto ? "••••" : s}</p>
    </div>
  );
}
