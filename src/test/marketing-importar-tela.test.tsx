import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ContasCtx, MercadoCtx } from "@/components/painel/contextos";
import { ImportarMetricas } from "@/components/painel/marketing-importar";
import { anunciosEmReais } from "@/lib/marketing-importar";
import { lerExtra } from "@/lib/marketing-metricas";
import { lerCSV } from "@/lib/conciliacao";

const contas = [
  { id: "nu", nome: "Nubank", tipo: "Banco", inicial: 0 },
  { id: "kast", nome: "Kast", tipo: "Carteira Digital", inicial: 0, moeda: "USD" as const, cotacao: 5 },
];

function arquivo(txt: string, nome = "utmify.csv") {
  const f = new File([txt], nome, { type: "text/csv" });
  // jsdom may lack Blob.arrayBuffer
  if (!("arrayBuffer" in f) || typeof f.arrayBuffer !== "function") Object.defineProperty(f, "arrayBuffer", { value: async () => new TextEncoder().encode(txt).buffer });
  return f;
}

async function importar(txt: string, nome?: string) {
  const addVarios = vi.fn(async () => true);
  render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
    <ImportarMetricas itens={[]} prods={["Curso X"]} addVarios={addVarios} addProd={vi.fn(async () => {})} />
  </ContasCtx.Provider></MercadoCtx.Provider>);
  fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo(txt, nome)] } });
  await screen.findByRole("button", { name: /Importar 1 dia/ });
  return addVarios;
}

describe("anúncios pagos em dólar com planilha em reais", () => {
  it("detecta a moeda da coluna de gastos", () => {
    expect(anunciosEmReais(lerCSV("Data;Gastos\n01/11/2026;R$ 10,00"), 0, 1)).toBe(true);
    expect(anunciosEmReais(lerCSV("Day;Amount spent (USD)\n2026-11-01;10.00"), 0, 1)).toBe(false);
    expect(anunciosEmReais(lerCSV("Data;Gastos\n01/11/2026;10,00"), 0, 1)).toBe(true);
  });

  it("planilha em R$: o resultado usa o valor em reais e da Kast saem os dólares equivalentes", async () => {
    const addVarios = await importar("Data;Gastos;Faturamento;Vendas\n21/11/2026;R$ 1.000,00;R$ 1.500,00;10");
    expect((screen.getByLabelText("Valores de anúncios no arquivo estão em") as HTMLSelectElement).value).toBe("BRL");
    fireEvent.click(screen.getByRole("button", { name: /Importar 1 dia/ }));
    await waitFor(() => expect(addVarios).toHaveBeenCalled());
    const [linha] = (addVarios.mock.calls[0] as unknown as [{ anuncios: number; faturamento: number; obs: string; conta: string }[]])[0];
    expect(linha!.anuncios).toBe(1000);
    expect(linha!.faturamento).toBe(1500);
    expect(lerExtra(linha!.obs).extra).toMatchObject({ contaAds: "kast", ads: 200, cot: 5, vendas: 10 });
  });

  it("planilha em dólar: converte pela cotação, como antes", async () => {
    const addVarios = await importar("Day;Amount spent (USD);Purchases conversion value\n2026-11-21;200.00;1500.00", "meta.csv");
    expect((screen.getByLabelText("Valores de anúncios no arquivo estão em") as HTMLSelectElement).value).toBe("conta");
    fireEvent.click(screen.getByRole("button", { name: /Importar 1 dia/ }));
    await waitFor(() => expect(addVarios).toHaveBeenCalled());
    const [linha] = (addVarios.mock.calls[0] as unknown as [{ anuncios: number; obs: string }[]])[0];
    expect(linha!.anuncios).toBe(1000);
    expect(lerExtra(linha!.obs).extra).toMatchObject({ ads: 200, cot: 5 });
  });
});

