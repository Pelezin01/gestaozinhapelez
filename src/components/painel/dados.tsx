import { useEffect, useState } from "react";
import { Archive, DatabaseBackup, Download, FileSpreadsheet, FileUp, History, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { brl } from "@/lib/formatar";
import { aplicarBackup, coletarBackup, guardarCopia, listarCopias, resumoBackup, validarBackup, type Backup, type CopiaAuto } from "@/lib/backup";
import { enviarAgora } from "@/lib/cloud-sync";
import { baixarArquivo, paraCSV, paraXLSX, type Planilha } from "@/lib/exportar";
import { diasRestantes, NOME_AREA, type Area, type ItemLixeira, type RegistroHistorico } from "@/lib/auditoria";
import { avisar } from "@/lib/avisar";
import { Card } from "@/components/painel/ui";
import { inp2 } from "@/components/painel/tipos";

type Secao = "backup" | "exportar" | "lixeira" | "historico";
const ACAO = { criou: ["Criou", "text-primary"], editou: ["Editou", "text-chart-3"], excluiu: ["Excluiu", "text-destructive"], restaurou: ["Restaurou", "text-accent"] } as const;
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const tamanho = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function DadosTab({ usuario, extras, planilhas, lixeira, historico, onRestaurar, onExcluirDeVez, onEsvaziar }: {
  usuario: string; extras: () => Record<string, unknown>; planilhas: () => Planilha[];
  lixeira: ItemLixeira[]; historico: RegistroHistorico[];
  onRestaurar: (i: ItemLixeira) => void; onExcluirDeVez: (id: string) => void; onEsvaziar: () => void;
}) {
  const [secao, setSecao] = useState<Secao>("backup");
  const n = { lixeira: lixeira.length, historico: historico.length };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {([["backup", "Backup e restauração", DatabaseBackup], ["exportar", "Exportar planilhas", FileSpreadsheet], ["lixeira", `Lixeira (${n.lixeira})`, Trash2], ["historico", "Histórico de alterações", History]] as const).map(([k, l, I]) => (
          <button key={k} onClick={() => setSecao(k)} aria-pressed={secao === k} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${secao === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}><I size={14} />{l}</button>
        ))}
      </div>
      {secao === "backup" && <BackupSecao usuario={usuario} extras={extras} />}
      {secao === "exportar" && <ExportarSecao planilhas={planilhas} />}
      {secao === "lixeira" && <LixeiraSecao itens={lixeira} onRestaurar={onRestaurar} onExcluirDeVez={onExcluirDeVez} onEsvaziar={onEsvaziar} />}
      {secao === "historico" && <HistoricoSecao itens={historico} />}
    </div>
  );
}

