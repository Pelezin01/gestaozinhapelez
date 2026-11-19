import { AlertTriangle, BellRing, CalendarClock, HandCoins, Megaphone, Package, Target } from "lucide-react";
import { brl, dataBR, pct } from "@/lib/formatar";
import type { progressoMeta } from "@/lib/relatorios";

type Aviso = { id: string; icone: React.ReactNode; texto: string; detalhe: string; tom: string; aba: string };

export function Avisos({ hoje, pagar, receberVencidos, estoqueBaixo, caixaNegativo, abaixoDoMinimo = null, roasBaixo = [], onIr }: {
  hoje: string;
  pagar: { id: string; descricao: string; vencimento: string; valor: number }[];
  receberVencidos: { id: string; cliente: string; resta: number; vencimento: string }[];
  estoqueBaixo: { id: string; produto: string; qtd: number }[];
  caixaNegativo: { data: string; saldo: number } | null;
  abaixoDoMinimo?: { saldo: number; minimo: number } | null;
  /** Products whose ROAS over the last 7 days is below the goal. */
  roasBaixo?: { produto: string; roas: number; meta: number }[];
  onIr: (aba: string) => void;
}) {
  const vencidas = pagar.filter((c) => c.vencimento < hoje), proximas = pagar.filter((c) => c.vencimento >= hoje);
  const soma = (l: { valor: number }[]) => l.reduce((s, c) => s + c.valor, 0);
  const avisos: Aviso[] = [
    ...(abaixoDoMinimo ? [{ id: "minimo", icone: <AlertTriangle size={16} />, texto: "Caixa abaixo da reserva mínima", detalhe: `${brl(abaixoDoMinimo.saldo)} de ${brl(abaixoDoMinimo.minimo)} definidos em Saúde da empresa`, tom: "text-destructive", aba: "saude" }] : []),
    ...(caixaNegativo ? [{ id: "caixa", icone: <AlertTriangle size={16} />, texto: `Caixa previsto negativo em ${dataBR(caixaNegativo.data)}`, detalhe: `Previsão de ${brl(caixaNegativo.saldo)}`, tom: "text-destructive", aba: "fluxo" }] : []),
    ...(vencidas.length ? [{ id: "vencidas", icone: <CalendarClock size={16} />, texto: `${vencidas.length} conta(s) a pagar vencida(s)`, detalhe: `${brl(soma(vencidas))} · ${vencidas.slice(0, 3).map((c) => c.descricao).join(", ")}`, tom: "text-destructive", aba: "pagar" }] : []),
    ...(proximas.length ? [{ id: "proximas", icone: <CalendarClock size={16} />, texto: `${proximas.length} conta(s) vencem nos próximos 7 dias`, detalhe: `${brl(soma(proximas))} · próxima em ${dataBR(proximas[0]!.vencimento)}`, tom: "text-accent", aba: "pagar" }] : []),
    ...(receberVencidos.length ? [{ id: "receber", icone: <HandCoins size={16} />, texto: `${receberVencidos.length} cliente(s) com pagamento atrasado`, detalhe: `${brl(receberVencidos.reduce((s, r) => s + r.resta, 0))} · ${receberVencidos.slice(0, 3).map((r) => r.cliente).join(", ")}`, tom: "text-accent", aba: "receber" }] : []),
    ...(roasBaixo.length ? [{ id: "roas", icone: <Megaphone size={16} />, texto: `${roasBaixo.length} produto(s) com ROAS abaixo da meta`, detalhe: `Últimos 7 dias · ${roasBaixo.slice(0, 3).map((r) => `${r.produto} ${r.roas.toFixed(2)}x (meta ${r.meta.toFixed(2)}x)`).join(", ")}`, tom: "text-destructive", aba: "marketing" }] : []),
    ...(estoqueBaixo.length ? [{ id: "estoque", icone: <Package size={16} />, texto: `${estoqueBaixo.length} produto(s) com estoque baixo`, detalhe: estoqueBaixo.slice(0, 4).map((p) => `${p.produto} (${p.qtd})`).join(", "), tom: "text-warning", aba: "estoque" }] : []),
  ];
  if (!avisos.length) return null;
  return (
    <section aria-labelledby="avisos-titulo" className="mt-6 rounded-xl border border-border bg-card p-5">
      <h2 id="avisos-titulo" className="font-display mb-3 flex items-center gap-2 text-lg font-semibold"><BellRing size={18} className="text-accent" />Avisos</h2>
      <ul className="grid gap-2 md:grid-cols-2">
        {avisos.map((a) => (
          <li key={a.id}><button onClick={() => onIr(a.aba)} className="flex w-full items-start gap-3 rounded-lg bg-muted/50 px-3 py-2 text-left hover:bg-muted">
            <span className={`mt-0.5 ${a.tom}`}>{a.icone}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{a.texto}</span><span className="block truncate text-xs text-muted-foreground">{a.detalhe}</span></span>
          </button></li>
        ))}
      </ul>
    </section>
  );
}

type Prog = ReturnType<typeof progressoMeta>;

export function MetasDoMes({ faturamento, lucro, onIr }: { faturamento: Prog; lucro: Prog; onIr: () => void }) {
  if (!faturamento && !lucro) return null;
  const barra = (t: string, p: Prog) => p && (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-medium">{t}</span><span className="text-muted-foreground">{brl(p.atual)} / {brl(p.meta)}</span></div>
      <div className="mt-1.5 h-2.5 rounded-full bg-muted"><div className={`h-2.5 rounded-full ${p.atingida ? "bg-primary" : "bg-chart-3"}`} style={{ width: `${Math.max(0, Math.min(100, p.pct * 100))}%` }} /></div>
      <p className="mt-1 text-xs text-muted-foreground">{p.atingida ? "Meta atingida!" : `${pct(Math.max(0, p.pct))}${p.porDia !== null ? ` · ${brl(p.porDia)}/dia para chegar lá` : ""}`}</p>
    </div>
  );
  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-display flex items-center gap-2 text-lg font-semibold"><Target size={18} className="text-chart-3" />Metas do mês</h2><button onClick={onIr} className="text-xs font-semibold text-primary underline">Ajustar metas</button></div>
      <div className="flex flex-col gap-4 md:flex-row">{barra("Faturamento", faturamento)}{barra("Lucro líquido", lucro)}</div>
    </section>
  );
}
