import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { analisarExtrato, CAPITAL, chaveDescricao, conferirAnuncios, ehCobrancaDeAnuncio, ehDeMeusNomes, separarNomes, sugerirTransferencias, valoresDoExtrato, juntarExtrato, linhasDoArquivo, totaisExtrato } from "@/lib/extrato";
import { lerCSV, type LinhaExtrato } from "@/lib/conciliacao";
import { ExtratoBanco } from "@/components/painel/extrato";
import { CatsCtx } from "@/components/painel/contextos";
import type { ResumoConta } from "@/lib/account-balances";

const CSV = `Extrato conta corrente
Agência 0001 Conta 1234-5
Data;Descrição;Valor
01/11/2026;Saldo anterior;1.000,00
03/11/2026;PIX RECEBIDO MARIA 123.456.789-00;250,00
05/11/2026;PIX ENVIADO IMOBILIARIA SOL 12/11;-1.200,00
06/11/2026;PIX ENVIADO JOAO PADARIA;-35,50
07/11/2026;PIX ENVIADO JOAO PADARIA;-42,00
`;

describe("extrato do banco (regras)", () => {
  it("lê o CSV pulando título e linhas de saldo, junta sem repetir e totaliza", () => {
    const ls = linhasDoArquivo(null, lerCSV(CSV));
    expect(ls.map((l) => l.valor)).toEqual([250, -1200, -35.5, -42]);
    const a = juntarExtrato([], ls);
    expect(a.novas).toBe(4);
    const b = juntarExtrato(a.linhas.map((l) => ({ ...l, nome: "x" })), ls);
    expect(b.novas).toBe(0);
    expect(b.linhas.every((l) => l.nome === "x")).toBe(true);
    const t = totaisExtrato(analisarExtrato(a.linhas, [], {}));
    expect(t).toMatchObject({ entradas: 250, saidas: 1277.5, resultado: -1027.5, pendentes: 4 });
  });

  it("nome lembrado vale para a mesma descrição e o que já está no painel é reconhecido", () => {
    expect(chaveDescricao("PIX ENVIADO 12/11 JOÃO 123.456")).toBe("pix enviado joao");
    const ls = linhasDoArquivo(null, lerCSV(CSV));
    const regras = { [chaveDescricao("PIX ENVIADO JOAO PADARIA")]: { nome: "Padaria", categoria: "Alimentação" } };
    const movs = [{ id: "d1", conta: "nu", data: "2026-11-05", nome: "Aluguel", valor: -1200 }];
    const v = analisarExtrato(ls, movs, regras);
    expect(v.filter((l) => l.nomeFinal === "Padaria")).toHaveLength(2);
    expect(v.find((l) => l.valor === -1200)).toMatchObject({ situacao: "no-painel", movimento: "Aluguel" });
    expect(totaisExtrato(v).grupos.find((g) => g.nome === "Alimentação")).toMatchObject({ saidas: 77.5, n: 2 });
  });
});

describe("extrato do banco (correções)", () => {
  const ls = linhasDoArquivo(null, lerCSV(CSV));
  it("conta em dólar: o valor do extrato vira reais pela cotação e guarda o valor em dólar", () => {
    expect(valoresDoExtrato(-100, { moeda: "USD", cotacao: 5.9 })).toEqual({ reais: 590, moeda: 100 });
    expect(valoresDoExtrato(-35.5, { moeda: "BRL" })).toEqual({ reais: 35.5 });
    expect(valoresDoExtrato(20, undefined)).toEqual({ reais: 20 });
  });
  it("linha lançada fica presa ao lançamento mesmo se o valor dele mudar; sem ele volta a faltar", () => {
    const linha = { ...ls.find((l) => l.valor === -42)!, lancado: "dX" };
    const editado = [{ id: "dX", conta: "nu", data: "2026-11-07", nome: "Padaria", valor: -40 }];
    expect(analisarExtrato([linha], editado, {})[0]).toMatchObject({ situacao: "no-painel", movimento: "Padaria" });
    expect(analisarExtrato([linha], [], {})[0]!.situacao).toBe("pendente");
    // Another movement of the same amount does not take the place of the tied one.
    const outra = ls.find((l) => l.valor === -35.5)!;
    const v = analisarExtrato([{ ...outra, lancado: "d1" }, { ...outra, id: "z" }], [{ id: "d1", conta: "nu", data: outra.data, nome: "A", valor: -35.5 }], {});
    expect(v.map((x) => x.situacao)).toEqual(["no-painel", "pendente"]);
  });
  it("linhas antes da data do saldo inicial não são lançadas", () => {
    const v = analisarExtrato(ls, [], {}, "2026-11-06");
    expect(v.filter((l) => l.situacao === "antes").map((l) => l.valor)).toEqual([250, -1200]);
    expect(totaisExtrato(v).pendentes).toBe(2);
  });
  it("entrada de capital é uma opção só para entradas", () => { expect(CAPITAL).toContain("não é receita"); });
});

