import { useMemo, useState } from "react";
import { ArrowRight, Info, ListChecks, PiggyBank, SlidersHorizontal, TrendingUp, Wallet } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { brl, hojeLocal, mesCurto, mesLongo, pct } from "@/lib/formatar";
import { produtosParados, type DespesaR, type VendaR } from "@/lib/relatorios";
import {
  acoesSugeridas, capitalDeGiro, cicloDeCaixa, diasDeCaixa, historico, ponteLucroCaixa, saidaMediaDiaria, sinalCaixa, sinalGiro, sinalLucro,
  type Limites, type Movimento, type Sinal,
} from "@/lib/saude";
import { cotacaoOuUm, emReais, saldoPorDisponibilidade, type ResumoConta } from "@/lib/account-balances";
import { avisar } from "@/lib/avisar";
import { Card } from "@/components/painel/ui";
import { tip } from "@/components/painel/graficos";
import { inp2 } from "@/components/painel/tipos";

const COR: Record<Sinal, { ponto: string; texto: string; borda: string; rotulo: string }> = {
  verde: { ponto: "bg-primary", texto: "text-primary", borda: "border-primary/40", rotulo: "Saudável" },
  amarelo: { ponto: "bg-warning", texto: "text-warning", borda: "border-warning/50", rotulo: "Atenção" },
  vermelho: { ponto: "bg-destructive", texto: "text-destructive", borda: "border-destructive/50", rotulo: "Crítico" },
  neutro: { ponto: "bg-muted-foreground", texto: "text-muted-foreground", borda: "border-border", rotulo: "Sem dados" },
};
const dias = (n: number | null) => (n === null ? "—" : `${Math.round(n)} dias`);
const compacto = (v: number) => v.toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

