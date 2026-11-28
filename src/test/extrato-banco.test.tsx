import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { analisarExtrato, chaveDescricao, juntarExtrato, linhasDoArquivo, totaisExtrato } from "@/lib/extrato";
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

describe("extrato do banco (tela)", () => {
  it("renomeia (vale para as iguais), categoriza, lança e ignora", async () => {
    const linhas = linhasDoArquivo(null, lerCSV(CSV));
    localStorage.setItem("painel-extratos-v1", JSON.stringify({ nu: linhas }));
    localStorage.removeItem("painel-extrato-regras-v1");
    const lancados: LinhaExtrato[] = [];
    function Tela() {
      const [movs, setMovs] = useState<ResumoConta["movimentos"]>([]);
      const resumo = [{ conta: { id: "nu", nome: "Nubank", tipo: "Banco", inicial: 0 }, movimentos: movs, entrou: 0, saiu: 0, saldo: 0, saldoBRL: 0, pendente: 0, nPendentes: 0 }] as unknown as ResumoConta[];
      const onLancar = vi.fn((l: LinhaExtrato, conta: string) => { lancados.push(l); setMovs((m) => [...m, { id: "m" + l.id, conta, data: l.data, nome: l.descricao, valor: l.valor }]); });
      return <CatsCtx.Provider value={{ receitas: ["Serviço"], despesas: ["Aluguel", "Alimentação"] }}><ExtratoBanco resumo={resumo} onLancar={onLancar} /></CatsCtx.Provider>;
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

    // The Pix received is ignored; the counters follow.
    fireEvent.click(within(screen.getByDisplayValue("PIX RECEBIDO MARIA 123.456.789-00").closest("tr")!).getByRole("button", { name: "Ignorar" }));
    await waitFor(() => expect(screen.getByRole("tab", { name: /Ignoradas \(1\)/ })).toBeTruthy());
    expect(screen.getByRole("tab", { name: "Faltam no painel (1)" })).toBeTruthy();
  });
});
