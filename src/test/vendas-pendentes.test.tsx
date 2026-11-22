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

import { gravarExtra, pendentesDe, projetarRecuperacao, type MetasMkt } from "@/lib/marketing-metricas";
import { acharCabecalho, detectarMapaMkt, montarLinhas } from "@/lib/marketing-importar";
import { lerCSV } from "@/lib/conciliacao";
import { MarketingTab, type MktAcoes } from "@/components/painel/marketing";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { hojeLocal } from "@/lib/formatar";
import type { Mkt } from "@/components/painel/tipos";

describe("vendas pendentes na importação", () => {
  it("lista de vendas: aguardando pagamento vira pendente (com valor e líquido), recusada não", () => {
    const t = lerCSV("Codigo;DataVenda;DataAprovacao;Status;Produto;ValorVenda;ValorComissao\nA1;20/11/2026 10:00;20/11/2026 10:01;Aprovado;Zap;R$ 37,90;R$ 33,17\nA2;20/11/2026 11:00;;Aguardando pagamento;Zap;R$ 37,90;R$ 33,17\nA3;21/11/2026 09:00;;Aguardando pagamento;Bump;R$ 17,90;R$ 15,49\nA4;21/11/2026 09:30;;Recusado;Zap;R$ 37,90;R$ 33,17");
    const ini = acharCabecalho(t);
    const r = montarLinhas(t, ini, detectarMapaMkt(t[ini]!), { produtoFixo: "", dataFixa: "" });
    expect(r.pendentes).toBe(2);
    expect(r.naoAprovadas).toBe(3);
    expect(r.linhas).toEqual([
      { chave: "2026-11-20|Zap", data: "2026-11-20", produto: "Zap", faturamento: 37.9, anuncios: 0, operacao: 4.73, vendas: 1, linhas: 1, pendentes: 1, pendValor: 37.9, pendLiquido: 33.17 },
      { chave: "2026-11-21|Bump", data: "2026-11-21", produto: "Bump", faturamento: 0, anuncios: 0, operacao: 0, vendas: 0, linhas: 0, pendentes: 1, pendValor: 17.9, pendLiquido: 15.49 },
    ]);
  });
});

describe("projeção de recuperação", () => {
  it("8% de 55 pendentes: soma valor e líquido e projeta caixa", () => {
    const p = pendentesDe([{ obs: gravarExtra("", { pend: 50, pendv: 1895, pendl: 1658.5 }) }, { obs: gravarExtra("x", { pend: 5, pendv: 100 }) }, { obs: "" }]);
    expect(p).toEqual({ n: 55, valor: 1995, liquido: 1758.5 });
    const r = projetarRecuperacao(p, 0.08);
    expect(r.vendas).toBeCloseTo(4.4, 6);
    expect(r.faturamento).toBeCloseTo(159.6, 6);
    expect(r.caixa).toBeCloseTo(140.68, 6);
    expect(r.taxas).toBeCloseTo(18.92, 6);
  });
});

