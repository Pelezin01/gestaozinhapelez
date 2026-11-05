import { useEffect, useRef, useState } from "react";

/**
 * State saved in a "painel-*" browser key (mirrored to the account by cloud-sync).
 * Loads once after mount, then saves on every change. `pronto` tells when the saved value is in.
 */
export function usePersistente<T>(chave: string, carregar: (raw: string | null) => T, inicial: T) {
  const [valor, setValor] = useState<T>(inicial);
  const [pronto, setPronto] = useState(false);
  const carregarRef = useRef(carregar);
  useEffect(() => {
    setValor(carregarRef.current(localStorage.getItem(chave)));
    setPronto(true);
  }, [chave]);
  useEffect(() => {
    if (!pronto) return;
    const novo = JSON.stringify(valor);
    if (localStorage.getItem(chave) !== novo) localStorage.setItem(chave, novo);
  }, [chave, valor, pronto]);
  return [valor, setValor, pronto] as const;
}
