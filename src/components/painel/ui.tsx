import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { BotaoOcultar, useOculto } from "@/lib/hide-values";
import { pct } from "@/lib/formatar";
import { COLORS, tip } from "@/components/painel/graficos";

export function Kpi({ label, value, sub, icon, tone, ocultavel }: { label: string; value: string; sub?: string | undefined; icon: React.ReactNode; tone: string; ocultavel?: string }) {
  const [oculto, alternar] = useOculto(ocultavel ?? "");
  const esconder = !!ocultavel && oculto;
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className={`flex items-center justify-between gap-2 text-sm text-muted-foreground`}><span>{label}</span><span className="flex items-center gap-2">{ocultavel && <BotaoOcultar oculto={oculto} onClick={alternar} nome={label} />}<span className={tone}>{icon}</span></span></div>
      <p className={`font-display mt-2 text-2xl font-bold ${tone}`}>{esconder ? "••••••" : value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{esconder ? "••••" : sub}</p>}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border bg-card p-5 ${className}`}><h2 className="font-display mb-4 text-lg font-semibold">{title}</h2>{children}</div>;
}

export function Donut({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div>
      <ResponsiveContainer width="100%" height={180}>
        <PieChart><Pie data={data} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={2} stroke="none">{data.map((_, i) => <Cell key={i} fill={(COLORS[i % COLORS.length] ?? "")} />)}</Pie><Tooltip {...tip} /></PieChart>
      </ResponsiveContainer>
      <ul className="mt-2 space-y-1 text-sm">
        {data.map((d, i) => <li key={d.name} className="flex justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: (COLORS[i % COLORS.length] ?? "") }} />{d.name}</span><span className="text-muted-foreground">{total ? pct(d.value / total) : "—"}</span></li>)}
      </ul>
    </div>
  );
}