describe("quadro Vendas pendentes", () => {
  const hoje = hojeLocal();
  const itens: Mkt[] = [
    { id: "a", data: hoje, produto: "Zap", faturamento: 1000, anuncios: 1000, operacao: 120, obs: gravarExtra("", { vendas: 26, pend: 20, pendv: 758, pendl: 663.4 }), conta: "c" },
  ];
  const acoes = { addLanc: vi.fn(), addVarios: vi.fn(), delLanc: vi.fn(), delVarios: vi.fn(), addProd: vi.fn(), delProd: vi.fn() } as unknown as MktAcoes;
  function Tela() {
    const [metas, setMetas] = useState<MetasMkt>({ porProduto: {} });
    return <MercadoCtx.Provider value={null}><ContasCtx.Provider value={[{ id: "c", nome: "AGP PJ", tipo: "Banco", inicial: 0 }]}>
      <MarketingTab itens={itens} prods={["Zap"]} acoes={acoes} metas={metas} setMetas={setMetas} />
    </ContasCtx.Provider></MercadoCtx.Provider>;
  }
  it("mostra pendentes e projeta 8% (ajustável) sem mexer no faturamento real", () => {
    localStorage.removeItem("painel-mkt-recuperacao-v1");
    render(<Tela />);
    const card = screen.getByRole("heading", { name: "Vendas pendentes" }).closest("div.rounded-xl")!;
    const t = () => card.textContent!.replace(/\s/g, " ");
    expect(t()).toContain("20");
    expect(t()).toContain("R$ 758,00");
    expect(t()).toContain("R$ 663,40");
    expect((screen.getByLabelText("Porcentagem de recuperação") as HTMLInputElement).value).toBe("8");
    expect(t()).toContain("+R$ 53,07"); // 663,40 × 8%
    expect(t()).toContain("-R$ 120,00 → -R$ 66,93");
    expect(t()).toContain("1.00x → 1.06x");
    fireEvent.change(screen.getByLabelText("Porcentagem de recuperação"), { target: { value: "20" } });
    expect(t()).toContain("+R$ 132,68");
    expect(localStorage.getItem("painel-mkt-recuperacao-v1")).toBe("20");
    // The real revenue KPI stays R$ 1.000,00.
    expect(screen.getByText("Faturamento", { selector: "span" }).closest("div.rounded-xl")!.textContent!.replace(/\s/g, " ")).toContain("R$ 1.000,00");
  });
});

