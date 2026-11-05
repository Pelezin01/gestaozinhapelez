import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/redefinir-senha")({
  ssr: false,
  head: () => ({ meta: [{ title: "Nova senha — Painel Financeiro" }, { name: "robots", content: "noindex" }] }),
  component: RedefinirSenha,
});

/** Opened from the password-recovery e-mail (or by a signed-in user who wants to change the password). */
function RedefinirSenha() {
  const navigate = useNavigate();
  const [estado, setEstado] = useState<"verificando" | "pronto" | "invalido" | "salvo">("verificando");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    if (hash.get("error") || query.get("error")) { setEstado("invalido"); return; }
    const { data } = supabase.auth.onAuthStateChange((ev, sess) => { if (sess && (ev === "PASSWORD_RECOVERY" || ev === "SIGNED_IN" || ev === "INITIAL_SESSION")) setEstado("pronto"); });
    const codigo = query.get("code");
    (async () => {
      if (codigo) { const r = await supabase.auth.exchangeCodeForSession(codigo); if (r.error) { setEstado("invalido"); return; } }
      const { data: s } = await supabase.auth.getSession();
      if (s.session) setEstado("pronto");
      else setTimeout(() => setEstado((e) => (e === "verificando" ? "invalido" : e)), 2500);
    })();
    return () => data.subscription.unsubscribe();
  }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro("");
    if (senha.length < 6) { setErro("A senha precisa ter pelo menos 6 caracteres."); return; }
    if (senha !== confirma) { setErro("As duas senhas não são iguais."); return; }
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando(false);
    if (error) { setErro(/different from the old|same/i.test(error.message) ? "A nova senha precisa ser diferente da atual." : /weak|short|characters/i.test(error.message) ? "Senha fraca. Use pelo menos 6 caracteres, misturando letras e números." : "Não foi possível salvar a senha. Peça um novo link e tente de novo."); return; }
    setEstado("salvo");
    window.history.replaceState(null, "", "/redefinir-senha");
  }

  const inp = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
        <p className="text-xs uppercase tracking-widest text-primary">Gestão financeira</p>
        <h1 className="font-display text-2xl font-bold">Criar nova senha</h1>
        {estado === "verificando" && <p className="text-sm text-muted-foreground">Conferindo o link…</p>}
        {estado === "invalido" && <>
          <p className="text-sm text-destructive">Este link é inválido ou já expirou.</p>
          <button onClick={() => navigate({ to: "/auth" })} className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Pedir um novo link</button>
        </>}
        {estado === "pronto" && <form onSubmit={salvar} className="space-y-3">
          <input type="password" required minLength={6} autoComplete="new-password" placeholder="Nova senha" value={senha} onChange={(e) => setSenha(e.target.value)} className={inp} />
          <input type="password" required minLength={6} autoComplete="new-password" placeholder="Repita a nova senha" value={confirma} onChange={(e) => setConfirma(e.target.value)} className={inp} />
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <button disabled={salvando} className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground disabled:opacity-50">{salvando ? "Salvando…" : "Salvar nova senha"}</button>
        </form>}
        {estado === "salvo" && <>
          <p className="text-sm text-primary">Senha alterada. Você já está conectado.</p>
          <button onClick={() => navigate({ to: "/" })} className="w-full rounded-lg bg-primary py-2 font-semibold text-primary-foreground">Ir para o painel</button>
        </>}
      </div>
    </div>
  );
}
