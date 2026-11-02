import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Cards whose figures the user chose to hide, one by one; saved like the other panel settings. */
export const OCULTOS_KEY = "painel-ocultos-v1";
const EVENTO = "painel-ocultos";

const ler = (): string[] => { try { const d: unknown = JSON.parse(localStorage.getItem(OCULTOS_KEY) ?? "[]"); return Array.isArray(d) ? d.filter((x) => typeof x === "string") : []; } catch { return []; } };

export function alternarOculto(lista: string[], id: string) {
  return lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
}

export function useOculto(id: string) {
  const [oculto, setOculto] = useState(false);
  useEffect(() => {
    const atualizar = () => setOculto(ler().includes(id));
    atualizar();
    window.addEventListener(EVENTO, atualizar);
    return () => window.removeEventListener(EVENTO, atualizar);
  }, [id]);
  const alternar = () => { localStorage.setItem(OCULTOS_KEY, JSON.stringify(alternarOculto(ler(), id))); window.dispatchEvent(new Event(EVENTO)); };
  return [oculto, alternar] as const;
}

export function BotaoOcultar({ oculto, onClick, nome }: { oculto: boolean; onClick: () => void; nome: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={oculto} aria-label={`${oculto ? "Mostrar" : "Ocultar"} ${nome}`} title={oculto ? "Mostrar valor" : "Ocultar valor"}
      className="text-muted-foreground hover:text-foreground">
      {oculto ? <EyeOff size={15} /> : <Eye size={15} />}
    </button>
  );
}

/** Shows the value, or dots when hidden. */
export const mascarar = (oculto: boolean, v: string) => (oculto ? "R$ ••••" : v);
