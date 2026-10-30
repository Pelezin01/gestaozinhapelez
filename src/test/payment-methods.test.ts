import { describe, expect, it } from "vitest";
import { carregarFormas, comFormasUsadas, FORMAS_PADRAO } from "@/lib/payment-methods";

describe("formas de pagamento", () => {
  it("traz as formas pedidas na lista padrão", () => {
    expect(carregarFormas(null)).toEqual(FORMAS_PADRAO);
    expect(FORMAS_PADRAO).toContain("Dinheiro");
    expect(FORMAS_PADRAO).toContain("Pix");
    expect(FORMAS_PADRAO).toContain("Parcelado");
    expect(FORMAS_PADRAO).toContain("Cartão de crédito");
  });

  it("volta ao padrão quando o armazenamento está vazio ou corrompido", () => {
    expect(carregarFormas("")).toEqual(FORMAS_PADRAO);
    expect(carregarFormas("[][]")).toEqual(FORMAS_PADRAO);
    expect(carregarFormas("nonsense")).toEqual(FORMAS_PADRAO);
    expect(carregarFormas('["  ", 3]')).toEqual(FORMAS_PADRAO);
  });

  it("mantém a lista salva pelo usuário", () => {
    expect(carregarFormas('["Pix","Boleto"]')).toEqual(["Pix", "Boleto"]);
    expect(carregarFormas('[" Pix "]')).toEqual(["Pix"]);
  });

  it("mantém selecionável a forma já usada por um lançamento removido da lista", () => {
    expect(comFormasUsadas(["Pix"], ["Pix", "Boleto", undefined, ""])).toEqual(["Pix", "Boleto"]);
    expect(comFormasUsadas(["pix"], ["Pix"])).toEqual(["pix"]);
    expect(comFormasUsadas(["Pix"], [])).toEqual(["Pix"]);
  });
});
