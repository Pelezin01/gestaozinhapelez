import { createContext } from "react";
import type { Cats, Conta } from "@/components/painel/tipos";
import type { Mercado } from "@/lib/cotacoes";

/** Lists every tab reads: categories, accounts and payment methods. */
export const CatsCtx = createContext<Cats>({ receitas: [], despesas: [] });
export const ContasCtx = createContext<Conta[]>([]);
export const FormasCtx = createContext<string[]>([]);
/** Today's commercial exchange rates (null until loaded or when offline). */
export const MercadoCtx = createContext<Mercado | null>(null);
