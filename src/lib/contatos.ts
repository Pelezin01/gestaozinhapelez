/** Customers and suppliers (clientes e fornecedores), matched to records by name. */
export const CONTATOS_KEY = "painel-contatos-v1";

export type TipoContato = "cliente" | "fornecedor" | "ambos";
export type Contato = { id: string; nome: string; tipo: TipoContato; telefone?: string | undefined; email?: string | undefined; documento?: string | undefined; obs?: string | undefined };

export const chaveNome = (s: string | null | undefined) => (s ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");

export function carregarContatos(raw: string | null): Contato[] {
  try {
    const d: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(d) ? (d as Contato[]).filter((x) => x && typeof x.id === "string" && typeof x.nome === "string") : [];
  } catch { return []; }
}

/** Names used in records that are not registered yet, so they can be added in one click. */
export function nomesSemCadastro(contatos: Contato[], clientes: (string | undefined)[], fornecedores: (string | undefined)[]) {
  const ja = new Set(contatos.map((c) => chaveNome(c.nome)));
  const out = new Map<string, { nome: string; tipo: TipoContato }>();
  const add = (n: string | undefined, tipo: "cliente" | "fornecedor") => {
    const k = chaveNome(n);
    if (!k || ja.has(k)) return;
    const atual = out.get(k);
    out.set(k, { nome: (n ?? "").trim(), tipo: atual && atual.tipo !== tipo ? "ambos" : tipo });
  };
  clientes.forEach((n) => add(n, "cliente"));
  fornecedores.forEach((n) => add(n, "fornecedor"));
  return [...out.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
