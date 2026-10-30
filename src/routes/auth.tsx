import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { useTema } from "@/lib/theme";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import "@lovable.dev/cloud-auth-js/styles.css";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Painel Financeiro" },
      { name: "description", content: "Entre para salvar seus dados de marketing online e acessar de qualquer dispositivo." },
      { property: "og:title", content: "Entrar — Painel Financeiro" },
      { property: "og:description", content: "Entre para salvar seus dados de marketing online." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { alternar } = useTema();
  const modo = "entrar" as const;
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => { if (data.user) navigate({ to: "/" }); }); }, [navigate]);
  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setMsg(""); setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (error) setErro(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message);
    else navigate({ to: "/" });
    setLoading(false);
  }
  async function social(p: "google" | "lovable") {
    setErro("");
    const r = await lovable.auth.signInWithOAuth(p, { redirect_uri: window.location.origin });
    if (r.error) { setErro("Não foi possível entrar. Tente novamente."); return; }
    if (r.redirected) return;
    navigate({ to: "/" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs uppercase tracking-widest text-primary">Gestão financeira</p>
          <button type="button" onClick={alternar} aria-label="Alternar entre tema claro e escuro" className="shrink-0 rounded-lg border border-input p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
            <Sun size={16} className="dark:hidden" />
            <Moon size={16} className="hidden dark:block" />
          </button>
        </div>
        <div>
          <p className="sr-only">Gestão financeira</p>
          <h1 className="font-display text-2xl font-bold">{modo === "entrar" ? "Entrar" : "Criar conta"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Entre para acessar o painel de gastos e lucros.</p>
        </div>
        <button type="button" onClick={() => social("google")} className="w-full rounded-lg border border-input bg-background py-2 text-sm font-semibold hover:bg-muted">Continuar com Google</button>
        <button type="button" className="lovable-auth-button w-full" onClick={() => social("lovable")}>Sign in with Lovable</button>
        <div className="text-center text-xs text-muted-foreground">ou com e-mail</div>
        <form onSubmit={submit} className="space-y-3">
          <input type="email" required placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} className={inp} />
          <input type="password" required minLength={6} placeholder="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} className={inp} />
          <button disabled={loading} className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground disabled:opacity-50">{loading ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}</button>
        </form>
        {erro && <p className="text-sm text-destructive">{erro}</p>}
        {msg && <p className="text-sm text-primary">{msg}</p>}
        <p className="text-center text-xs text-muted-foreground">Acesso apenas para contas autorizadas.</p>
      </div>
    </div>
  );
}
