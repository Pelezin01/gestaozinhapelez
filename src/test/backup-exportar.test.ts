import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { aplicarBackup, coletarBackup, resumoBackup, validarBackup } from "@/lib/backup";
import { nomeAba, paraCSV } from "@/lib/exportar";
import { carregarContatos, chaveNome, nomesSemCadastro } from "@/lib/contatos";

function memoria(inicial: Record<string, string>) {
  const m = new Map(Object.entries(inicial));
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

describe("backup", () => {
  const dados = { "painel-financeiro-v1": JSON.stringify({ vendas: [{ id: "a" }], despesas: [] }), "painel-tema-v1": "escuro", "painel-financeiro-v1-backup-antes-limpeza": "{}", "outra-coisa": "1" };
  it("leva só os dados do painel que sincronizam", () => {
    const b = coletarBackup(memoria(dados), "eu@x.com", "2026-11-05T10:00:00Z");
    expect(Object.keys(b.dados)).toEqual(["painel-financeiro-v1"]);
    expect(resumoBackup(b).vendas).toBe(1);
  });
  it("valida antes de restaurar", () => {
    const b = coletarBackup(memoria(dados), "eu", "t");
    expect(validarBackup(JSON.stringify(b)).ok).toBe(true);
    expect(validarBackup("não é json").ok).toBe(false);
    expect(validarBackup(JSON.stringify({ app: "outro", dados: {} })).ok).toBe(false);
    expect(validarBackup(JSON.stringify({ ...b, dados: { "painel-tema-v1": "x" } })).ok).toBe(false);
    expect(validarBackup(JSON.stringify({ ...b, dados: { "painel-contas-v1": "{quebrado" } })).ok).toBe(false);
  });
  it("restaura trocando os dados do painel e mantendo tema e outros", () => {
    const s = memoria({ ...dados, "painel-contas-v1": "[]" });
    aplicarBackup(s, coletarBackup(memoria({ "painel-financeiro-v1": '{"vendas":[],"despesas":[]}' }), "eu", "t"));
    expect(s.dump()).toEqual({ "painel-financeiro-v1": '{"vendas":[],"despesas":[]}', "painel-tema-v1": "escuro", "painel-financeiro-v1-backup-antes-limpeza": "{}", "outra-coisa": "1" });
  });
});

describe("exportação", () => {
  it("CSV no formato do Excel em português", () => {
    const csv = paraCSV({ nome: "Vendas", colunas: ["Produto", "Valor"], linhas: [["Vela; grande", 1234.5], ['Diz "oi"', null]] });
    expect(csv).toBe('\uFEFFProduto;Valor\r\n"Vela; grande";1234,5\r\n"Diz ""oi""";');
  });
  it("nome de aba válido no Excel", () => expect(nomeAba("Contas a pagar / receber [2026]: resumo geral")).toBe("Contas a pagar   receber  2026 "));
});

describe("clientes e fornecedores", () => {
  it("compara nomes sem acento, caixa ou espaços extras", () => expect(chaveNome("  José  da Silva ")).toBe(chaveNome("jose da silva")));
  it("sugere nomes usados nos lançamentos que ainda não estão cadastrados", () => {
    const c = carregarContatos(JSON.stringify([{ id: "1", nome: "Ana", tipo: "cliente" }]));
    expect(nomesSemCadastro(c, ["ana", "Bruno", undefined, "Bruno"], ["Bruno", "Atacado Sul"])).toEqual([
      { nome: "Atacado Sul", tipo: "fornecedor" }, { nome: "Bruno", tipo: "ambos" },
    ]);
  });
});
