import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { escolher, sincroniza } from "@/lib/cloud-sync";

describe("sincronização com a conta", () => {
  it("envia dados locais que a conta ainda não tem", () => expect(escolher('{"v":[1]}', undefined, false)).toBe("subir"));
  it("baixa os dados da conta num aparelho novo", () => expect(escolher(null, '{"v":[1]}', false)).toBe("baixar"));
  it("não troca lançamentos reais por uma cópia vazia de outro aparelho", () => expect(escolher('{"vendas":[{"id":1}]}', '{"vendas":[]}', false)).toBe("subir"));
  it("depois de sincronizado, a conta vale", () => expect(escolher('{"vendas":[{"id":1}]}', '{"vendas":[]}', true)).toBe("baixar"));
  it("tema e backups ficam só no aparelho", () => {
    expect(sincroniza("painel-tema-v1")).toBe(false);
    expect(sincroniza("painel-financeiro-v1-backup-antes-limpeza")).toBe(false);
    expect(sincroniza("painel-financeiro-v1")).toBe(true);
  });
});

import { mesclar } from "@/lib/cloud-sync";
describe("lançar em dois aparelhos ao mesmo tempo", () => {
  const v = (id: string) => ({ id, valor: 10 });
  const base = { vendas: [v("a")], despesas: [] };
  it("mantém o lançamento do celular e o do computador", () => {
    const nuvem = { vendas: [v("a"), v("cel")], despesas: [] };
    const local = { vendas: [v("a"), v("pc")], despesas: [] };
    expect((mesclar(base, nuvem, local) as typeof base).vendas.map((x) => x.id).sort()).toEqual(["a", "cel", "pc"]);
  });
  it("um lançamento apagado no outro aparelho continua apagado", () => {
    const nuvem = { vendas: [], despesas: [] };
    const local = { vendas: [v("a"), v("pc")], despesas: [] };
    expect((mesclar(base, nuvem, local) as typeof base).vendas.map((x) => x.id)).toEqual(["pc"]);
  });
  it("um lançamento apagado neste aparelho não volta", () => {
    const nuvem = { vendas: [v("a"), v("cel")], despesas: [] };
    const local = { vendas: [], despesas: [] };
    expect((mesclar(base, nuvem, local) as typeof base).vendas.map((x) => x.id)).toEqual(["cel"]);
  });
});