describe("colunas trocadas por engano", () => {
  it("avisa coluna repetida, explica o status que descarta tudo e volta à detecção automática", async () => {
    await importar("Data;Gastos;Faturamento;Vendas;Conversão\n21/11/2026;R$ 100,00;R$ 300,00;3;2%");
    fireEvent.change(screen.getByLabelText("Coluna de Gasto de operação"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Coluna de Status da venda (só aprovadas contam)"), { target: { value: "4" } });
    expect(screen.getByText(/A mesma coluna está em mais de um campo/)).toBeTruthy();
    expect(screen.getByText(/Todas as linhas foram descartadas pelo campo "Status da venda"/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Detectar colunas de novo" }));
    expect(screen.queryByText(/A mesma coluna está em mais de um campo/)).toBeNull();
    expect(screen.getByRole("button", { name: /Importar 1 dia/ })).toBeTruthy();
  });
});

describe("arquivo sem coluna de produto", () => {
  it("sem produtos cadastrados pede o produto e libera a importação ao digitar", async () => {
    render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
      <ImportarMetricas itens={[]} prods={[]} addVarios={vi.fn(async () => true)} addProd={vi.fn(async () => {})} />
    </ContasCtx.Provider></MercadoCtx.Provider>);
    fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo("Data;Gastos;Faturamento\n21/11/2026;R$ 100,00;R$ 300,00")] } });
    expect(await screen.findByText(/Digite o produto em "Produto de todas as linhas"/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Produto de todas as linhas"), { target: { value: "ZapLens" } });
    expect(screen.getByRole("button", { name: /Importar 1 dia/ })).toBeTruthy();
  });
});

describe("dois arquivos na tela", () => {
  const vendasCSV = "Codigo;DataAprovacao;Status;Produto;ValorVenda;ValorComissao\nA1;19/11/2026;Aprovado;Curso X;R$ 100,00;R$ 90,00";
  const utmCSV = "Data;Vendas;Gastos;Despesas;Faturamento\n19/11/2026;1;R$ 40,00;R$ 0,00;R$ 90,00\n20/11/2026;3;R$ 80,00;R$ 0,00;R$ 270,00";

  it("junta vendas e gastos, deixa desmarcado o dia sem relatório de vendas e aceita um segundo relatório de vendas", async () => {
    const addVarios = vi.fn(async () => true);
    render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
      <ImportarMetricas itens={[]} prods={[]} addVarios={addVarios} addProd={vi.fn(async () => {})} />
    </ContasCtx.Provider></MercadoCtx.Provider>);
    fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo(vendasCSV, "vendas.csv")] } });
    await screen.findByText(/Confira de qual coluna/);
    fireEvent.change(screen.getByLabelText("Segundo arquivo"), { target: { files: [arquivo(utmCSV, "utmify.csv")] } });
    expect(await screen.findByText(/O relatório de vendas não tem 20\/11\/2026/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Importar 1 dia(s)" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Segundo arquivo"), { target: { files: [arquivo(vendasCSV.split("\n")[0] + "\nA2;20/11/2026;Aprovado;Curso X;R$ 300,00;R$ 270,00\nA1;19/11/2026;Aprovado;Curso X;R$ 100,00;R$ 90,00", "vendas2.csv")] } });
    await screen.findByRole("button", { name: "Importar 2 dia(s)" });
    expect(screen.queryByText(/O relatório de vendas não tem/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Importar 2 dia(s)" }));
    await waitFor(() => expect(addVarios).toHaveBeenCalled());
    const linhas = (addVarios.mock.calls[0] as unknown as [{ data: string; faturamento: number; anuncios: number; operacao: number }[]])[0];
    expect(linhas.map((l) => [l.data, l.faturamento, l.anuncios, l.operacao])).toEqual([["2026-11-19", 100, 40, 10], ["2026-11-20", 300, 80, 30]]);
  });
});

describe("vários relatórios de vendas (contas e plataformas diferentes)", () => {
  it("cada relatório usa as próprias colunas, soma as vendas e recusa o mesmo arquivo duas vezes", async () => {
    const pp = "CodigoTransacao;DataAprovacao;Status;Produto;ValorVenda;ValorComissao\nA1;19/11/2026;Aprovado;Curso X;R$ 100,00;R$ 90,00";
    const kiwi = "ID da venda;Status;Produto;Data de Pagamento;Preço base do produto;Valor líquido\nK1;paid;Curso X;19/11/2026;R$ 50,00;R$ 45,00\nK2;refunded;Curso X;19/11/2026;R$ 50,00;R$ 45,00\nK3;paid;Ebook Y;19/11/2026;R$ 20,00;R$ 18,00";
    const addVarios = vi.fn(async () => true);
    render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
      <ImportarMetricas itens={[]} prods={[]} addVarios={addVarios} addProd={vi.fn(async () => {})} />
    </ContasCtx.Provider></MercadoCtx.Provider>);
    fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo(pp, "perfect-conta1.csv")] } });
    await screen.findByText(/Confira de qual coluna/);
    fireEvent.change(screen.getByLabelText("Segundo arquivo"), { target: { files: [arquivo(kiwi, "kiwify.csv")] } });
    await screen.findByText(/Outro relatório de vendas:/);
    fireEvent.change(screen.getByLabelText("Segundo arquivo"), { target: { files: [arquivo(pp, "perfect-conta1-de-novo.csv")] } });
    expect(await screen.findByText("Todas as vendas desse arquivo já foram adicionadas.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Importar 2 dia(s)" }));
    await waitFor(() => expect(addVarios).toHaveBeenCalled());
    const linhas = (addVarios.mock.calls[0] as unknown as [{ produto: string; faturamento: number; operacao: number; obs: string }[]])[0];
    expect(linhas.map((l) => [l.produto, l.faturamento, l.operacao, lerExtra(l.obs).extra.vendas])).toEqual([["Curso X", 150, 15, 2], ["Ebook Y", 20, 2, 1]]);
  });
});

