import { useContext, useState } from "react";
import { ehEstrangeira, moedaDe, simboloDe, taxaDaTransferencia } from "@/lib/account-balances";
import { brl, cotacaoFmt, dinheiro, r2, uid } from "@/lib/formatar";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { ContaSelect } from "@/components/painel/contexto";
import type { Conta, Transf } from "@/components/painel/tipos";

/** What reaches the destination: reais ÷ rate when sending reais, reais = amount × rate when receiving reais. */
export function valorRecebido(origem: Conta | undefined, destino: Conta | undefined, valor: number, cotacao: number) {
  if (moedaDe(origem) === moedaDe(destino) || !(cotacao > 0)) return valor;
  if (!ehEstrangeira(origem)) return valor / cotacao;
  if (!ehEstrangeira(destino)) return valor * cotacao;
  return valor;
}

/** Reads the transfer fields; between different currencies the amount received is stored as typed.
 * With "taxa_como_despesa" checked, the agreed rate is kept and the shortfall becomes a fee expense. */
export function lerTransferencia(f: FormData, contas: Conta[], data: string): Transf | string {
  const de = String(f.get("de") ?? ""), para = String(f.get("para") ?? ""), valor = Number(f.get("valor"));
  if (de === para) return "Escolha contas diferentes.";
  if (!(valor > 0)) return "Informe um valor maior que zero.";
  const origem = contas.find((c) => c.id === de), destino = contas.find((c) => c.id === para);
  if (moedaDe(origem) === moedaDe(destino)) return { id: uid(), data, de, para, valor };
  const valorDestino = Number(f.get("valor_destino"));
  if (!(valorDestino > 0)) return "Informe quanto chegou na conta de destino.";
  const t: Transf = { id: uid(), data, de, para, valor, valorDestino: r2(valorDestino) };
  const cotacao = Number(f.get("cotacao"));
  if (f.get("taxa_como_despesa") === "on" && cotacao > 0) {
    const comCotacao = { ...t, cotacao };
    if (taxaDaTransferencia(comCotacao, contas) > 0) return comCotacao;
  }
  return t;
}

/** From/to/amount fields; when the currencies differ, asks for the rate and the amount received. */
export function CamposTransferencia({ inp }: { inp: string }) {
  const contas = useContext(ContasCtx);
  const mercado = useContext(MercadoCtx);
  const [de, setDe] = useState(contas[0]?.id ?? "");
  const [para, setPara] = useState(contas[1]?.id ?? contas[0]?.id ?? "");
  const [valor, setValor] = useState("");
  const [cot, setCot] = useState<string | null>(null);
  const [recebido, setRecebido] = useState<string | null>(null);
  const [taxaComoDespesa, setTaxaComoDespesa] = useState(true);
  const origem = contas.find((c) => c.id === de), destino = contas.find((c) => c.id === para);
  const mo = moedaDe(origem), md = moedaDe(destino);
  const cambio = mo !== md;
  // The side quoted against reais (none when moving between two foreign currencies).
  const estrangeira = !ehEstrangeira(origem) ? destino : !ehEstrangeira(destino) ? origem : undefined;
  const comercial = estrangeira ? mercado?.moedas[moedaDe(estrangeira)]?.valor : undefined;
  const sugerida = estrangeira?.cotacao ?? comercial;
  const cotTxt = cot ?? (sugerida ? String(+sugerida.toFixed(4)) : "");
  const cotacao = Number(cotTxt) || 0;
  const v = Number(valor) || 0;
  const calculado = estrangeira && cotacao > 0 && v > 0 ? valorRecebido(origem, destino, v, cotacao) : 0;
  const recebidoTxt = recebido ?? (calculado ? String(r2(calculado)) : "");
  const r = Number(recebidoTxt) || 0;
  const efetiva = estrangeira && v > 0 && r > 0 ? (ehEstrangeira(origem) ? r / v : v / r) : 0;
  // A fee only exists when the person typed what really arrived and it is short of the agreed rate.
  const taxa = recebido !== null && estrangeira && cotacao > 0 && r > 0
    ? taxaDaTransferencia({ id: "", data: "", de, para, valor: v, valorDestino: r, cotacao }, contas) : 0;
  const trocarConta = (set: (x: string) => void) => (x: string) => { set(x); setCot(null); setRecebido(null); };
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">De<ContaSelect name="de" value={de} onChange={trocarConta(setDe)} /></label>
        <label className="block text-sm">Para<ContaSelect name="para" value={para} onChange={trocarConta(setPara)} /></label>
        <label className={`block text-sm ${cambio && estrangeira ? "" : "col-span-2"}`}>Valor enviado ({simboloDe(mo)})
          <input name="valor" type="number" min="0.01" step="any" required placeholder="0,00" value={valor} onChange={(e) => { setValor(e.target.value); setRecebido(null); }} className={inp} />
        </label>
        {cambio && estrangeira && <label className="block text-sm">Cotação (R$ por {simboloDe(moedaDe(estrangeira))} 1)
          <input name="cotacao" type="number" min="0.0001" step="any" required placeholder="5,99" value={cotTxt} onChange={(e) => { setCot(e.target.value); setRecebido(null); }} className={inp} />
          {comercial ? <span className="mt-1 block text-xs text-muted-foreground">Comercial agora: R$ {cotacaoFmt(comercial)}{Math.abs(comercial - cotacao) > 0.00005 && <> · <button type="button" onClick={() => { setCot(String(+comercial.toFixed(4))); setRecebido(null); }} className="font-semibold text-primary underline">usar</button></>}</span> : null}
        </label>}
        {cambio && <label className="col-span-2 block text-sm">Valor recebido em {destino?.nome} ({simboloDe(md)})
          <input name="valor_destino" type="number" min="0.01" step="any" required placeholder="0,00" value={recebidoTxt} onChange={(e) => setRecebido(e.target.value)} className={inp} />
        </label>}
      </div>
      {cambio && v > 0 && r > 0 && <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        Saem <b className="text-foreground">{dinheiro(v, mo)}</b> de {origem?.nome} e entram <b className="text-foreground">{dinheiro(r, md)}</b> em {destino?.nome}
        {efetiva ? <> · cotação efetiva R$ {cotacaoFmt(efetiva)}</> : null}.{taxa ? null : " Se houve taxa, ajuste o valor recebido."}
      </p>}
      {taxa > 0 && <label className="flex items-start gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs">
        <input type="checkbox" name="taxa_como_despesa" checked={taxaComoDespesa} onChange={(e) => setTaxaComoDespesa(e.target.checked)} className="mt-0.5" />
        <span>Lançar a diferença de <b>{brl(taxa)}</b> como despesa "Taxa de câmbio". Ela entra no resultado, e a conta em {simboloDe(moedaDe(estrangeira))} fica com a cotação de R$ {cotacaoFmt(cotacao)}. Sem marcar, a taxa fica embutida na cotação efetiva.</span>
      </label>}
    </>
  );
}
