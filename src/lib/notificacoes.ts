/**
 * Save confirmations ("Salvo", "Alteração salva", "Excluído"): turns the history entries of one change
 * into a short message, and only shows it when the change came from the person using the page
 * (a click or key press moments ago), never from automatic updates like recurring bills.
 */
import { NOME_AREA, descreverItem, type Mudanca } from "@/lib/auditoria";

export type Mensagem = { tipo: "sucesso" | "info"; titulo: string; descricao?: string | undefined; desfazer?: Mudanca | undefined };

const TITULO = { criou: "Salvo", editou: "Alteração salva", excluiu: "Excluído", restaurou: "Restaurado" } as const;

export function mensagemDasMudancas(mudancas: Mudanca[]): Mensagem | null {
  if (!mudancas.length) return null;
  // Paying a bill (or undoing it) changes the bill and an expense together: say it in one line.
  const conta = mudancas.find((m) => m.area === "pagar" && m.acao === "editou" && (m.detalhe ?? "").includes("pagamento"));
  if (conta) {
    const nome = descreverItem("pagar", conta.item).descricao;
    if (conta.item["pagoEm"]) return { tipo: "sucesso", titulo: "Pagamento registrado", descricao: `${nome}. Lançado como despesa e descontado da conta.` };
    // The expense that paid it went to the trash; undoing brings it back and pays the bill again.
    const despesa = mudancas.find((m) => m.area === "despesas" && m.acao === "excluiu");
    return { tipo: "info", titulo: "Pagamento desfeito", descricao: `${nome} voltou a ficar em aberto${despesa ? " e a despesa foi para a lixeira" : ""}.`, desfazer: despesa };
  }
  // A partner withdrawal switched between pró-labore and profit distribution.
  const troca = mudancas.length === 1 && mudancas[0]!.area === "despesas" && mudancas[0]!.acao === "editou" ? /tipo: (pro labore|distribuição de lucros) → (pro labore|distribuição de lucros)/.exec(mudancas[0]!.detalhe ?? "") : null;
  if (troca) {
    const socio = String(mudancas[0]!.item["descricao"] ?? "").replace(/^.*·\s*/, "");
    return troca[2] === "pro labore"
      ? { tipo: "sucesso", titulo: "Retirada reclassificada", descricao: `${socio}: agora é pró-labore e diminui o lucro.` }
      : { tipo: "sucesso", titulo: "Retirada reclassificada", descricao: `${socio}: agora é distribuição de lucros e não diminui o lucro.` };
  }
  // A sale (or credit sale) that also moved the stock: one message about the sale, plus the stock change.
  const estoque = mudancas.filter((m) => m.area === "estoque" && m.acao === "editou" && (m.detalhe ?? "").startsWith("estoque:"));
  const outras = mudancas.filter((m) => !estoque.includes(m));
  if (estoque.length && outras.length === 1 && (outras[0]!.area === "vendas" || outras[0]!.area === "receber")) {
    const base = mensagemDasMudancas(outras)!;
    const nota = estoque.map((m) => `Estoque de ${descreverItem("estoque", m.item).descricao}: ${(m.detalhe ?? "").replace(/^estoque: /, "")}`).join("; ");
    const texto = base.descricao ?? "";
    return { ...base, descricao: `${texto}${texto.endsWith(".") ? "" : "."} ${nota}.` };
  }
  if (mudancas.length === 1) {
    const m = mudancas[0]!;
    const nome = `${NOME_AREA[m.area]}: ${descreverItem(m.area, m.item).descricao}`;
    if (m.acao === "excluiu") return { tipo: "info", titulo: TITULO.excluiu, descricao: `${nome}. Fica 30 dias na lixeira.`, desfazer: m };
    return { tipo: "sucesso", titulo: TITULO[m.acao], descricao: m.acao === "editou" && m.detalhe ? `${nome} (${m.detalhe})` : nome };
  }
  // A few related changes at once.
  const acoes = new Set(mudancas.map((m) => m.acao));
  const areas = [...new Set(mudancas.map((m) => NOME_AREA[m.area]))];
  const titulo = acoes.size === 1 && acoes.has("excluiu") ? `${mudancas.length} itens excluídos` : `${mudancas.length} alterações salvas`;
  return { tipo: acoes.has("excluiu") && acoes.size === 1 ? "info" : "sucesso", titulo, descricao: areas.join(", ") };
}

/* ---------- was it the user? ---------- */
let ultimaInteracao = 0;
let instalado = false;
const marcar = () => { ultimaInteracao = Date.now(); };

/** Remembers when the person last clicked, typed or submitted something. */
export function rastrearInteracao() {
  if (instalado || typeof document === "undefined") return;
  instalado = true;
  for (const ev of ["pointerdown", "click", "keydown", "submit", "change"]) document.addEventListener(ev, marcar, true);
}

/** True when a change happened within `ms` of a user action (saves to the database can take a moment). */
export const foiOUsuario = (ms = 6000) => Date.now() - ultimaInteracao <= ms;
