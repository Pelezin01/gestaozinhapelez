import { describe, expect, it } from "vitest";
import { lerTemaSalvo, TEMA_KEY } from "@/lib/theme";

describe("tema claro/escuro", () => {
  it("só entra no escuro quando o valor salvo é exatamente escuro", () => {
    expect(lerTemaSalvo("escuro")).toBe("escuro");
    expect(lerTemaSalvo("claro")).toBe("claro");
  });

  it("volta ao claro quando nada foi salvo ou o valor é inválido", () => {
    expect(lerTemaSalvo(null)).toBe("claro");
    expect(lerTemaSalvo("")).toBe("claro");
    expect(lerTemaSalvo("escuro ")).toBe("claro");
    expect(lerTemaSalvo("nonsense")).toBe("claro");
  });

  it("usa a mesma chave lida pelo script que evita o flash na abertura", () => {
    expect(TEMA_KEY).toBe("painel-tema-v1");
  });
});
