import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export const TEMA_KEY = "painel-tema-v1";

export type Tema = "claro" | "escuro";

/** Só "escuro" ativa o modo escuro; qualquer outro valor (incluindo lixo) volta ao claro. */
export function lerTemaSalvo(bruto: string | null): Tema {
  return bruto === "escuro" ? "escuro" : "claro";
}

export function aplicarTema(tema: Tema) {
  if (typeof document === "undefined") return;
  const raiz = document.documentElement;
  raiz.classList.toggle("dark", tema === "escuro");
  raiz.style.colorScheme = tema === "escuro" ? "dark" : "light";
}

const TemaCtx = createContext<{ tema: Tema; alternar: () => void }>({
  tema: "claro",
  alternar: () => {},
});

export function TemaProvider({ children }: { children: ReactNode }) {
  const [tema, setTema] = useState<Tema>("claro");

  useEffect(() => {
    let salvo: string | null = null;
    try {
      salvo = localStorage.getItem(TEMA_KEY);
    } catch {
      salvo = null;
    }
    setTema(lerTemaSalvo(salvo));
  }, []);

  useEffect(() => {
    aplicarTema(tema);
    try {
      localStorage.setItem(TEMA_KEY, tema);
    } catch {
      /* armazenamento indisponível: o tema continua valendo para a sessão */
    }
  }, [tema]);

  const alternar = () => setTema((atual) => (atual === "claro" ? "escuro" : "claro"));

  return <TemaCtx.Provider value={{ tema, alternar }}>{children}</TemaCtx.Provider>;
}

export function useTema() {
  return useContext(TemaCtx);
}
