import { useContext, useEffect, useState } from "react";
import { X } from "lucide-react";
import { criarCambio, criarCambioDireto } from "@/lib/exchange";
import type { Despesa } from "@/lib/partner-withdrawals";
import { brl, cotacaoFmt, hojeLocal, r2, uid } from "@/lib/formatar";
import { cotacaoOuUm, ehEstrangeira, moedaDe, simboloDe } from "@/lib/account-balances";
import { CamposTransferencia, lerTransferencia } from "@/components/painel/transferencia";
import { CatsCtx, ContasCtx } from "@/components/painel/contextos";
import { ContaSelect, FormaSelect } from "@/components/painel/contexto";
import type { Estoque, Transf, Venda } from "@/components/painel/tipos";
import type { ContaPagar } from "@/lib/contas-pagar";

export function Modal({ onClose, produtos, estoque, onVenda, onDespesa, onTransf, clientes = [], fornecedores = [], onContaPagar }: { onClose: () => void; produtos: string[]; estoque: Estoque[]; onVenda: (v: Venda, fiado?: { cliente: string; vencimento: string; entrada: number; forma?: string | undefined; descricao?: string | undefined }) => void; onDespesa: (d: Despesa) => void; onTransf: (t: Transf) => void; clientes?: string[]; fornecedores?: string[]; onContaPagar?: (c: ContaPagar) => void }) {
  const hoje = hojeLocal();
  const cats = useContext(CatsCtx);
  const contas = useContext(ContasCtx);
  const [tipo, setTipo] = useState<"receita" | "despesa" | "transferencia" | "cambio">("receita");
  const [cb, setCb] = useState({ dolares: "", compra: "", venda: "" });
  const [direto, setDireto] = useState(false);
  const spread = (Number(cb.dolares) || 0) * ((Number(cb.venda) || 0) - (Number(cb.compra) || 0));
  const [status, setStatus] = useState<"pago" | "pendente">("pago");
  const [aPagar, setAPagar] = useState(false);
  const [prodId, setProdId] = useState("");
  const [qtd, setQtd] = useState("1");
  const [erro, setErro] = useState("");
  const [valorTxt, setValorTxt] = useState("");
  const [valorManual, setValorManual] = useState(false);
  const [contaId, setContaId] = useState(contas[0]?.id ?? "");
  const contaSel = contas.find((c) => c.id === contaId);
  // An expense paid from a foreign account is typed in that currency and enters the P&L in reais.
  const despEstrangeira = tipo === "despesa" && ehEstrangeira(contaSel);
  const [valorDesp, setValorDesp] = useState("");
  const sel = estoque.find((x) => x.id === prodId);
  // Total follows product price × quantity until the user types their own amount.
  useEffect(() => { if (sel && !valorManual) setValorTxt(String(+(sel.preco * (Number(qtd) || 0)).toFixed(2))); }, [sel, qtd, valorManual]);
  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "");
    const valor = Number(g("valor"));
    if (tipo === "cambio") {
      const dolares = Number(cb.dolares), compra = Number(cb.compra), venda = Number(cb.venda);
      if (!(dolares > 0 && compra > 0 && venda > 0)) { setErro("Preencha dólares e cotações."); return; }
      if (direto) { onVenda(criarCambioDireto({ data: g("data"), dolares, compra, venda, conta: g("entrada_conta"), forma: g("forma") || undefined }, uid).venda); onClose(); return; }
      const op = criarCambio({ data: g("data"), dolares, compra, venda, contaEntrada: g("entrada_conta"), contaRepasse: g("repasse_conta"), forma: g("forma") || undefined }, uid);
      onVenda(op.venda); onDespesa(op.despesa);
    } else if (tipo === "transferencia") {
      const t = lerTransferencia(f, contas, g("data"));
      if (typeof t === "string") { setErro(t); return; }
      onTransf(t);
    } else if (tipo === "despesa") {
      if (!(valor > 0)) { setErro("Informe um valor maior que zero."); return; }
      const emReais = despEstrangeira ? r2(valor * cotacaoOuUm(contaSel)) : valor;
      if (aPagar && onContaPagar) onContaPagar({ id: uid(), descricao: g("descricao"), fornecedor: g("fornecedor") || undefined, valor: emReais, vencimento: g("data"), tipo: g("categoria"), conta: g("conta"), forma: g("forma") || undefined });
      else onDespesa({ id: uid(), data: g("data"), descricao: g("descricao"), tipo: g("categoria"), valor: emReais, conta: g("conta"), forma: g("forma") || undefined, ...(despEstrangeira ? { valorMoeda: valor } : {}) });
    } else {
      const q = Number(qtd) || 1;
      const produto = sel?.produto || g("nome") || g("descricao") || "Receita";
      // Registered products take their unit cost from the Produtos tab.
      const custo = sel ? sel.custo : Number(g("custo") || 0);
      onVenda({ id: uid(), data: g("data"), produto, categoria: g("categoria"), qtd: q, preco: valor / q, custo, conta: g("conta"), forma: g("forma") || undefined, cliente: g("cliente") || undefined },
        status === "pendente" ? { cliente: g("cliente"), vencimento: g("vencimento"), entrada: Number(g("entrada") || 0), forma: g("forma") || undefined } : undefined);
    }
    onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-xl border border-border bg-card p-6">
        <div className="flex items-center justify-between"><h3 className="font-display text-xl font-bold">Nova transação</h3><button type="button" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Tipo<select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={inp}><option value="receita">Receita</option><option value="despesa">Despesa</option><option value="transferencia">Transferência</option><option value="cambio">Operação de câmbio</option></select></label>
          {tipo === "receita" ? <label className="block text-sm">Status<select name="status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inp}><option value="pago">Pago</option><option value="pendente">Pendente (fiado)</option></select></label>
            : <label className="block text-sm">{tipo === "despesa" && aPagar ? "Vencimento" : "Data"}<input name="data" type="date" defaultValue={hoje} required className={inp} /></label>}
        </div>
        {tipo === "cambio" && <>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-sm">Dólares (US$)<input type="number" min="0.01" step="any" required value={cb.dolares} onChange={(e) => setCb({ ...cb, dolares: e.target.value })} className={inp} /></label>
            <label className="block text-sm">Cotação compra<input type="number" min="0.0001" step="any" required placeholder="5,42" value={cb.compra} onChange={(e) => setCb({ ...cb, compra: e.target.value })} className={inp} /></label>
            <label className="block text-sm">Cotação venda<input type="number" min="0.0001" step="any" required placeholder="5,52" value={cb.venda} onChange={(e) => setCb({ ...cb, venda: e.target.value })} className={inp} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={direto} onChange={(e) => setDireto(e.target.checked)} />Cliente pagou direto ao fornecedor</label>
          {direto ? <label className="block text-sm">Spread entra na conta<ContaSelect name="entrada_conta" /></label> : <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">Cliente paga na conta<ContaSelect name="entrada_conta" /></label>
            <label className="block text-sm">Repasse sai da conta<ContaSelect name="repasse_conta" /></label>
          </div>}
          <div className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            {direto ? <p>Só o spread entra na sua conta. Cliente pagou {brl((Number(cb.dolares) || 0) * (Number(cb.venda) || 0))} direto ao fornecedor.</p> : <>
            <p>Entrada do cliente: <b className="text-foreground">{brl((Number(cb.dolares) || 0) * (Number(cb.venda) || 0))}</b></p>
            <p>Repasse ao vendedor: <b className="text-foreground">{brl((Number(cb.dolares) || 0) * (Number(cb.compra) || 0))}</b></p></>}
            <p>Seu lucro (spread): <b className={spread >= 0 ? "text-primary" : "text-destructive"}>{brl(spread)}</b></p>
          </div>
        </>}
        {tipo !== "transferencia" && tipo !== "cambio" && <label className="block text-sm">Descrição<input name="descricao" required={tipo === "despesa"} placeholder={tipo === "receita" ? "Ex: Venda produto A" : "Ex: Aluguel"} className={inp} /></label>}
        {tipo === "receita" && <>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2 text-sm">Produto
              <select aria-label="Produto" value={prodId} onChange={(e) => { setProdId(e.target.value); setValorManual(false); }} className={inp}><option value="">Sem produto</option>{estoque.map((x) => <option key={x.id} value={x.id}>{x.produto} ({x.qtd} un.)</option>)}</select>
              {!sel && <><input name="nome" list="prods" placeholder="Ou digite o nome" className={inp} /><datalist id="prods">{produtos.map((p) => <option key={p} value={p} />)}</datalist></>}
            </div>
            <label className="block text-sm">Quantidade<input name="qtd" type="number" min="0.01" step="any" required value={qtd} onChange={(e) => setQtd(e.target.value)} className={inp} /></label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">Valor total (R$)<input name="valor" value={valorTxt} onChange={(e) => { setValorTxt(e.target.value); setValorManual(true); }} type="number" min="0" step="any" required placeholder="0,00" className={inp} /></label>
            <label className="block text-sm">Data<input name="data" type="date" defaultValue={hoje} required className={inp} /></label>
          </div>
          {sel ? <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Custo calculado pela aba Produtos: <b className="text-foreground">{brl(sel.custo * (Number(qtd) || 0))}</b> ({brl(sel.custo)} por un.) · Em estoque: {sel.qtd} un.</p>
            : <label className="block text-sm">Custo por unidade (R$)<input name="custo" type="number" min="0" step="any" defaultValue={0} className={inp} /></label>}
        </>}
        {tipo === "despesa" && <label className="block text-sm">Valor ({simboloDe(moedaDe(despEstrangeira ? contaSel : undefined))})<input name="valor" type="number" min="0" step="any" required placeholder="0,00" value={valorDesp} onChange={(e) => setValorDesp(e.target.value)} className={inp} /></label>}
        {despEstrangeira && <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Sai {simboloDe(moedaDe(contaSel))} {(Number(valorDesp) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} de {contaSel?.nome} e entra no resultado como <b className="text-foreground">{brl((Number(valorDesp) || 0) * cotacaoOuUm(contaSel))}</b> ({simboloDe(moedaDe(contaSel))} 1 = R$ {cotacaoFmt(cotacaoOuUm(contaSel))}).</p>}
        {tipo === "despesa" && onContaPagar && <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Situação<select value={aPagar ? "pagar" : "paga"} onChange={(e) => setAPagar(e.target.value === "pagar")} className={inp}><option value="paga">Já paga</option><option value="pagar">A pagar (vai para Contas a pagar)</option></select></label>
          {aPagar && <label className="block text-sm">Fornecedor<input name="fornecedor" list="nt-fornecedores" placeholder="Opcional" className={inp} /><datalist id="nt-fornecedores">{fornecedores.map((x) => <option key={x} value={x} />)}</datalist></label>}
        </div>}
        {tipo === "receita" && status === "pago" && <label className="block text-sm">Cliente <span className="text-muted-foreground">(opcional)</span><input name="cliente" list="nt-clientes" placeholder="Quem comprou" className={inp} /><datalist id="nt-clientes">{clientes.map((x) => <option key={x} value={x} />)}</datalist></label>}
        {tipo === "cambio" ? null : tipo === "transferencia" ? <CamposTransferencia inp={inp} /> : <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Categoria<select name="categoria" key={tipo + (sel ? "f" : "")} defaultValue={tipo === "receita" && sel ? "Físico" : undefined} className={inp}>{(tipo === "receita" ? cats.receitas : cats.despesas).map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="block text-sm">Conta<ContaSelect name="conta" value={contaId} onChange={setContaId} /></label>
        </div>}
        {tipo !== "transferencia" && <label className="block text-sm">Forma de pagamento<FormaSelect name="forma" /></label>}
        {tipo === "receita" && status === "pendente" && <div className="grid grid-cols-3 gap-2">
          <label className="block text-sm">Cliente<input name="cliente" required list="nt-clientes" className={inp} /><datalist id="nt-clientes">{clientes.map((x) => <option key={x} value={x} />)}</datalist></label>
          <label className="block text-sm">Vencimento<input name="vencimento" type="date" required className={inp} /></label>
          <label className="block text-sm">Entrada paga<input name="entrada" type="number" min="0" step="any" defaultValue={0} className={inp} /></label>
        </div>}
        {erro && <p className="text-sm text-destructive">{erro}</p>}
        <button className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground hover:opacity-90">{tipo === "despesa" && aPagar ? "Agendar conta a pagar" : "Salvar transação"}</button>
      </form>
    </div>
  );
}