describe("desfazer importação", () => {
  const base = { faturamento: 100, anuncios: 50, operacao: 0, conta: "nu" };
  const itens = [
    { ...base, id: "a1", data: "2026-11-14", produto: "Curso X", obs: "Importado de perfect.xlsx + utmify.xlsx ⟦vendas=1⟧" },
    { ...base, id: "a2", data: "2026-11-15", produto: "Curso X", obs: "Importado de perfect.xlsx + utmify.xlsx" },
    { ...base, id: "b1", data: "2026-11-16", produto: "Curso X", obs: "Importado de outro.csv" },
    { ...base, id: "m1", data: "2026-11-10", produto: "Curso X", obs: "campanha nova" },
  ];
  afterEach(() => { vi.restoreAllMocks(); });
  function montar() {
    const delVarios = vi.fn(async () => true);
    render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
      <ImportarMetricas itens={itens} prods={["Curso X"]} addVarios={vi.fn(async () => true)} addProd={vi.fn(async () => {})} delVarios={delVarios} />
    </ContasCtx.Provider></MercadoCtx.Provider>);
    return delVarios;
  }
  it("lista cada importação e apaga só os lançamentos dela", async () => {
    const delVarios = montar();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    expect(screen.getByText("perfect.xlsx + utmify.xlsx")).toBeTruthy();
    expect(screen.getByText(/2 lançamento\(s\) · 14\/11\/2026 a 15\/11\/2026/)).toBeTruthy();
    expect(screen.getByText("1 lançamento(s) digitado(s) à mão.")).toBeTruthy();
    const item = screen.getByText("perfect.xlsx + utmify.xlsx").closest("li")!;
    fireEvent.click(within(item).getByRole("button", { name: "Desfazer importação" }));
    await waitFor(() => expect(delVarios).toHaveBeenCalledWith(["a1", "a2"]));
  });
  it("excluir tudo pede duas confirmações", async () => {
    const delVarios = montar();
    const conf = vi.spyOn(window, "confirm").mockReturnValueOnce(true).mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Excluir todos os lançamentos de marketing" }));
    expect(conf).toHaveBeenCalledTimes(2);
    expect(delVarios).not.toHaveBeenCalled();
    conf.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Excluir todos os lançamentos de marketing" }));
    await waitFor(() => expect(delVarios).toHaveBeenCalledWith(["a1", "a2", "b1", "m1"]));
  });
});