describe("extrato do banco (tela)", () => {
  it("renomeia (vale para as iguais), categoriza, lança e ignora", async () => {
    const linhas = linhasDoArquivo(null, lerCSV(CSV));
    localStorage.setItem("painel-extratos-v1", JSON.stringify({ nu: linhas }));
    localStorage.removeItem("painel-extrato-regras-v1");
    const lancados: LinhaExtrato[] = [];
    function Tela() {
      const [movs, setMovs] = useState<ResumoConta["movimentos"]>([]);
      const [inicioEm, setInicioEm] = useState<string | undefined>();
      const resumo = [{ conta: { id: "nu", nome: "Nubank", tipo: "Banco", inicial: 0, inicioEm }, movimentos: movs, entrou: 0, saiu: 0, saldo: 0, saldoBRL: 0, pendente: 0, nPendentes: 0 }] as unknown as ResumoConta[];
      const onLancar = vi.fn((l: LinhaExtrato, conta: string) => { lancados.push(l); setMovs((m) => [...m, { id: "m" + l.id, conta, data: l.data, nome: l.descricao, valor: l.valor }]); return "m" + l.id; });
      return <CatsCtx.Provider value={{ receitas: ["Serviço"], despesas: ["Aluguel", "Alimentação"] }}><ExtratoBanco resumo={resumo} onLancar={onLancar} onInicioEm={(_, d) => setInicioEm(d)} onTransferir={() => "t"} /></CatsCtx.Provider>;
    }
    render(<Tela />);
    await screen.findByText("Para onde foi o dinheiro");
    const nomes = screen.getAllByLabelText("Nome de PIX ENVIADO JOAO PADARIA");
    fireEvent.change(nomes[0]!, { target: { value: "Padaria" } });
    fireEvent.blur(nomes[0]!);
    await waitFor(() => expect(screen.getAllByDisplayValue("Padaria")).toHaveLength(2));
    expect(JSON.parse(localStorage.getItem("painel-extrato-regras-v1")!)).toEqual({ "pix enviado joao padaria": { nome: "Padaria" } });

    // Launching without a category is refused.
    fireEvent.click(within(screen.getAllByDisplayValue("Padaria")[0]!.closest("tr")!).getByRole("button", { name: "Lançar" }));
    expect(screen.getByRole("alert").textContent).toContain("Escolha a categoria");
    fireEvent.change(screen.getAllByLabelText("Categoria de Padaria")[0]!, { target: { value: "Alimentação" } });
    await waitFor(() => expect((screen.getAllByLabelText("Categoria de Padaria")[1] as HTMLSelectElement).value).toBe("Alimentação"));

    for (const c of screen.getAllByLabelText("Selecionar Padaria")) fireEvent.click(c);
    fireEvent.click(screen.getByRole("button", { name: "Lançar selecionados (2)" }));
    expect(lancados.map((l) => [l.descricao, l.valor])).toEqual([["Padaria", -35.5], ["Padaria", -42]]);
    await waitFor(() => expect(screen.getByRole("tab", { name: "Já no painel (2)" })).toBeTruthy());

    // An incoming line can be a capital entry (not revenue); outgoing lines cannot.
    const recebido = screen.getByDisplayValue("PIX RECEBIDO MARIA 123.456.789-00").closest("tr")!;
    expect(within(recebido).getByRole("option", { name: CAPITAL })).toBeTruthy();
    expect(screen.queryAllByRole("option", { name: CAPITAL })).toHaveLength(1);
    // The Pix received is ignored; the counters follow.
    fireEvent.click(within(screen.getByDisplayValue("PIX RECEBIDO MARIA 123.456.789-00").closest("tr")!).getByRole("button", { name: "Ignorar" }));
    await waitFor(() => expect(screen.getByRole("tab", { name: /Ignoradas \(1\)/ })).toBeTruthy());
    expect(screen.getByRole("tab", { name: "Faltam no painel (1)" })).toBeTruthy();
    // With the opening balance dated 06/11, the rent of 05/11 is already inside it.
    fireEvent.change(screen.getByLabelText("Data do saldo inicial"), { target: { value: "2026-11-06" } });
    await waitFor(() => expect(screen.getByRole("tab", { name: "Antes do saldo inicial (1)" })).toBeTruthy());
    expect(screen.getByRole("tab", { name: "Faltam no painel (0)" })).toBeTruthy();
  });
});

