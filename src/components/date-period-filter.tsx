import { useState } from "react";
import { Check, ChevronDown, CalendarIcon, ArrowLeft } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PERIODOS, type Periodo, type Intervalo } from "@/lib/date-period";

export function DatePeriodFilter({ periodo, intervalo, onChange }: { periodo: Periodo; intervalo: Intervalo; onChange: (periodo: Periodo, personalizado?: Intervalo) => void }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [range, setRange] = useState<DateRange | undefined>();
  const label = periodo === "personalizado" ? `${format(parseISO(intervalo.inicio), "dd/MM/yyyy")} – ${format(parseISO(intervalo.fim), "dd/MM/yyyy")}` : PERIODOS.find((p) => p.id === periodo)?.label;
  return <Popover open={open} onOpenChange={(value) => { setOpen(value); if (!value) setCustom(false); }}>
    <PopoverTrigger asChild><Button variant="outline" aria-label="Filtrar por período" className="min-w-44 justify-between bg-card font-normal">{label}<ChevronDown className="text-muted-foreground" /></Button></PopoverTrigger>
    <PopoverContent align="start" className={custom ? "w-auto max-w-[calc(100vw-2rem)] p-0" : "w-44 p-1"}>
      {custom ? <div className="pointer-events-auto">
        <div className="flex items-center gap-2 border-b border-border p-2"><Button variant="ghost" size="icon" aria-label="Voltar aos períodos" onClick={() => setCustom(false)}><ArrowLeft /></Button><span className="text-sm font-medium">Personalizado</span></div>
        <Calendar mode="range" locale={ptBR} selected={range} onSelect={setRange} defaultMonth={range?.from ?? parseISO(intervalo.inicio)} className="pointer-events-auto p-3" />
        <div className="space-y-2 border-t border-border p-3">
          <p className="text-xs text-muted-foreground">{range?.from ? format(range.from, "dd/MM/yyyy") : "Data inicial"} – {range?.to ? format(range.to, "dd/MM/yyyy") : "Data final"}</p>
          <Button className="w-full" disabled={!range?.from || !range?.to} onClick={() => {
            if (!range?.from || !range.to) return;
            onChange("personalizado", { inicio: format(range.from, "yyyy-MM-dd"), fim: format(range.to, "yyyy-MM-dd") });
            setOpen(false); setCustom(false);
          }}><CalendarIcon />Aplicar período</Button>
        </div>
      </div> : <div role="menu" aria-label="Períodos">{PERIODOS.map((p) => <Button key={p.id} role="menuitemradio" aria-checked={periodo === p.id} variant="ghost" className="w-full justify-start font-normal" onClick={() => {
        if (p.id === "personalizado") { setRange({ from: parseISO(intervalo.inicio), to: parseISO(intervalo.fim) }); setCustom(true); }
        else { onChange(p.id); setOpen(false); }
      }}><span className="flex size-4 shrink-0 items-center">{periodo === p.id && <Check />}</span>{p.label}</Button>)}</div>}
    </PopoverContent>
  </Popover>;
}