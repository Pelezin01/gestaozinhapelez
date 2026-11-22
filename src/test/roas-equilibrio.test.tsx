import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";

vi.mock("@/lib/marketing-summary.functions", () => ({ gerarResumoSemanal: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "order", "range", "limit", "eq", "maybeSingle", "single", "upsert", "insert"]) chain[m] = () => chain;
  chain["then"] = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(ok);
  return { supabase: { from: () => chain } };
});

import { arredondarParaCima, porProduto, roasEquilibrio, type MetasMkt } from "@/lib/marketing-metricas";
import { MarketingTab, type MktAcoes } from "@/components/painel/marketing";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { hojeLocal } from "@/lib/formatar";
import type { Mkt } from "@/components/painel/tipos";

describe("ROAS de equilíbrio", () => {
  it("é faturamento ÷ (faturamento − operação): com taxas de ~12% precisa de 1,14x para empatar", () => {
    const eq = roasEquilibrio(3061.2, 365.73)!;
    expect(eq).toBeCloseTo(1.1357, 4);
    // At exactly that ROAS the profit is zero.
    const anuncios = 3061.2 / eq;
    expect(3061.2 - anuncios - 365.73).toBeCloseTo(0, 6);
    expect(arredondarParaCima(eq)).toBe(1.14);
    expect(arredondarParaCima(1.2)).toBe(1.2);
  });
  it("não existe sem faturamento ou quando a operação come tudo", () => {
    expect(roasEquilibrio(0, 0)).toBeNull();
    expect(roasEquilibrio(100, 100)).toBeNull();
    expect(roasEquilibrio(100, 0)).toBe(1);
  });
  it("vem por produto", () => {
    const [x] = porProduto([{ id: "1", data: "2026-11-20", produto: "Curso", faturamento: 1000, anuncios: 900, operacao: 120, obs: "", conta: "c" }], []);
    expect(x!.roasEq).toBeCloseTo(1000 / 880, 6);
  });
});

describe("ROAS de equilíbrio na aba Marketing", () => {
  const hoje = hojeLocal();
  const itens: Mkt[] = [
    { id: "a", data: hoje, produto: "ZapLens", faturamento: 2456.1, anuncios: 2812.92, operacao: 288.31, obs: "", conta: "c" },
    { id: "b", data: hoje, produto: "Tinder Search", faturamento: 605.1, anuncios: 0, operacao: 77.42, obs: "", conta: "c" },
  ];
  const acoes = { addLanc: vi.fn(), addVarios: vi.fn(), delLanc: vi.fn(), delVarios: vi.fn(), addProd: vi.fn(), delProd: vi.fn() } as unknown as MktAcoes;
  function Tela() {
    const [metas, setMetas] = useState<MetasMkt>({ porProduto: {} });
    return <MercadoCtx.Provider value={null}><ContasCtx.Provider value={[{ id: "c", nome: "AGP PJ", tipo: "Banco", inicial: 0 }]}>
      <MarketingTab itens={itens} prods={["ZapLens", "Tinder Search"]} acoes={acoes} metas={metas} setMetas={setMetas} />
    </ContasCtx.Provider></MercadoCtx.Provider>;
  }

  it("mostra o equilíbrio, avisa quando o ROAS está abaixo e vira meta com um clique", () => {
    render(<Tela />);
    const kpi = screen.getByText("ROAS", { selector: "span" }).closest("div.rounded-xl")!;
    expect(kpi.textContent).toContain("1.09x");
    expect(kpi.textContent).toContain("Equilíbrio 1.14x");
    expect(kpi.querySelector("p.text-destructive")).toBeTruthy();
    expect(screen.getByText(/ROAS de equilíbrio no mês: 1.14x/)).toBeTruthy();
    expect(screen.getByText(/abaixo do equilíbrio: faltam 0.05x para empatar/)).toBeTruthy();
    // Per product: ZapLens needs 2456,10 ÷ (2456,10 − 288,31) = 1,13x and made 0,87x.
    const tabelaProd = screen.getByText("Equilíbrio", { selector: "th" }).closest("table")!;
    const zap = within(tabelaProd).getByText("ZapLens", { selector: "td" }).closest("tr")!;
    expect(zap.textContent).toContain("0.87x");
    expect(zap.textContent).toContain("1.13x");
    fireEvent.click(screen.getByRole("button", { name: "Usar 1.14x como meta mínima" }));
    expect((screen.getByLabelText("ROAS mínimo para todos os produtos") as HTMLInputElement).value).toBe("1.14");
    expect(screen.queryByRole("button", { name: /como meta mínima/ })).toBeNull();
  });
});
