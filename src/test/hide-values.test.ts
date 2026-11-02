import { describe, expect, it } from "vitest";
import { alternarOculto } from "@/lib/hide-values";

describe("ocultar valores por cartão", () => {
  it("ocultar um cartão não oculta os outros", () => {
    expect(alternarOculto(["painel:Receita"], "painel:Saldo total")).toEqual(["painel:Receita", "painel:Saldo total"]);
  });
  it("clicar de novo mostra só aquele cartão", () => {
    expect(alternarOculto(["painel:Receita", "painel:Saldo total"], "painel:Receita")).toEqual(["painel:Saldo total"]);
  });
});
