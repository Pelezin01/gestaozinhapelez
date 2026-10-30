import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);
  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setMsg(""); setLoading(true);
    if (modo === "entrar") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) setErro(error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message);
      else navigate({ to: "/" });
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password: senha, options: { emailRedirectTo: window.location.origin } });
      if (error) setErro(error.message);
      else if (data.session) navigate({ to: "/" });
      else setMsg("Conta criada! Confirme pelo link enviado ao seu e-mail.");
    }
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
        <div>
          <p className="text-xs uppercase tracking-widest text-primary">Gestão financeira</p>
          <h1 className="font-display text-2xl font-bold">{modo === "entrar" ? "Entrar" : "Criar conta"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Seus dados de marketing ficam salvos online e acessíveis em qualquer dispositivo.</p>
        </div>
        <button type="button" onClick={() => social("google")} className="w-full rounded-lg border border-input bg-background py-2 text-sm font-semibold hover:bg-muted">Continuar com Google</button>
        <button type="button" className="lovable-auth-button w-full" onClick={() => social("lovable")}>Continue with Lovable</button>
        <div className="text-center text-xs text-muted-foreground">ou com e-mail</div>
        <form onSubmit={submit} className="space-y-3">
          <input type="email" required placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} className={inp} />
          <input type="password" required minLength={6} placeholder="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} className={inp} />
          <button disabled={loading} className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground disabled:opacity-50">{loading ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}</button>
        </form>
        {erro && <p className="text-sm text-destructive">{erro}</p>}
        {msg && <p className="text-sm text-primary">{msg}</p>}
        <button onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")} className="w-full text-sm text-muted-foreground underline">
          {modo === "entrar" ? "Não tem conta? Criar conta" : "Já tem conta? Entrar"}
        </button>
        <a href="/" className="block text-center text-xs text-muted-foreground">Voltar ao painel</a>
      </div>
    </div>
  );
}
