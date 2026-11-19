import { useCallback, useEffect, useState } from "react";
import { buscarMercado, carregarMercado, MERCADO_KEY, MERCADO_VALIDADE_MS, type Mercado } from "@/lib/cotacoes";

const ler = () => { try { return carregarMercado(localStorage.getItem(MERCADO_KEY)); } catch { return null; } };

/** Today's commercial rates: cached copy right away, refreshed when older than 30 minutes. */
export function useMercado() {
  const [mercado, setMercado] = useState<Mercado | null>(null);
  const [buscando, setBuscando] = useState(false);
  const atualizar = useCallback(async () => {
    setBuscando(true);
    const novo = await buscarMercado();
    if (novo) {
      setMercado(novo);
      try { localStorage.setItem(MERCADO_KEY, JSON.stringify(novo)); } catch { /* private mode: keep in memory */ }
    }
    setBuscando(false);
  }, []);
  useEffect(() => {
    const salvo = ler();
    if (salvo) setMercado(salvo);
    if (!salvo || Date.now() - salvo.buscadoEm > MERCADO_VALIDADE_MS) void atualizar();
  }, [atualizar]);
  return { mercado, buscando, atualizar };
}
