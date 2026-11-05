import { createContext } from "react";
import type { Cats, Conta } from "@/components/painel/tipos";

/** Lists every tab reads: categories, accounts and payment methods. */
export const CatsCtx = createContext<Cats>({ receitas: [], despesas: [] });
export const ContasCtx = createContext<Conta[]>([]);
export const FormasCtx = createContext<string[]>([]);
