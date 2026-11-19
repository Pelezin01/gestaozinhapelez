import { useContext, useState } from "react";
import { Trash2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { contaDaLista, moedaDe, simboloDe } from "@/lib/account-balances";
import { criarAporte, NOME_APORTE, type Aporte, type TipoAporte } from "@/lib/aportes";
import { brl, dinheiro, hojeLocal, uid } from "@/lib/formatar";
import { ContaSelect } from "@/components/painel/contexto";
import { ContasCtx } from "@/components/painel/contextos";
import { inp2 } from "@/components/painel/tipos";

/** Money coming in from outside the business: raises the balance, never the profit. */
export function AportesSecao({ itens, setItens }: { itens: Aporte[]; setItens: React.Dispatch<React.SetStateAction<Aporte[]>> }) {
  const contas = useContext(ContasCtx);
  const hoje = hojeLocal();
  const [conta, setConta] = useState(contas[0]?.id ?? "");
  const [erro, setErro] = useState("");
  const contaSel = contas.find((c) => c.id === contaDaLista(contas, conta));
  const moedaSel = moedaDe(contaSel);
  const lista = [...itens].sort((a, b) => b.data.localeCompare(a.data));
  const porId = new Map(contas.map((c) => [c.id, c]));
  const emReais = (a: Aporte) => { const c = porId.get(contaDaLista(contas, a.conta)); return moedaDe(c) === "BRL" ? a.valor : a.valor * (c?.cotacao ?? 1); };
  const total = (t: TipoAporte) => itens.filter((a) => a.tipo === t).reduce((s, a) => s + emReais(a), 0);

  function registrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      const c = contaDaLista(contas, String(f.get("conta") ?? ""));
      if (!contas.some((x) => x.id === c)) throw new Error("Escolha uma conta válida.");
      const a = criarAporte({ id: uid(), data: String(f.get("data") ?? ""), tipo: f.get("tipo") === "alavancagem" ? "alavancagem" : "investimento", origem: String(f.get("origem") ?? ""), valor: Number(f.get("valor")), conta: c, obs: String(f.get("obs") ?? "") });
      setItens((s) => [...s, a]);
      setErro("");
      form.reset();
      setConta(c);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível registrar a entrada.");
    }
  }

  return (
    <section aria-labelledby="aportes-titulo" className="space-y-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="aportes-titulo" className="font-display text-xl font-bold">Entradas de capital</h2>
        <span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          <span>Investimento: <span className="font-semibold text-primary">{brl(total("investimento"))}</span></span>
          <span>Alavancagem: <span className="font-semibold text-chart-3">{brl(total("alavancagem"))}</span></span>
        </span>
      </div>
      <div className="grid gap-2 text-xs text-muted-foreground md:grid-cols-2">
        <p className="rounded-lg bg-muted/50 px-3 py-2"><b className="text-foreground">Investimento</b> é dinheiro que um sócio ou investidor coloca na empresa. Entra na conta, mas <b className="text-foreground">não é receita</b> e não muda o lucro.</p>
        <p className="rounded-lg bg-muted/50 px-3 py-2"><b className="text-foreground">Alavancagem</b> é dinheiro de terceiros (empréstimo de banco, financiamento, crédito) que a empresa vai devolver. Também entra na conta <b className="text-foreground">sem contar como receita</b>.</p>
      </div>
      <form onSubmit={registrar} className="grid gap-3 md:grid-cols-3 lg:grid-cols-6 lg:items-end">
        <label className="text-sm">Tipo<select name="tipo" defaultValue="investimento" className={inp2}><option value="investimento">Investimento</option><option value="alavancagem">Alavancagem</option></select></label>
        <label className="text-sm">De onde veio<input name="origem" required placeholder="Ex.: Sócio Ana, Banco X" className={inp2} /></label>
        <label className="text-sm">Entra na conta<ContaSelect name="conta" value={contaSel?.id ?? ""} onChange={setConta} /></label>
        <label className="text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp2} /></label>
        <label className="text-sm">Valor ({simboloDe(moedaSel)})<input name="valor" type="number" min="0.01" step="0.01" required className={inp2} /></label>
        <Button type="submit" disabled={!contas.length}><TrendingUp />Registrar entrada</Button>
        <label className="text-sm md:col-span-3 lg:col-span-6">Observação (opcional)<input name="obs" placeholder="Ex.: 12x de R$ 1.000, juros 2% ao mês" className={inp2} /></label>
      </form>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      {lista.length ? <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr className="border-b border-border"><th className="py-2">Data</th><th>De onde veio</th><th>Conta</th><th>Tipo</th><th className="text-right">Valor</th><th><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>{lista.map((a) => { const c = porId.get(contaDaLista(contas, a.conta)); return <tr key={a.id} className="border-b border-border/50">
            <td className="whitespace-nowrap py-3">{a.data.split("-").reverse().join("/")}</td>
            <td>{a.origem}{a.obs && <span className="block text-xs text-muted-foreground">{a.obs}</span>}</td>
            <td>{c?.nome ?? "—"}</td>
            <td><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${a.tipo === "investimento" ? "bg-primary/10 text-primary" : "bg-chart-3/15 text-chart-3"}`}>{NOME_APORTE[a.tipo]}</span></td>
            <td className="whitespace-nowrap text-right font-semibold">{dinheiro(a.valor, moedaDe(c))}</td>
            <td className="whitespace-nowrap pl-3 text-right">
              <button type="button" onClick={() => setItens((s) => s.map((x) => (x.id === a.id ? { ...x, tipo: x.tipo === "investimento" ? "alavancagem" : "investimento" } : x)))} className="mr-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted">{a.tipo === "investimento" ? "Mudar para alavancagem" : "Mudar para investimento"}</button>
              <Button type="button" variant="ghost" size="icon" aria-label={`Excluir entrada de ${a.origem}`} title="Excluir entrada" onClick={() => { if (confirm("Excluir esta entrada? O valor sai do saldo da conta.")) setItens((s) => s.filter((x) => x.id !== a.id)); }}><Trash2 /></Button>
            </td>
          </tr>; })}</tbody>
        </table>
      </div> : <p className="text-sm text-muted-foreground">Nenhuma entrada de capital registrada.</p>}
    </section>
  );
}