describe("sugestões automáticas", () => {
  it("reconhece nomes seus (palavras em qualquer ordem, sem acento) e CPF/CNPJ", () => {
    const nomes = separarNomes("Maria Souza; Minha Empresa Ltda, 12.345.678/0001-90");
    expect(nomes).toEqual(["Maria Souza", "Minha Empresa Ltda", "12.345.678/0001-90"]);
    expect(ehDeMeusNomes("PIX RECEBIDO - SOUZA MARIA 123.456.789-00", nomes)).toBe(true);
    expect(ehDeMeusNomes("TED 12345678000190 MINHA EMP", nomes)).toBe(true);
    expect(ehDeMeusNomes("PIX RECEBIDO MARIA OLIVEIRA", nomes)).toBe(false);
    const ls = [{ id: "a", data: "2026-11-03", descricao: "PIX RECEBIDO MARIA SOUZA", valor: 500 }, { id: "b", data: "2026-11-03", descricao: "PIX ENVIADO MARIA SOUZA", valor: -50 }, { id: "c", data: "2026-11-03", descricao: "PIX RECEBIDO MARIA SOUZA", valor: 80, categoria: "Serviço" }];
    const v = analisarExtrato(ls, [], {}, undefined, nomes);
    expect(v.map((l) => l.categoriaFinal)).toEqual([CAPITAL, undefined, "Serviço"]);
    expect(v[0]!.sugeridoCapital).toBe(true);
  });

  it("acha a transferência entre duas contas suas (valor oposto, até 1 dia)", () => {
    const ex = {
      nu: [{ id: "n1", data: "2026-11-10", descricao: "PIX ENVIADO", valor: -300 }, { id: "n2", data: "2026-11-10", descricao: "PIX ENVIADO", valor: -300 }, { id: "n3", data: "2026-11-15", descricao: "x", valor: -99 }],
      it: [{ id: "i1", data: "2026-11-11", descricao: "PIX RECEBIDO", valor: 300 }, { id: "i2", data: "2026-11-20", descricao: "y", valor: 99 }],
    };
    expect([...sugerirTransferencias("nu", ex)]).toEqual([["n1", { conta: "it", linha: "i1" }]]);
    expect([...sugerirTransferencias("it", ex)]).toEqual([["i1", { conta: "nu", linha: "n1" }]]);
    expect(sugerirTransferencias("nu", { ...ex, it: [{ ...ex.it[0]!, lancado: "v1" }] }).size).toBe(0);
  });

  it("na tela: registra a transferência e liga as linhas das duas contas; nome seu vira entrada de capital", async () => {
    localStorage.setItem("painel-extratos-v1", JSON.stringify({
      nu: [{ id: "n1", data: "2026-11-10", descricao: "PIX ENVIADO ITAU", valor: -300 }],
      it: [{ id: "i1", data: "2026-11-10", descricao: "PIX RECEBIDO NUBANK", valor: 300 }, { id: "i2", data: "2026-11-12", descricao: "PIX RECEBIDO MARIA SOUZA", valor: 1000 }],
    }));
    localStorage.setItem("painel-extrato-meus-nomes-v1", JSON.stringify(["Maria Souza"]));
    localStorage.removeItem("painel-extrato-regras-v1");
    const onTransferir = vi.fn(() => "T1");
    const onLancar = vi.fn(() => "apt1");
    const resumo = ["nu", "it"].map((id) => ({ conta: { id, nome: id === "nu" ? "Nubank" : "Itaú", tipo: "Banco", inicial: 0 }, movimentos: [], entrou: 0, saiu: 0, saldo: 0, saldoBRL: 0, pendente: 0, nPendentes: 0 })) as unknown as ResumoConta[];
    render(<CatsCtx.Provider value={{ receitas: ["Serviço"], despesas: ["Aluguel"] }}><ExtratoBanco resumo={resumo} onLancar={onLancar} onInicioEm={() => {}} onTransferir={onTransferir} /></CatsCtx.Provider>);
    fireEvent.click(await screen.findByRole("button", { name: "Transferência para Itaú" }));
    expect(onTransferir).toHaveBeenCalledWith({ data: "2026-11-10", de: "nu", para: "it", valor: 300 });
    await waitFor(() => {
      const salvo = JSON.parse(localStorage.getItem("painel-extratos-v1")!);
      expect(salvo.nu[0].lancado).toBe("T1s");
      expect(salvo.it.find((l: { id: string }) => l.id === "i1").lancado).toBe("T1e");
    });
    fireEvent.change(screen.getByLabelText("Conta"), { target: { value: "it" } });
    expect(screen.queryByRole("button", { name: /Transferência de/ })).toBeNull();
    const linha = (await screen.findByDisplayValue("PIX RECEBIDO MARIA SOUZA")).closest("tr")!;
    expect((within(linha).getByRole("combobox") as HTMLSelectElement).value).toBe(CAPITAL);
    expect(linha.textContent).toContain("veio de um nome seu");
    fireEvent.click(within(linha).getByRole("button", { name: "Lançar" }));
    expect(onLancar).toHaveBeenCalledWith({ id: "i2", data: "2026-11-12", descricao: "PIX RECEBIDO MARIA SOUZA", valor: 1000 }, "it", CAPITAL);
  });
});

