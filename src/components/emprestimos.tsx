import { Trash2 } from "lucide-react";
import { calcularEmprestimo, partesPagamentos, type Emprestimo } from "@/lib/loans";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dt = (d: string) => d.split("-").reverse().join("/");
const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
const TOM = { "Em dia": "text-primary", Atrasado: "text-destructive", Quitado: "text-muted-foreground" } as const;

export function EmprestimosTab({ hoje, itens, setItens, contas }: { hoje: string; itens: Emprestimo[]; setItens: (f: (s: Emprestimo[]) => Emprestimo[]) => void; contas: { id: string; nome: string }[] }) {
  const nomeConta = (id?: string) => contas.find((c) => c.id === id)?.nome ?? contas[0]?.nome ?? "—";
  const receber = (e: Emprestimo, valor: number) => { if (valor > 0) atualizar(e.id, { pagamentos: [...e.pagamentos, { id: crypto.randomUUID(), data: hoje, valor }] }); };
  const desfazer = (e: Emprestimo) => { if (confirm("Remover o último pagamento recebido?")) atualizar(e.id, { pagamentos: e.pagamentos.slice(0, -1) }); };
  const jurosGanhos = itens.reduce((s, e) => s + partesPagamentos(e).reduce((x, p) => x + p.juros, 0), 0);

  const linhas = itens.map((e) => ({ e, c: calcularEmprestimo(e, hoje) })).sort((a, b) => b.e.data.localeCompare(a.e.data));
  const abertos = linhas.filter((l) => l.c.status !== "Quitado");
  const cards: [string, string, string][] = [
    ["Emprestado (em aberto)", brl(abertos.reduce((s, l) => s + l.e.valor, 0)), ""],
    ["Juros a receber", brl(abertos.reduce((s, l) => s + l.c.jurosPrazo + l.c.jurosAtraso, 0)), "text-primary"],
    ["Falta receber", brl(abertos.reduce((s, l) => s + l.c.resta, 0)), ""],
    ["Juros já recebidos (lucro)", brl(jurosGanhos), "text-primary"],
    ["Atrasados", String(abertos.filter((l) => l.c.status === "Atrasado").length), "text-destructive"],
  ];
  const atualizar = (id: string, p: Partial<Emprestimo>) => setItens((s) => s.map((x) => (x.id === id ? { ...x, ...p } : x)));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map(([l, v, t]) => (
          <div key={l} className="rounded-xl border border-border bg-card p-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">{l}</p>
            <p className={`mt-2 font-display text-2xl font-bold ${t}`}>{v}</p>
          </div>
        ))}
      </div>

      <form className="grid gap-3 rounded-xl border border-border bg-card p-5 sm:grid-cols-3 lg:grid-cols-7" onSubmit={(ev) => {
        ev.preventDefault(); const f = new FormData(ev.currentTarget);
        setItens((s) => [...s, { id: crypto.randomUUID(), pessoa: String(f.get("pessoa")), valor: Number(f.get("valor")), data: String(f.get("data")), vencimento: String(f.get("vencimento")), juros: Number(f.get("juros") || 0), multaDia: Number(f.get("multa") || 0), conta: String(f.get("conta")), pagamentos: [] }]);
        ev.currentTarget.reset();
      }}>
        <label className="text-sm lg:col-span-2">Para quem<input name="pessoa" required className={inp} /></label>
        <label className="text-sm">Valor (R$)<input name="valor" type="number" step="any" min="0.01" required className={inp} /></label>
        <label className="text-sm">Data<input name="data" type="date" required defaultValue={hoje} className={inp} /></label>
        <label className="text-sm">Vencimento<input name="vencimento" type="date" required className={inp} /></label>
        <label className="text-sm">Juros % ao mês<input name="juros" type="number" step="any" min="0" defaultValue={0} className={inp} /></label>
        <label className="text-sm">Juros atraso % ao dia<input name="multa" type="number" step="any" min="0" defaultValue={0} className={inp} /></label>
        <label className="text-sm lg:col-span-2">Sai da conta<select name="conta" className={inp}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
        <p className="self-end text-xs text-muted-foreground lg:col-span-5">O valor emprestado sai da conta escolhida e os pagamentos voltam para ela. Só os juros recebidos contam como lucro.</p>
        <button className="rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground sm:col-span-3 lg:col-span-7">Adicionar empréstimo</button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground"><tr className="border-b border-border">
            <th className="p-3">Pessoa</th><th className="p-3">Conta</th><th className="p-3 text-right">Valor</th><th className="p-3">Data</th><th className="p-3">Vencimento</th><th className="p-3 text-right">Prazo</th>
            <th className="p-3 text-right">Juros</th><th className="p-3 text-right">Atraso</th><th className="p-3 text-right">Juros atraso</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Pago</th><th className="p-3 text-right">Resta</th><th className="p-3">Status</th><th className="p-3"></th>
          </tr></thead>
          <tbody>
            {linhas.map(({ e, c }) => (
              <tr key={e.id} className="border-b border-border last:border-0">
                <td className="p-3 font-medium">{e.pessoa}</td><td className="whitespace-nowrap p-3 text-muted-foreground">{nomeConta(e.conta)}</td>
                <td className="whitespace-nowrap p-3 text-right">{brl(e.valor)}</td>
                <td className="p-3">{dt(e.data)}</td><td className="p-3">{dt(e.vencimento)}</td>
                <td className="whitespace-nowrap p-3 text-right">{c.prazo} dias</td>
                <td className="whitespace-nowrap p-3 text-right">{brl(c.jurosPrazo)} <span className="text-xs text-muted-foreground">({e.juros}%/mês)</span></td>
                <td className={`whitespace-nowrap p-3 text-right ${c.atraso ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{c.atraso} dias</td>
                <td className="whitespace-nowrap p-3 text-right">{brl(c.jurosAtraso)}</td>
                <td className="whitespace-nowrap p-3 text-right font-semibold">{brl(c.total)}</td>
                <td className="whitespace-nowrap p-3 text-right">{brl(c.pago)}{e.pagamentos.length > 0 && <button onClick={() => desfazer(e)} className="ml-1 text-xs text-muted-foreground hover:text-destructive" title="Remover último pagamento">↺</button>}</td>
                <td className="whitespace-nowrap p-3 text-right font-semibold">{brl(c.resta)}</td>
                <td className={`whitespace-nowrap p-3 font-semibold ${TOM[c.status]}`}>{c.status}</td>
                <td className="whitespace-nowrap p-3 text-right">
                  {c.status !== "Quitado" && <form className="mr-3 inline-flex gap-1" onSubmit={(ev) => { ev.preventDefault(); const f = new FormData(ev.currentTarget); receber(e, Number(f.get("v"))); ev.currentTarget.reset(); }}>
                    <input name="v" aria-label="Valor recebido" type="number" step="any" min="0.01" required placeholder={String(c.resta)} className="w-24 rounded border border-input bg-background px-2 py-1 text-right" />
                    <button className="rounded bg-primary px-2 text-xs font-semibold text-primary-foreground">Receber</button>
                  </form>}
                  <button onClick={() => atualizar(e.id, { quitado: !e.quitado })} className="mr-3 text-xs text-primary hover:underline">{e.quitado ? "Reabrir" : "Quitar"}</button>
                  <button aria-label="Excluir empréstimo" onClick={() => confirm("Excluir este empréstimo?") && setItens((s) => s.filter((x) => x.id !== e.id))} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={14} className="p-6 text-center text-muted-foreground">Nenhum empréstimo registrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
