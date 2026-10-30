import { describe, expect, it } from "vitest";
import { intervaloPeriodo, dentroPeriodo, type Periodo } from "@/lib/date-period";

const hoje = new Date(2026, 9, 30, 18, 52);
const custom = { inicio: "2026-02-05", fim: "2026-03-12" };
describe("Filtro de datas", () => {
  it.each<[Periodo, string, string]>([
    ["hoje", "2026-10-30", "2026-10-30"],
    ["7dias", "2026-10-24", "2026-10-30"],
    ["30dias", "2026-10-01", "2026-10-30"],
    ["mes", "2026-10-01", "2026-10-30"],
    ["mes-passado", "2026-09-01", "2026-09-30"],
    ["ano", "2026-01-01", "2026-10-30"],
    ["personalizado", "2026-02-05", "2026-03-12"],
  ])("calcula %s", (periodo, inicio, fim) => {
    expect(intervaloPeriodo(periodo, hoje, custom)).toEqual({ inicio, fim });
  });
  it("inclui ambas as datas limite e exclui datas externas", () => {
    expect(dentroPeriodo("2026-02-05", custom)).toBe(true);
    expect(dentroPeriodo("2026-03-12", custom)).toBe(true);
    expect(dentroPeriodo("2026-02-04", custom)).toBe(false);
    expect(dentroPeriodo("2026-03-13", custom)).toBe(false);
  });
  it("calcula o mês passado na virada do ano", () => {
    expect(intervaloPeriodo("mes-passado", new Date(2026, 0, 1), custom)).toEqual({ inicio: "2025-12-01", fim: "2025-12-31" });
  });
});