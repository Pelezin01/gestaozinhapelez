import { format, startOfMonth, endOfMonth, startOfYear, subDays, subMonths } from "date-fns";

export const PERIODOS = [
  { id: "hoje", label: "Hoje" },
  { id: "7dias", label: "Últimos 7 dias" },
  { id: "30dias", label: "Últimos 30 dias" },
  { id: "mes", label: "Este mês" },
  { id: "mes-passado", label: "Mês passado" },
  { id: "ano", label: "Este ano" },
  { id: "personalizado", label: "Personalizado" },
] as const;
export type Periodo = typeof PERIODOS[number]["id"];
export type Intervalo = { inicio: string; fim: string };

export function intervaloPeriodo(periodo: Periodo, hoje: Date, personalizado: Intervalo): Intervalo {
  const data = (d: Date) => format(d, "yyyy-MM-dd");
  if (periodo === "personalizado") return personalizado;
  if (periodo === "mes-passado") {
    const anterior = subMonths(hoje, 1);
    return { inicio: data(startOfMonth(anterior)), fim: data(endOfMonth(anterior)) };
  }
  const inicio = periodo === "7dias" ? subDays(hoje, 6)
    : periodo === "30dias" ? subDays(hoje, 29)
    : periodo === "mes" ? startOfMonth(hoje)
    : periodo === "ano" ? startOfYear(hoje) : hoje;
  return { inicio: data(inicio), fim: data(hoje) };
}

export function dentroPeriodo(data: string, intervalo: Intervalo) {
  return data >= intervalo.inicio && data <= intervalo.fim;
}