function BackupSecao({ usuario, extras }: { usuario: string; extras: () => Record<string, unknown> }) {
  const [copias, setCopias] = useState<CopiaAuto[] | null>(null);
  const [pendente, setPendente] = useState<{ backup: Backup; origem: string } | null>(null);
  const [erro, setErro] = useState("");
  const [restaurando, setRestaurando] = useState(false);
  useEffect(() => { void listarCopias(usuario).then(setCopias); }, [usuario]);

  function baixar() {
    const b = coletarBackup(localStorage, usuario, new Date().toISOString(), extras());
    baixarArquivo(new Blob([JSON.stringify(b)], { type: "application/json" }), `backup-gastos-lucros-${b.criadoEm.slice(0, 10)}.json`);
    avisar("sucesso", "Backup baixado", "Guarde o arquivo num lugar seguro, como o Google Drive.");
  }
  async function abrir(file: File) {
    setErro("");
    const r = validarBackup(await file.text());
    if (!r.ok) { setErro(r.erro); return; }
    setPendente({ backup: r.backup, origem: file.name });
  }
  async function restaurar() {
    if (!pendente) return;
    setRestaurando(true); setErro("");
    try {
      // Safety copy of the current data first, so a restore can itself be undone.
      await guardarCopia(coletarBackup(localStorage, usuario, new Date().toISOString()), `antes-de-restaurar-${Date.now()}`);
      aplicarBackup(localStorage, pendente.backup);
      await enviarAgora();
      location.reload();
    } catch {
      setErro("A restauração não terminou. Seus dados anteriores estão guardados nas cópias automáticas abaixo.");
      setRestaurando(false);
    }
  }
  const r = pendente ? resumoBackup(pendente.backup) : null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Baixar backup completo">
          <p className="mb-4 text-sm text-muted-foreground">Um arquivo com todos os dados do painel: vendas, despesas, contas, produtos, fiado, contas a pagar, empréstimos, metas, cadastros e configurações. Guarde no computador ou no Google Drive.</p>
          <button onClick={baixar} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Download size={16} />Baixar backup (.json)</button>
          <p className="mt-3 text-xs text-muted-foreground">Marketing e pedidos ficam em tabelas próprias no banco. Eles vão no arquivo como cópia de consulta, mas não são substituídos ao restaurar.</p>
        </Card>
        <Card title="Restaurar de um arquivo">
          <p className="mb-4 text-sm text-muted-foreground">Volta o painel para o estado do backup. Antes, uma cópia dos dados atuais é guardada neste aparelho.</p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-semibold hover:bg-muted"><FileUp size={16} />Escolher arquivo de backup
            <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void abrir(f); e.target.value = ""; }} /></label>
        </Card>
      </div>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      {pendente && r && <div role="alertdialog" aria-label="Confirmar restauração" className="rounded-xl border border-destructive/50 bg-destructive/5 p-5">
        <p className="font-semibold">Restaurar o backup de {quando(pendente.backup.criadoEm)}?</p>
        <p className="mt-1 text-sm text-muted-foreground">Arquivo {pendente.origem}{pendente.backup.usuario ? ` · feito por ${pendente.backup.usuario}` : ""}. Contém {r.vendas} vendas, {r.despesas} despesas, {r.produtos} produtos, {r.receber} contas a receber, {r.pagar} contas a pagar, {r.contas} contas e {r.emprestimos} empréstimos.</p>
        <p className="mt-2 text-sm font-medium text-destructive">Tudo que foi lançado depois desse backup será substituído, inclusive nos outros aparelhos.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => void restaurar()} disabled={restaurando} className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50">{restaurando ? "Restaurando…" : "Sim, restaurar"}</button>
          <button onClick={() => setPendente(null)} disabled={restaurando} className="rounded-lg border border-input px-4 py-2 text-sm font-semibold hover:bg-muted">Cancelar</button>
        </div>
      </div>}
      <Card title="Cópias automáticas neste aparelho">
        <p className="mb-3 text-sm text-muted-foreground"><ShieldCheck size={15} className="mr-1 inline text-primary" />Todo dia em que você abre o painel, uma cópia é guardada neste navegador. Ficam as últimas 14.</p>
        {copias === null ? <p className="text-sm text-muted-foreground">Carregando…</p> : !copias.length ? <p className="text-sm text-muted-foreground">Nenhuma cópia ainda. A primeira é feita hoje.</p> :
          <ul className="divide-y divide-border">{copias.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span><Archive size={14} className="mr-2 inline text-muted-foreground" />{quando(c.criadoEm)}{c.id.includes("antes-de-restaurar") ? " · antes de uma restauração" : ""} <span className="text-xs text-muted-foreground">({tamanho(c.tamanho)})</span></span>
              <span className="flex gap-3">
                <button onClick={() => baixarArquivo(new Blob([JSON.stringify(c.backup)], { type: "application/json" }), `backup-gastos-lucros-${c.criadoEm.slice(0, 10)}.json`)} className="text-xs font-semibold text-primary hover:underline">Baixar</button>
                <button onClick={() => setPendente({ backup: c.backup, origem: "cópia automática" })} className="text-xs font-semibold text-muted-foreground hover:text-foreground">Restaurar</button>
              </span>
            </li>))}</ul>}
        <p className="mt-3 text-xs text-muted-foreground">Essas cópias ficam só neste navegador. Para ter uma cópia fora daqui, use "Baixar backup" de vez em quando.</p>
      </Card>
    </div>
  );
}

function ExportarSecao({ planilhas }: { planilhas: () => Planilha[] }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState(0);
  const lista = planilhas();
  const data = new Date().toISOString().slice(0, 10);
  async function excel() {
    setGerando(true); setErro("");
    try { baixarArquivo(await paraXLSX(planilhas()), `gastos-e-lucros-${data}.xlsx`); avisar("sucesso", "Excel gerado", "O arquivo foi baixado."); }
    catch { setErro("Não foi possível gerar o Excel. Tente de novo."); }
    setGerando(false);
  }
  const p = lista[aba];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Excel com tudo">
        <p className="mb-4 text-sm text-muted-foreground">Um arquivo .xlsx com uma aba para cada parte do painel ({lista.length} abas): {lista.map((x) => x.nome.toLowerCase()).join(", ")}.</p>
        <button onClick={() => void excel()} disabled={gerando} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"><FileSpreadsheet size={16} />{gerando ? "Gerando…" : "Baixar Excel"}</button>
        {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
      </Card>
      <Card title="Uma planilha em CSV">
        <p className="mb-4 text-sm text-muted-foreground">CSV abre no Excel, Google Planilhas e no sistema do contador.</p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Planilha" value={aba} onChange={(e) => setAba(Number(e.target.value))} className={`${inp2} sm:w-64`}>{lista.map((x, i) => <option key={x.nome} value={i}>{x.nome} ({x.linhas.length})</option>)}</select>
          <button disabled={!p} onClick={() => { if (p) { baixarArquivo(new Blob([paraCSV(p)], { type: "text/csv;charset=utf-8" }), `${p.nome.toLowerCase().replace(/\s+/g, "-")}-${data}.csv`); avisar("sucesso", "CSV gerado", p.nome); } }} className="inline-flex items-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-semibold hover:bg-muted"><Download size={16} />Baixar CSV</button>
        </div>
      </Card>
    </div>
  );
}

