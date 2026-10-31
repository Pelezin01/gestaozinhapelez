import { useEffect, useState } from "react";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { sincronizarConta } from "@/lib/cloud-sync";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { userId: data.user.id };
  },
  component: Sincronizado,
});

function Sincronizado() {
  const { userId } = Route.useRouteContext();
  const [estado, setEstado] = useState<"carregando" | "ok" | "erro">("carregando");
  useEffect(() => {
    sincronizarConta(userId).then(() => setEstado("ok")).catch(() => setEstado("erro"));
  }, [userId]);
  if (estado === "carregando") return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando seus dados…</div>;
  if (estado === "erro") return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
      <p>Não foi possível carregar seus dados da conta.</p>
      <button onClick={() => location.reload()} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">Tentar de novo</button>
    </div>
  );
  return <Outlet />;
}