describe("extratos em inglês (carteiras digitais)", () => {
  it("lê data com mês escrito e colunas Money In / Money Out, sem confundir com o saldo", () => {
    const csv = "\uFEFFDate,Description,Money In (USDc),Money Out (USDc),Balance (USDc)\n05 Nov 2026,Received,67.95,,67.95\n05 Nov 2026,Card Fee,,,67.95\n16 Nov 2026,FACEBK *ABC123,,108.32,2.99\n";
    expect(linhasDoArquivo(null, lerCSV(csv)).map((l) => [l.data, l.descricao, l.valor])).toEqual([["2026-11-05", "Received", 67.95], ["2026-11-16", "FACEBK *ABC123", -108.32]]);
  });
  it("outros jeitos de escrever o mês", async () => {
    const { dataBR } = await import("@/lib/conciliacao");
    expect(dataBR("5 de fev. de 2026")).toBe("2026-02-05");
    expect(dataBR("12/out/26")).toBe("2026-10-12");
    expect(dataBR("Dec 03, 2026")).toBe("2026-12-03");
    expect(dataBR("Received")).toBe("");
  });
});

describe("cobranças de anúncios", () => {
  const csv = "Date,Description,Money In (USDc),Money Out (USDc),Balance (USDc)\n05 Nov 2026,Received,500,,500\n16 Nov 2026,FACEBK *AB12,,108.32,391.68\n19 Nov 2026,FACEBK* CD34,,37.10,354.58\n21 Nov 2026,OPENCODE,,10.00,344.58\n";
  const ls = linhasDoArquivo(null, lerCSV(csv));
  const ads = [
    { id: "dm1a", conta: "kast", data: "2026-11-15", nome: "Anúncios · ZapLens", valor: -100 },
    { id: "dm2a", conta: "kast", data: "2026-11-18", nome: "Anúncios · ZapLens", valor: -45.42 },
  ];
  it("reconhece as plataformas", () => {
    for (const d of ["FACEBK *BZAPBG2PT4", "FACEBOOK ADS", "Google Ads", "GOOGLE *ADS123", "TIKTOK ADS SG"]) expect(ehCobrancaDeAnuncio(d)).toBe(true);
    for (const d of ["OPENCODE", "Received", "PIX ENVIADO JOAO"]) expect(ehCobrancaDeAnuncio(d)).toBe(false);
  });
  it("com anúncios do Marketing na conta: não são lançadas e o total é conferido no período", () => {
    const v = analisarExtrato(ls, ads, {});
    expect(v.map((l) => l.situacao)).toEqual(["pendente", "anuncio", "anuncio", "pendente"]);
    expect(conferirAnuncios(v, ads)).toMatchObject({ n: 2, cobrado: 145.42, marketing: 145.42 });
    expect(conferirAnuncios(v, ads)!.diferenca).toBeCloseTo(0, 6);
    expect(totaisExtrato(v)).toMatchObject({ pendentes: 2, saidas: 155.42 });
  });
  it("sem anúncios do Marketing na conta, continuam para lançar", () => {
    const v = analisarExtrato(ls, [], {});
    expect(v.filter((l) => l.situacao === "anuncio")).toHaveLength(0);
    expect(conferirAnuncios(v, [])).toBeNull();
  });
  it("na tela: mostra a conferência em dólar e a aba de anúncios", async () => {
    localStorage.setItem("painel-extratos-v1", JSON.stringify({ kast: ls }));
    localStorage.removeItem("painel-extrato-meus-nomes-v1");
    const resumo = [{ conta: { id: "kast", nome: "Kast", tipo: "Carteira Digital", inicial: 0, moeda: "USD", cotacao: 5.9 }, movimentos: ads, entrou: 0, saiu: 0, saldo: 0, saldoBRL: 0, pendente: 0, nPendentes: 0 }] as unknown as ResumoConta[];
    render(<CatsCtx.Provider value={{ receitas: ["Serviço"], despesas: ["Ferramentas"] }}><ExtratoBanco resumo={resumo} onLancar={() => "x"} onInicioEm={() => {}} onTransferir={() => "t"} /></CatsCtx.Provider>);
    const box = (await screen.findByText(/Cobranças de anúncios × Marketing digital/)).parentElement!;
    const t = box.textContent!.replace(/\s/g, " ");
    expect(t).toContain("Cobrado no extrato: US$ 145,42 (2)");
    expect(t).toContain("Anúncios no Marketing por esta conta: US$ 145,42");
    expect(screen.getByRole("tab", { name: "Anúncios (já no Marketing) (2)" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Faltam no painel (2)" })).toBeTruthy();
  });
});
