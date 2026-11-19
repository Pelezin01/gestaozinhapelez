/** Shared number/date formatting and id helpers used across the dashboard. */
export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Money in any currency code: "R$ 1.000,00", "US$ 166,94", "€ 10,00". */
export const dinheiro = (n: number, moeda = "BRL") => n.toLocaleString("pt-BR", { style: "currency", currency: moeda });
/** Exchange rate with up to 4 decimals: 5,99 · 6,0241 */
export const cotacaoFmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
export const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
/** Today as YYYY-MM-DD in the user's local time zone. */
export const hojeLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const uid = () => Math.random().toString(36).slice(2, 10);
/** YYYY-MM-DD → DD/MM/YYYY */
export const dataBR = (d: string) => d.split("-").reverse().join("/");
export const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** YYYY-MM → "nov/26" */
export const mesCurto = (ym: string) => `${MESES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;
/** YYYY-MM → "novembro de 2026" */
export const mesLongo = (ym: string) => `${MESES_LONGOS[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
/** Adds n months to a YYYY-MM key. */
export function somarMeses(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const t = (y ?? 0) * 12 + ((m ?? 1) - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
/** Adds n days to a YYYY-MM-DD date (calendar math in UTC, so no DST surprises). */
export function somarDias(d: string, n: number) {
  const [y, m, dia] = d.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (dia ?? 1) + n)).toISOString().slice(0, 10);
}
/** Whole days from a to b (YYYY-MM-DD). */
export function diasEntreDatas(a: string, b: string) {
  const t = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((t(b) - t(a)) / 86400000);
}
/** Last day of a YYYY-MM month. */
export const ultimoDiaDoMes = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).getUTCDate();
};
/** Rounds to cents. */
export const r2 = (n: number) => Math.round(n * 100) / 100;
