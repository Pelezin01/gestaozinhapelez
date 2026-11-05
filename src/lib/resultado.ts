/**
 * Money that leaves the accounts without being an expense of the period:
 * stock purchases (their cost counts when the product is sold) and profit distributed to partners
 * (it is what was done with the profit). Every report uses this one rule, so they always agree.
 */
import { COMPRA } from "@/lib/financial-storage";
import { DISTRIBUICAO } from "@/lib/partner-withdrawals";

export const foraDoResultado = (tipo: string) => tipo === COMPRA || tipo === DISTRIBUICAO;
