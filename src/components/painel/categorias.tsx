import { Trash2 } from "lucide-react";
import { avisar } from "@/lib/avisar";
import { Card } from "@/components/painel/ui";
import { CATS_FIXAS, TIPOS_FIXOS, type Cats } from "@/components/painel/tipos";

export function CategoriasTab({ cats, setCats, formas, setFormas }: { cats: Cats; setCats: React.Dispatch<React.SetStateAction<Cats>>; formas: string[]; setFormas: React.Dispatch<React.SetStateAction<string[]>> }) {
  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  const bloco = (k: keyof Cats, titulo: string, fixas: string[]) => (
    <Card title={titulo}>
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const n = String(new FormData(f).get("nome") ?? "").trim(); if (n && !cats[k].some((c) => c.toLowerCase() === n.toLowerCase())) { setCats((s) => ({ ...s, [k]: [...s[k], n] })); avisar("sucesso", "Categoria salva", `${n} (${titulo.toLowerCase()})`); } else if (n) avisar("info", "Essa categoria já existe", n); f.reset(); }}>
        <input name="nome" required placeholder="Nova categoria" aria-label={`Nova categoria de ${titulo}`} className={inp} />
        <button className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Adicionar</button>
      </form>
      <ul className="divide-y divide-border">
        {cats[k].map((c) => (
          <li key={c} className="flex items-center justify-between py-2 text-sm">
            <span>{c}</span>
            {fixas.includes(c) ? <span className="text-xs text-muted-foreground">automática</span> :
              <button aria-label={`Excluir ${c}`} onClick={() => { setCats((s) => ({ ...s, [k]: s[k].filter((x) => x !== c) })); avisar("info", "Categoria removida", `${c}. Lançamentos antigos continuam com ela.`); }} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>}
          </li>
        ))}
      </ul>
    </Card>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Excluir uma categoria ou forma só a tira das opções novas; lançamentos antigos continuam com ela.</p>
      <div className="grid gap-6 md:grid-cols-2">{bloco("receitas", "Receitas", CATS_FIXAS)}{bloco("despesas", "Despesas", TIPOS_FIXOS)}</div>
      <Card title="Formas de pagamento">
        <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const n = String(new FormData(f).get("nome") ?? "").trim(); if (n && !formas.some((c) => c.toLowerCase() === n.toLowerCase())) { setFormas((s) => [...s, n]); avisar("sucesso", "Forma de pagamento salva", n); } else if (n) avisar("info", "Essa forma de pagamento já existe", n); f.reset(); }}>
          <input name="nome" required placeholder="Nova forma de pagamento" aria-label="Nova forma de pagamento" className={inp} />
          <button className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Adicionar</button>
        </form>
        <ul className="divide-y divide-border">
          {formas.map((f) => (
            <li key={f} className="flex items-center justify-between py-2 text-sm">
              <span>{f}</span>
              {formas.length === 1 ? <span className="text-xs text-muted-foreground">última forma</span> :
                <button aria-label={`Excluir ${f}`} onClick={() => { setFormas((s) => s.filter((x) => x !== f)); avisar("info", "Forma de pagamento removida", f); }} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