describe("nomes de produtos diferentes em cada conta", () => {
  it("renomeia para somar e lembra o nome na próxima importação", async () => {
    localStorage.removeItem("painel-mkt-apelidos-v1");
    const c1 = "Codigo;DataAprovacao;Status;Produto;ValorVenda;ValorComissao\nA1;20/11/2026;Aprovado;• TinderSearch - Localizador;R$ 50,00;R$ 45,00";
    const c2 = "Codigo;DataAprovacao;Status;Produto;ValorVenda;ValorComissao\nB1;20/11/2026;Aprovado;Tinder Search | Radar;R$ 30,00;R$ 27,00";
    const addVarios = vi.fn(async () => true);
    const tela = render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
      <ImportarMetricas itens={[]} prods={[]} addVarios={addVarios} addProd={vi.fn(async () => {})} />
    </ContasCtx.Provider></MercadoCtx.Provider>);
    fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo(c1, "conta1.csv")] } });
    await screen.findByText(/Confira de qual coluna/);
    fireEvent.change(screen.getByLabelText("Segundo arquivo"), { target: { files: [arquivo(c2, "conta2.csv")] } });
    await screen.findByText(/Outro relatório de vendas:/);
    expect((screen.getByLabelText("Nome final de • TinderSearch - Localizador") as HTMLInputElement).value).toBe("TinderSearch - Localizador");
    expect(screen.getByRole("button", { name: "Importar 2 dia(s)" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Nome final de • TinderSearch - Localizador"), { target: { value: "Tinder Search" } });
    fireEvent.change(screen.getByLabelText("Nome final de Tinder Search | Radar"), { target: { value: "Tinder Search" } });
    expect(screen.getByText(/2 no arquivo → 1 produto\(s\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Importar 1 dia(s)" }));
    await waitFor(() => expect(addVarios).toHaveBeenCalled());
    const [linha] = (addVarios.mock.calls[0] as unknown as [{ produto: string; faturamento: number }[]])[0];
    expect(linha).toMatchObject({ produto: "Tinder Search", faturamento: 80 });
    await waitFor(() => expect(JSON.parse(localStorage.getItem("painel-mkt-apelidos-v1")!)).toEqual({ "• TinderSearch - Localizador": "Tinder Search", "Tinder Search | Radar": "Tinder Search" }));

    // Next import of the same file: the name is already the one chosen.
    tela.unmount();
    render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
      <ImportarMetricas itens={[]} prods={["Tinder Search"]} addVarios={vi.fn(async () => true)} addProd={vi.fn(async () => {})} />
    </ContasCtx.Provider></MercadoCtx.Provider>);
    fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo(c2, "conta2.csv")] } });
    await screen.findByText(/Confira de qual coluna/);
    expect((screen.getByLabelText("Nome final de Tinder Search | Radar") as HTMLInputElement).value).toBe("Tinder Search");
  });
});

describe("rateio dos anúncios entre produtos", () => {
  it("por padrão divide pelo faturamento e lembra a escolha", async () => {
    localStorage.removeItem("painel-mkt-rateio-v1");
    const vendas = "Codigo;DataAprovacao;Status;Produto;ValorVenda;ValorComissao\nA1;19/11/2026;Aprovado;Curso X;R$ 300,00;R$ 270,00\nA2;19/11/2026;Aprovado;Bump;R$ 100,00;R$ 90,00";
    const utm = "Data;Vendas;Gastos;Despesas;Faturamento\n19/11/2026;2;R$ 200,00;R$ 0,00;R$ 360,00";
    const montarTela = async (addVarios = vi.fn(async () => true)) => {
      const t = render(<MercadoCtx.Provider value={null}><ContasCtx.Provider value={contas}>
        <ImportarMetricas itens={[]} prods={[]} addVarios={addVarios} addProd={vi.fn(async () => {})} />
      </ContasCtx.Provider></MercadoCtx.Provider>);
      fireEvent.change(screen.getByLabelText("Arquivo de métricas"), { target: { files: [arquivo(vendas, "vendas.csv")] } });
      await screen.findByText(/Confira de qual coluna/);
      fireEvent.change(screen.getByLabelText("Segundo arquivo"), { target: { files: [arquivo(utm, "utmify.csv")] } });
      await screen.findByText(/Gastos com anúncios:/);
      return t;
    };
    const addVarios = vi.fn(async () => true);
    const t1 = await montarTela(addVarios);
    expect((screen.getByLabelText("Gasto do dia vai para") as HTMLSelectElement).value).toBe("proporcional");
    fireEvent.click(screen.getByRole("button", { name: "Importar 2 dia(s)" }));
    await waitFor(() => expect(addVarios).toHaveBeenCalled());
    const linhas = (addVarios.mock.calls[0] as unknown as [{ produto: string; anuncios: number }[]])[0];
    expect(Object.fromEntries(linhas.map((l) => [l.produto, l.anuncios]))).toEqual({ "Curso X": 150, Bump: 50 });
    t1.unmount();

    // Choosing "todo no principal" is remembered for the next import.
    const t2 = await montarTela();
    fireEvent.change(screen.getByLabelText("Gasto do dia vai para"), { target: { value: "principal" } });
    t2.unmount();
    await montarTela();
    expect((screen.getByLabelText("Gasto do dia vai para") as HTMLSelectElement).value).toBe("principal");
  });
});
