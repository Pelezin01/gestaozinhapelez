/** Payment methods (formas de pagamento) available when launching a transaction. */
export const FORMAS_KEY = "painel-formas-v1";

export const FORMAS_PADRAO = ["Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Parcelado", "Boleto", "Transferência", "Outro"];

/** Read the saved list; anything unusable (missing, corrupt, empty) falls back to the defaults. */
export function carregarFormas(raw: string | null | undefined): string[] {
  if (!raw) return [...FORMAS_PADRAO];
  try {
    const d: unknown = JSON.parse(raw);
    if (Array.isArray(d)) {
      const limpas = d.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
      if (limpas.length) return limpas;
    }
  } catch {
    // storage corrompido: volta ao padrão
  }
  return [...FORMAS_PADRAO];
}

/**
 * Methods already used by existing entries must stay selectable even after being removed
 * from the managed list, so old transactions can still be edited without losing their value.
 */
export function comFormasUsadas(formas: string[], usadas: (string | undefined)[]): string[] {
  const out = [...formas];
  for (const u of usadas) {
    const v = (u ?? "").trim();
    if (v && !out.some((f) => f.toLowerCase() === v.toLowerCase())) out.push(v);
  }
  return out;
}
