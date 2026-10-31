import { movimentacoes, totaisMov, type MovDespesa, type MovVenda } from "@/lib/movements";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (d: string) => d.split("-").reverse().join("/");
const ROTULO = { venda: "Venda", direto: "Direto ao fornecedor", despesa: "Despesa" } as const;

export function MovimentacoesTab({ vendas, despesas }: { vendas: MovVenda[]; despesas: MovDespesa[] }) {
  const ms = movimentacoes(vendas, despesas);
  const t = totaisMov(ms);
  const cards = [
    ["Total movimentado", brl(t.total), "Vendas + despesas, inclusive o que não passou pela conta"],
    ["Vendido (volume)", brl(t.vendido), `${brl(t.foraDaConta)} não passaram pela sua conta`],
    ["Despesas", brl(t.despesas), "Gastos operacionais do período"],
    ["Lucro do período", brl(t.lucro), "Igual ao Lucro líquido do Painel"],
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(([l, v, s], i) => (
          <div key={l} className="rounded-xl border border-border bg-card p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">{l}</p>
            <p className={`mt-2 font-display text-2xl font-bold ${i === 3 ? (t.lucro >= 0 ? "text-primary" : "text-destructive") : ""}`}>{v}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground"><tr className="border-b border-border">
            <th className="p-3">Data</th><th className="p-3">Movimentação</th><th className="p-3">Tipo</th><th className="p-3 text-right">Valor movimentado</th><th className="p-3 text-right">Lucro</th>
          </tr></thead>
          <tbody>
            {ms.map((m) => (
              <tr key={m.id} className="border-b border-border last:border-0">
                <td className="whitespace-nowrap p-3">{dt(m.data)}</td>
                <td className="p-3">{m.descricao}</td>
                <td className="whitespace-nowrap p-3 text-muted-foreground">{ROTULO[m.tipo]}</td>
                <td className="whitespace-nowrap p-3 text-right">{brl(m.volume)}</td>
                <td className={`whitespace-nowrap p-3 text-right font-semibold ${m.lucro >= 0 ? "text-primary" : "text-destructive"}`}>{brl(m.lucro)}</td>
              </tr>
            ))}
            {!ms.length && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Nenhuma movimentação no período.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
