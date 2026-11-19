import { useContext } from "react";
import { ContasCtx, FormasCtx } from "@/components/painel/contextos";
import { ehEstrangeira, moedaDe, simboloDe } from "@/lib/account-balances";

type SelectProps = { name?: string; value?: string; defaultValue?: string | undefined; onChange?: (v: string) => void; className?: string };
const classe = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";

export function ContaSelect(props: SelectProps) {
  const contas = useContext(ContasCtx);
  return <select name={props.name} value={props.value} defaultValue={props.defaultValue} onChange={(e) => props.onChange?.(e.target.value)} className={props.className ?? classe}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}{ehEstrangeira(c) ? ` (${simboloDe(moedaDe(c))})` : ""}</option>)}</select>;
}

export function FormaSelect(props: SelectProps) {
  const formas = useContext(FormasCtx);
  return <select name={props.name} value={props.value} defaultValue={props.defaultValue} onChange={(e) => props.onChange?.(e.target.value)} className={props.className ?? classe}>{formas.map((f) => <option key={f}>{f}</option>)}</select>;
}
