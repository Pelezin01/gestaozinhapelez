import { useCallback, useEffect, useRef } from "react";
import { usePersistente } from "@/hooks/usePersistente";
import {
  HISTORICO_KEY, LIXEIRA_KEY, lerLista, limparLixeira, mudancasDaLista, paraLixeira, registrar,
  type Area, type ItemLixeira, type Mudanca, type RegistroHistorico,
} from "@/lib/auditoria";
import { uid } from "@/lib/formatar";

/** History + trash shared by the whole dashboard. */
export function useAuditoria(usuario: string) {
  const [historico, setHistorico, histOk] = usePersistente<RegistroHistorico[]>(HISTORICO_KEY, lerLista, []);
  const [lixeira, setLixeira, lixOk] = usePersistente<ItemLixeira[]>(LIXEIRA_KEY, lerLista, []);
  const restaurados = useRef(new Set<string>());
  const usuarioRef = useRef(usuario);
  usuarioRef.current = usuario;

  // Items older than 30 days leave the trash for good.
  useEffect(() => { if (lixOk) setLixeira((l) => limparLixeira(l, new Date().toISOString())); }, [lixOk, setLixeira]);

  const anotar = useCallback((mudancas: Mudanca[]) => {
    if (!mudancas.length) return;
    const agora = new Date().toISOString();
    setHistorico((h) => registrar(h, mudancas, usuarioRef.current, agora, uid));
    setLixeira((l) => paraLixeira(l, mudancas, usuarioRef.current, agora, uid));
  }, [setHistorico, setLixeira]);

  /** Removes an item from the trash; the list it returns to will log it as "restaurou". */
  const tirarDaLixeira = useCallback((item: ItemLixeira) => {
    restaurados.current.add(item.item.id);
    setLixeira((l) => l.filter((x) => x.id !== item.id));
  }, [setLixeira]);

  const excluirDeVez = useCallback((id: string) => setLixeira((l) => l.filter((x) => x.id !== id)), [setLixeira]);
  const esvaziar = useCallback(() => setLixeira([]), [setLixeira]);

  return { historico, lixeira, pronto: histOk && lixOk, anotar, tirarDaLixeira, excluirDeVez, esvaziar, restaurados };
}

/**
 * Watches one list: after it is loaded (`pronto`), every change is turned into history entries,
 * and deleted records go to the trash.
 */
export function useObservar<T extends { id: string }>(area: Area, lista: T[], pronto: boolean, auditoria: { anotar: (m: Mudanca[]) => void; pronto: boolean; restaurados: React.MutableRefObject<Set<string>> }) {
  const antes = useRef<T[] | null>(null);
  const { anotar, restaurados } = auditoria;
  const ativo = pronto && auditoria.pronto;
  useEffect(() => {
    if (!ativo) return;
    if (antes.current === null) { antes.current = lista; return; }
    if (antes.current === lista) return;
    const m = mudancasDaLista(area, antes.current, lista, restaurados.current);
    for (const x of m) if (x.acao === "restaurou") restaurados.current.delete(x.item.id);
    antes.current = lista;
    anotar(m);
  }, [area, lista, ativo, anotar, restaurados]);
}