function LixeiraSecao({ itens, onRestaurar, onExcluirDeVez, onEsvaziar }: { itens: ItemLixeira[]; onRestaurar: (i: ItemLixeira) => void; onExcluirDeVez: (id: string) => void; onEsvaziar: () => void }) {
  const [area, setArea] = useState<Area | "todas">("todas");
  const agora = new Date().toISOString();
  const areas = [...new Set(itens.map((i) => i.area))];
  const lista = itens.filter((i) => area === "todas" || i.area === area);
  return (
    <Card title="Lixeira">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">O que é excluído fica aqui por 30 dias e pode ser restaurado. Depois disso, é apagado de vez.</p>
        <div className="flex gap-2">
          <select aria-label="Filtrar lixeira" value={area} onChange={(e) => setArea(e.target.value as Area | "todas")} className="rounded-lg border border-input bg-background px-2 py-1 text-sm"><option value="todas">Tudo</option>{areas.map((a) => <option key={a} value={a}>{NOME_AREA[a]}</option>)}</select>
          {itens.length > 0 && <button onClick={() => { if (confirm(`Apagar de vez os ${itens.length} itens da lixeira? Não dá para desfazer.`)) { onEsvaziar(); avisar("info", "Lixeira esvaziada"); } }} className="rounded-lg border border-destructive/40 px-3 py-1 text-sm text-destructive hover:bg-destructive/10">Esvaziar</button>}
        </div>
      </div>
      <ul className="divide-y divide-border">{lista.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div className="min-w-0"><p className="font-medium">{i.descricao}</p><p className="text-xs text-muted-foreground">{NOME_AREA[i.area]} · excluído em {quando(i.excluidoEm)}{i.usuario ? ` por ${i.usuario}` : ""} · some em {diasRestantes(i, agora)} dia(s)</p></div>
          <div className="flex items-center gap-3">
            {i.valor !== undefined && <span className="font-semibold">{brl(i.valor)}</span>}
            <button onClick={() => onRestaurar(i)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><RotateCcw size={13} />Restaurar</button>
            <button aria-label="Apagar de vez" title="Apagar de vez" onClick={() => { if (confirm("Apagar de vez? Não dá para desfazer.")) { onExcluirDeVez(i.id); avisar("info", "Apagado de vez", i.descricao); } }} className="text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
          </div>
        </li>))}</ul>
      {!lista.length && <p className="py-6 text-center text-sm text-muted-foreground">A lixeira está vazia.</p>}
    </Card>
  );
}

function HistoricoSecao({ itens }: { itens: RegistroHistorico[] }) {
  const [busca, setBusca] = useState("");
  const [area, setArea] = useState<Area | "todas">("todas");
  const [limite, setLimite] = useState(100);
  const areas = [...new Set(itens.map((i) => i.area))];
  const lista = itens.filter((i) => (area === "todas" || i.area === area) && `${i.descricao} ${i.detalhe ?? ""} ${i.usuario}`.toLowerCase().includes(busca.toLowerCase()));
  return (
    <Card title="Histórico de alterações">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input placeholder="Buscar no histórico…" value={busca} onChange={(e) => setBusca(e.target.value)} className={inp2} />
        <select aria-label="Filtrar histórico" value={area} onChange={(e) => setArea(e.target.value as Area | "todas")} className={`${inp2} sm:w-52`}><option value="todas">Todas as áreas</option>{areas.map((a) => <option key={a} value={a}>{NOME_AREA[a]}</option>)}</select>
      </div>
      <ul className="divide-y divide-border">{lista.slice(0, limite).map((h) => { const [rot, tom] = ACAO[h.acao]; return (
        <li key={h.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
          <div className="min-w-0"><p><span className={`font-semibold ${tom}`}>{rot}</span> · {NOME_AREA[h.area].toLowerCase()} <span className="font-medium">{h.descricao}</span></p>
            {h.detalhe && <p className="text-xs text-muted-foreground">{h.detalhe}</p>}
            <p className="text-xs text-muted-foreground">{quando(h.quando)}{h.usuario ? ` · ${h.usuario}` : ""}</p></div>
          {h.valor !== undefined && <span className="shrink-0 text-muted-foreground">{brl(h.valor)}</span>}
        </li>); })}</ul>
      {!lista.length && <p className="py-6 text-center text-sm text-muted-foreground">{itens.length ? "Nada encontrado." : "As alterações feitas a partir de agora aparecem aqui."}</p>}
      {lista.length > limite && <button onClick={() => setLimite((l) => l + 200)} className="mt-3 w-full rounded-lg border border-input py-2 text-sm hover:bg-muted">Mostrar mais ({lista.length - limite} restantes)</button>}
      <p className="mt-3 text-xs text-muted-foreground">Guarda as últimas 3.000 alterações. Ajustes automáticos, como a baixa de estoque de pedidos entregues, também aparecem.</p>
    </Card>
  );
}
