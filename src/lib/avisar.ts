import { toast } from "sonner";

/** One place for every confirmation in the dashboard, so they all look and behave the same. */
export function avisar(tipo: "sucesso" | "info" | "erro", titulo: string, descricao?: string, acao?: { rotulo: string; acao: () => void }) {
  const opcoes = { description: descricao, duration: acao ? 7000 : 3500, ...(acao ? { action: { label: acao.rotulo, onClick: acao.acao } } : {}) };
  if (tipo === "erro") toast.error(titulo, opcoes);
  else if (tipo === "info") toast.info(titulo, opcoes);
  else toast.success(titulo, opcoes);
}