describe("vendas pendentes lançadas à mão", () => {
  const hoje = hojeLocal();
  const itens: Mkt[] = [
    { id: "a", data: hoje, produto: "ZapLens", faturamento: 1000, anuncios: 1000, operacao: 120, obs: gravarExtra("Importado de x.xlsx", { vendas: 26 }), conta: "c" },
  ];
  const acoes = { addLanc: vi.fn(), addVarios: vi.fn(), delLanc: vi.fn(), delVarios: vi.fn(), addProd: vi.fn(), delProd: vi.fn() } as unknown as MktAcoes;
  function Tela() {
    const [metas, setMetas] = useState<MetasMkt>({ porProduto: {} });
    return <MercadoCtx.Provider value={null}><ContasCtx.Provider value={[{ id: "c", nome: "AGP PJ", tipo: "Banco", inicial: 0 }]}>
      <MarketingTab itens={itens} prods={["ZapLens"]} acoes={acoes} metas={metas} setMetas={setMetas} />
    </ContasCtx.Provider></MercadoCtx.Provider>;
  }
  it("adiciona, projeta 8%, aparece no produto, fica salvo e pode ser excluído", () => {
    localStorage.removeItem("painel-mkt-pendentes-v1");
    localStorage.removeItem("painel-mkt-recuperacao-v1");
    window.confirm = () => true;
    render(<Tela />);
    const card = screen.getByRole("heading", { name: "Vendas pendentes" }).closest("div.rounded-xl")!;
    const t = () => card.textContent!.replace(/\s/g, " ");
    expect(t()).toContain("Nenhuma venda pendente no mês");
    fireEvent.change(screen.getByLabelText("Produto", { selector: "input[name=produto]" }), { target: { value: "ZapLens" } });
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "54" } });
    fireEvent.change(screen.getByLabelText("Valor total (R$)", { selector: "input[name=valor]" }), { target: { value: "1900.60" } });
    fireEvent.change(screen.getByLabelText("Líquido (R$)"), { target: { value: "1653.81" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(t()).toContain("R$ 1.900,60");
    expect(t()).toContain("R$ 1.653,81");
    expect(t()).toContain("+R$ 132,30"); // 1.653,81 × 8%
    const salvo = JSON.parse(localStorage.getItem("painel-mkt-pendentes-v1")!);
    expect(salvo).toMatchObject([{ data: hoje, produto: "ZapLens", qtd: 54, valor: 1900.6, liquido: 1653.81 }]);
    const tabelaProd = screen.getByText("Equilíbrio", { selector: "th" }).closest("table")!;
    expect(within(tabelaProd).getByText("ZapLens", { selector: "td" }).closest("tr")!.textContent!.replace(/\s/g, " ")).toContain("54 · R$ 1.900,60");

    // Without the net value, it is estimated by the month's fee share (120 ÷ 1000 = 12%).
    fireEvent.change(screen.getByLabelText("Quantidade"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Valor total (R$)", { selector: "input[name=valor]" }), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(t()).toContain("R$ 1.741,81"); // 1.653,81 + 100 × 88%

    fireEvent.click(screen.getAllByRole("button", { name: /Excluir pendentes de/ })[0]!);
    expect(JSON.parse(localStorage.getItem("painel-mkt-pendentes-v1")!)).toHaveLength(1);
  });
});

import { percentualParaEmpatar } from "@/lib/marketing-metricas";

describe("cenários de recuperação", () => {
  it("calcula a % que zera o prejuízo", () => {
    expect(percentualParaEmpatar(-120, 663.4)).toBeCloseTo(18.09, 2);
    expect(percentualParaEmpatar(50, 663.4)).toBe(0);
    expect(percentualParaEmpatar(-1000, 663.4)).toBeNull();
    expect(percentualParaEmpatar(-10, 0)).toBeNull();
  });

  it("controle deslizante, atalhos e tabela de cenários mudam a projeção", () => {
    localStorage.removeItem("painel-mkt-recuperacao-v1");
    localStorage.removeItem("painel-mkt-pendentes-v1");
    const hoje = hojeLocal();
    const itens: Mkt[] = [{ id: "a", data: hoje, produto: "Zap", faturamento: 1000, anuncios: 1000, operacao: 120, obs: gravarExtra("", { vendas: 26, pend: 20, pendv: 758, pendl: 663.4 }), conta: "c" }];
    const acoes = { addLanc: vi.fn(), addVarios: vi.fn(), delLanc: vi.fn(), delVarios: vi.fn(), addProd: vi.fn(), delProd: vi.fn() } as unknown as MktAcoes;
    function Tela() {
      const [metas, setMetas] = useState<MetasMkt>({ porProduto: {} });
      return <MercadoCtx.Provider value={null}><ContasCtx.Provider value={[{ id: "c", nome: "AGP PJ", tipo: "Banco", inicial: 0 }]}>
        <MarketingTab itens={itens} prods={["Zap"]} acoes={acoes} metas={metas} setMetas={setMetas} />
      </ContasCtx.Provider></MercadoCtx.Provider>;
    }
    render(<Tela />);
    const card = screen.getByRole("heading", { name: "Vendas pendentes" }).closest("div.rounded-xl") as HTMLElement;
    const t = () => card.textContent!.replace(/\s/g, " ");
    expect(t()).toContain("Recuperando 19% das pendentes o mês sai do prejuízo.");
    // Scenario table: 50% → +R$ 331,70 of cash, profit R$ 211,70.
    const linha50 = within(card).getByText("50%", { selector: "td" }).closest("tr")!;
    expect(linha50.textContent!.replace(/\s/g, " ")).toContain("+R$ 331,70");
    expect(linha50.textContent!.replace(/\s/g, " ")).toContain("R$ 211,70");
    fireEvent.click(linha50);
    expect((screen.getByLabelText("Porcentagem de recuperação") as HTMLInputElement).value).toBe("50");
    // Slider and shortcut buttons.
    fireEvent.change(screen.getByLabelText("Ajustar porcentagem de recuperação"), { target: { value: "30" } });
    expect((screen.getByLabelText("Porcentagem de recuperação") as HTMLInputElement).value).toBe("30");
    expect(t()).toContain("+R$ 199,02");
    fireEvent.click(within(card).getByRole("button", { name: "15%" }));
    expect(t()).toContain("+R$ 99,51");
    expect(localStorage.getItem("painel-mkt-recuperacao-v1")).toBe("15");
  });
});