export function SaudeTab({ resumo, vendas, despesas, receber, emprestimosAReceber, estoque, pagar, primeiroNegativo, limites, setLimites, onIr }: {
  resumo: ResumoConta[]; vendas: VendaR[]; despesas: DespesaR[];
  receber: { cliente: string; vencimento: string; resta: number }[]; emprestimosAReceber: number;
  estoque: { id: string; produto: string; qtd: number; custo: number }[];
  pagar: { descricao: string; vencimento: string; valor: number; pagoEm?: string | undefined }[];
  primeiroNegativo: { data: string; saldo: number } | null;
  limites: Limites; setLimites: React.Dispatch<React.SetStateAction<Limites>>;
  onIr: (aba: string) => void;
}) {
  const hoje = hojeLocal(), mesAtual = hoje.slice(0, 7);
  const [mesPonte, setMesPonte] = useState(mesAtual);
  // Cash analysis is in reais: foreign-account movements use their value in reais.
  const movs: Movimento[] = useMemo(() => resumo.flatMap((r) => r.movimentos.map((m) => ({ ...m, valor: emReais(m) }))), [resumo]);
  const inicialTotal = resumo.reduce((s, r) => s + r.conta.inicial * cotacaoOuUm(r.conta), 0);
  // In reais: a dollar account counts by its rate (same as the Painel "Saldo total"), never as if it were reais.
  // Money still in sales platforms is not cash yet: it counts as something to receive.
  const { disponivel: caixa, naPlataforma } = saldoPorDisponibilidade(resumo);

  // 1. Cash
  const saidaDia = saidaMediaDiaria(movs, hoje, 90);
  const diasCx = diasDeCaixa(caixa, saidaDia);
  const sCaixa = sinalCaixa(caixa, diasCx, limites);

  // 2. Profit
  const hist = useMemo(() => historico(vendas, despesas, movs, inicialTotal, mesAtual, hoje, 12), [vendas, despesas, movs, inicialTotal, mesAtual, hoje]);
  const atual = hist[hist.length - 1]!, anterior = hist[hist.length - 2]!;
  const lucro12 = hist.reduce((s, h) => s + h.lucro, 0);
  const sLucro = sinalLucro(atual.lucro, atual.margem, limites);
  const ponte = useMemo(() => ponteLucroCaixa(vendas, despesas, movs, mesPonte), [vendas, despesas, movs, mesPonte]);

  // 3. Working capital
  const aReceber = receber.reduce((s, r) => s + r.resta, 0);
  const valorEstoque = estoque.reduce((s, p) => s + Math.max(0, p.qtd) * p.custo, 0);
  const abertas = pagar.filter((c) => !c.pagoEm);
  const aPagar = abertas.reduce((s, c) => s + c.valor, 0);
  const giro = capitalDeGiro({ caixa, aReceber: aReceber + Math.max(0, naPlataforma), emprestimosAReceber, estoque: valorEstoque, aPagar });
  const sGiro = sinalGiro(giro.cg, giro.folga);
  const ciclo = cicloDeCaixa({ vendas, despesas, estoque: valorEstoque, aReceber, aPagar, hoje });

  const acoes = acoesSugeridas({
    caixa, diasCaixa: diasCx, limites, lucroMes: atual.lucro, margemMes: atual.margem,
    receberVencidos: receber.filter((r) => r.vencimento < hoje), pagarVencidas: abertas.filter((c) => c.vencimento < hoje),
    parados: produtosParados(estoque, vendas, hoje, 60), pmr: ciclo.pmr, pme: ciclo.pme, primeiroNegativo,
  });

  const fraseCaixa = caixa < 0 ? "O caixa está negativo." : diasCx === null ? "Nenhuma saída de dinheiro nos últimos 90 dias." : `Paga ${Math.floor(diasCx)} dias de operação se as vendas pararem.`;
  const fraseLucro = atual.margem === null ? "Ainda sem vendas neste mês." : atual.lucro < 0 ? "O mês está no prejuízo até agora." : `Sobram ${pct(atual.margem)} de cada real vendido.`;
  const fraseGiro = giro.cg < 0 ? "As contas a pagar são maiores que tudo o que a empresa tem para girar." : giro.folga < 0 ? `A operação prende ${brl(giro.ncg)}, mais do que há em caixa. Falta folga de ${brl(-giro.folga)}.` : `Depois de bancar estoque e fiado, sobra uma folga de ${brl(giro.folga)}.`;

  const maxPonte = Math.max(1, Math.abs(ponte.lucro), Math.abs(ponte.variacao), ...ponte.passos.map((p) => Math.abs(p.valor)));
  const partes = [
    { nome: "Caixa", valor: Math.max(0, caixa), cor: "var(--chart-1)" },
    { nome: "A receber de clientes", valor: aReceber, cor: "var(--chart-3)" },
    ...(naPlataforma > 0 ? [{ nome: "A liberar nas plataformas", valor: naPlataforma, cor: "var(--chart-4)" }] : []),
    { nome: "Empréstimos a receber", valor: emprestimosAReceber, cor: "var(--chart-5)" },
    { nome: "Estoque (custo)", valor: valorEstoque, cor: "var(--chart-2)" },
  ];
  const escala = Math.max(1, giro.ativo, aPagar);
  const linhaCiclo = Math.max(1, (ciclo.pme ?? 0) + (ciclo.pmr ?? 0), ciclo.pmp ?? 0);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 lg:grid-cols-3">
        <Indicador titulo="Caixa" icone={<Wallet size={18} />} sinal={sCaixa} valor={brl(caixa)} frase={fraseCaixa}
          linhas={[["Saída média por dia", brl(saidaDia)], ["Reserva mínima", limites.caixaMinimo !== undefined ? brl(limites.caixaMinimo) : "não definida"], ["Ideal", `${limites.diasCaixa} dias de caixa`]]} onClick={() => onIr("fluxo")} />
        <Indicador titulo={`Lucro de ${mesLongo(mesAtual)}`} icone={<TrendingUp size={18} />} sinal={sLucro} valor={brl(atual.lucro)} frase={fraseLucro}
          linhas={[["Distribuído aos sócios no mês", brl(atual.distribuido)], ["Lucro retido no mês", brl(atual.retido)], ["Mês anterior", brl(anterior.lucro)], ["Últimos 12 meses", brl(lucro12)]]} onClick={() => onIr("relatorios")} />
        <Indicador titulo="Capital de giro" icone={<PiggyBank size={18} />} sinal={sGiro} valor={brl(giro.cg)} frase={fraseGiro}
          linhas={[["Preso na operação", brl(giro.ncg)], ["Ciclo de caixa", dias(ciclo.ciclo)], ["Contas a pagar", brl(aPagar)]]} />
      </section>

      <Card title="O que fazer agora">
        {acoes.length ? <ul className="space-y-2">{acoes.map((a) => (
          <li key={a.id}><button onClick={() => onIr(a.aba)} className="flex w-full items-start gap-3 rounded-lg bg-muted/50 px-3 py-2.5 text-left hover:bg-muted">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${a.prioridade === 1 ? "bg-destructive" : a.prioridade === 2 ? "bg-warning" : "bg-chart-3"}`} aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{a.texto}</span><span className="block text-xs text-muted-foreground">{a.detalhe}</span></span>
            <ArrowRight size={16} className="mt-1 shrink-0 text-muted-foreground" />
          </button></li>))}</ul>
          : <p className="flex items-center gap-2 text-sm text-muted-foreground"><ListChecks size={16} className="text-primary" />Nada urgente. Caixa, lucro e prazos estão dentro dos limites que você definiu.</p>}
      </Card>

      <Card title="Para onde foi o lucro">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-[65ch] text-sm text-muted-foreground">O lucro mostra se o negócio ganha dinheiro. O caixa mostra quanto dinheiro de fato entrou ou saiu. Esta ponte explica a diferença entre os dois.</p>
          <input type="month" aria-label="Mês da ponte" value={mesPonte} onChange={(e) => setMesPonte(e.target.value || mesAtual)} className="rounded-lg border border-input bg-card px-3 py-2 text-sm" />
        </div>
        <div className="space-y-2">
          <LinhaPonte rotulo={`Lucro líquido de ${mesCurto(mesPonte)}`} valor={ponte.lucro} max={maxPonte} forte />
          {ponte.passos.map((p) => <LinhaPonte key={p.rotulo} rotulo={(p.valor >= 0 ? "(+) " : "(−) ") + p.rotulo} valor={p.valor} max={maxPonte} ajuda={p.ajuda} />)}
          <div className="border-t border-border pt-2"><LinhaPonte rotulo="= Quanto o caixa variou no mês" valor={ponte.variacao} max={maxPonte} forte /></div>
        </div>
        {ponte.lucro > 0 && ponte.variacao < 0 && <p className="mt-3 rounded-lg bg-warning/10 px-3 py-2 text-sm"><Info size={14} className="mr-1 inline text-warning" />Teve lucro, mas o caixa diminuiu: o dinheiro foi principalmente para {ponte.passos.filter((p) => p.valor < 0).sort((a, b) => a.valor - b.valor)[0]?.rotulo.toLowerCase() ?? "outras saídas"}.</p>}
        <p className="mt-3 text-xs text-muted-foreground">Vendas no fiado só contam no lucro quando o cliente paga, então não criam diferença aqui. Transferências entre suas contas não entram.</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Onde está o dinheiro (capital de giro)">
          <div className="space-y-3">
            <div>
              <p className="mb-1 text-xs text-muted-foreground">O que a empresa tem para girar: {brl(giro.ativo)}</p>
              <div className="flex h-6 overflow-hidden rounded-md bg-muted" role="img" aria-label="Divisão do que a empresa tem">
                {partes.filter((p) => p.valor > 0).map((p) => <div key={p.nome} title={`${p.nome}: ${brl(p.valor)}`} style={{ width: `${(p.valor / escala) * 100}%`, background: p.cor }} />)}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">O que precisa pagar: {brl(aPagar)}</p>
              <div className="h-6 overflow-hidden rounded-md bg-muted"><div className="h-full bg-destructive/70" style={{ width: `${(aPagar / escala) * 100}%` }} /></div>
            </div>
          </div>
          <ul className="mt-4 grid gap-1.5 text-sm sm:grid-cols-2">
            {partes.map((p) => <li key={p.nome} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.cor }} />{p.nome}</span><span className="text-muted-foreground">{brl(p.valor)}</span></li>)}
            <li className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-destructive/70" />Contas a pagar</span><span className="text-muted-foreground">−{brl(aPagar)}</span></li>
          </ul>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
            <Mini t="Capital de giro" v={brl(giro.cg)} tom={giro.cg < 0 ? "text-destructive" : ""} />
            <Mini t="Preso na operação" v={brl(giro.ncg)} />
            <Mini t="Folga" v={brl(giro.folga)} tom={giro.folga < 0 ? "text-destructive" : "text-primary"} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">"Preso na operação" é o que fica parado em estoque e fiado, menos o que os fornecedores financiam (contas a pagar). A folga é o quanto sobra depois disso.</p>
        </Card>

        <Card title="Ciclo de caixa">
          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <Mini t="Estoque dura" v={dias(ciclo.pme)} tom={ciclo.pme !== null && ciclo.pme > limites.diasEstoqueMax ? "text-warning" : ""} />
            <Mini t="Cliente paga em" v={dias(ciclo.pmr)} tom={ciclo.pmr !== null && ciclo.pmr > limites.prazoReceberMax ? "text-warning" : ""} />
            <Mini t="Você paga em" v={dias(ciclo.pmp)} />
          </div>
          <div className="mt-5 space-y-2 text-xs" role="img" aria-label="Linha do tempo do ciclo de caixa">
            <div className="flex h-5 overflow-hidden rounded-md bg-muted">
              <div className="flex items-center justify-center bg-chart-2/80 text-[10px] font-semibold text-foreground" style={{ width: `${((ciclo.pme ?? 0) / linhaCiclo) * 100}%` }}>{ciclo.pme ? "estoque" : ""}</div>
              <div className="flex items-center justify-center bg-chart-3/80 text-[10px] font-semibold text-foreground" style={{ width: `${((ciclo.pmr ?? 0) / linhaCiclo) * 100}%` }}>{ciclo.pmr ? "fiado" : ""}</div>
            </div>
            <div className="flex h-5 overflow-hidden rounded-md bg-muted"><div className="flex items-center justify-center bg-destructive/60 text-[10px] font-semibold text-foreground" style={{ width: `${((ciclo.pmp ?? 0) / linhaCiclo) * 100}%` }}>{ciclo.pmp ? "prazo do fornecedor" : ""}</div></div>
          </div>
          <p className="mt-4 text-sm">{ciclo.ciclo === null ? "Ainda sem vendas nos últimos 90 dias para calcular."
            : ciclo.ciclo <= 0 ? <>Ciclo de <b>{Math.round(ciclo.ciclo)} dias</b>: você recebe dos clientes antes de pagar os fornecedores. Ótimo para o caixa.</>
            : <>Do pagamento ao fornecedor até o dinheiro do cliente voltar passam <b>{Math.round(ciclo.ciclo)} dias</b>. Nesse tempo, quem banca a operação é o seu caixa: cerca de {brl(ciclo.ciclo * ciclo.cmvDia)}.</>}</p>
          <p className="mt-3 text-xs text-muted-foreground">Calculado com os últimos {ciclo.base} dias: estoque ÷ custo vendido por dia, a receber ÷ vendas por dia e a pagar ÷ gastos por dia. Para encurtar: venda mais rápido o estoque parado, peça entrada no fiado e negocie prazo maior com fornecedores.</p>
        </Card>
      </div>

      <Card title="Evolução nos últimos 12 meses">
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={hist.map((h) => ({ mes: mesCurto(h.mes), "Lucro líquido": Math.round(h.lucro * 100) / 100, "Caixa no fim do mês": Math.round(h.caixa * 100) / 100 }))}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="mes" stroke="var(--muted-foreground)" fontSize={12} />
            <YAxis stroke="var(--muted-foreground)" fontSize={12} width={64} tickFormatter={compacto} />
            <Tooltip {...tip} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Lucro líquido" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            <Line dataKey="Caixa no fim do mês" stroke="var(--chart-3)" strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
        <p className="mt-2 text-xs text-muted-foreground">Barras de lucro subindo com a linha do caixa descendo indicam dinheiro indo para estoque, fiado ou retiradas.</p>
      </Card>

      <Card title="Seus limites">
        <form key={JSON.stringify(limites)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" onSubmit={(e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget); const n = (k: string) => { const v = String(f.get(k) ?? "").trim(); return v === "" ? undefined : Math.max(0, Number(v)); };
          const novo = { caixaMinimo: n("caixaMinimo"), diasCaixa: n("diasCaixa") ?? 30, margemMinima: (n("margemMinima") ?? 10) / 100, prazoReceberMax: n("prazoReceberMax") ?? 30, diasEstoqueMax: n("diasEstoqueMax") ?? 90 };
          setLimites(novo);
          avisar("sucesso", "Limites salvos", novo.caixaMinimo !== undefined ? `Reserva mínima de ${brl(novo.caixaMinimo)}. Semáforos e avisos já usam os novos valores.` : "Semáforos e avisos já usam os novos valores.");
        }}>
          <label className="text-sm">Reserva mínima de caixa (R$)<input name="caixaMinimo" type="number" min="0" step="0.01" placeholder="Ex.: 5000" defaultValue={limites.caixaMinimo} className={inp2} /></label>
          <label className="text-sm">Dias de caixa ideais<input name="diasCaixa" type="number" min="1" step="1" defaultValue={limites.diasCaixa} className={inp2} /></label>
          <label className="text-sm">Margem mínima (%)<input name="margemMinima" type="number" min="0" max="100" step="0.5" defaultValue={Math.round(limites.margemMinima * 1000) / 10} className={inp2} /></label>
          <label className="text-sm">Prazo máximo para receber (dias)<input name="prazoReceberMax" type="number" min="1" step="1" defaultValue={limites.prazoReceberMax} className={inp2} /></label>
          <label className="text-sm">Estoque deve girar em até (dias)<input name="diasEstoqueMax" type="number" min="1" step="1" defaultValue={limites.diasEstoqueMax} className={inp2} /></label>
          <button className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground sm:col-span-2 lg:col-span-5"><SlidersHorizontal size={15} />Salvar limites</button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">Os semáforos, a lista "O que fazer agora" e os avisos do Painel usam esses valores. Sugestão para a reserva: um mês de despesas fixas (hoje sua saída média é de {brl(saidaDia * 30)} por mês).</p>
      </Card>
      <p className="text-xs text-muted-foreground">Caixa e capital de giro são de hoje. O lucro segue o mês do calendário, sem o filtro de período do topo. O histórico cobre os últimos 12 meses.</p>
    </div>
  );
}

function Indicador({ titulo, icone, sinal, valor, frase, linhas, onClick }: { titulo: string; icone: React.ReactNode; sinal: Sinal; valor: string; frase: string; linhas: [string, string][]; onClick?: () => void }) {
  const c = COR[sinal];
  return (
    <div className={`rounded-xl border-2 bg-card p-5 ${c.borda}`}>
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">{icone}{titulo}</span>
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold ${c.texto}`}><span className={`h-2 w-2 rounded-full ${c.ponto}`} aria-hidden="true" />{c.rotulo}</span>
      </div>
      <p className={`font-display mt-3 text-3xl font-bold ${sinal === "vermelho" ? "text-destructive" : ""}`}>{valor}</p>
      <p className="mt-1 text-sm">{frase}</p>
      <dl className="mt-4 space-y-1 border-t border-border pt-3 text-xs">
        {linhas.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}
      </dl>
      {onClick && <button onClick={onClick} className="mt-3 text-xs font-semibold text-primary underline">Ver detalhes</button>}
    </div>
  );
}

function LinhaPonte({ rotulo, valor, max, forte = false, ajuda }: { rotulo: string; valor: number; max: number; forte?: boolean; ajuda?: string }) {
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(80px,40%)_auto] items-center gap-3 text-sm">
        <span className={forte ? "font-semibold" : ""}>{rotulo}</span>
        <div className="flex h-3 rounded-full bg-muted"><div className={`h-3 rounded-full ${valor >= 0 ? (forte ? "bg-primary" : "bg-primary/60") : forte ? "bg-destructive" : "bg-destructive/60"}`} style={{ width: `${Math.min(100, (Math.abs(valor) / max) * 100)}%` }} /></div>
        <span className={`whitespace-nowrap text-right ${forte ? "font-semibold" : ""} ${valor < 0 ? "text-destructive" : ""}`}>{brl(valor)}</span>
      </div>
      {ajuda && <p className="mt-0.5 max-w-[65ch] text-xs text-muted-foreground">{ajuda}</p>}
    </div>
  );
}

function Mini({ t, v, tom = "" }: { t: string; v: string; tom?: string }) {
  return <div className="rounded-lg bg-muted/60 p-2"><p className="text-xs text-muted-foreground">{t}</p><p className={`font-semibold ${tom}`}>{v}</p></div>;
}
