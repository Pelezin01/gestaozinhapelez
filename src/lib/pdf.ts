/** Monthly report as a PDF file (for a partner or the accountant). Libraries load only when used. */
import { brl, dataBR, mesCurto, mesLongo, pct } from "@/lib/formatar";
import { variacao, type ItemRanking, type LinhaDRE } from "@/lib/relatorios";

export type DadosPDF = {
  mes: string; geradoEm: string; usuario: string;
  dre: LinhaDRE[]; // oldest first, the report month last
  anoAnterior: LinhaDRE | null;
  ranking: ItemRanking[];
  saldos: { nome: string; saldo: number }[];
  pagar: { descricao: string; vencimento: string; valor: number }[];
  receber: { cliente: string; vencimento: string; resta: number }[];
};

const varTxt = (a: number, b: number | undefined) => { if (b === undefined) return "—"; const v = variacao(a, b); return v === null ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`; };

export async function gerarPDF(d: DadosPDF): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const larg = doc.internal.pageSize.getWidth();
  const verde: [number, number, number] = [31, 155, 98];
  let y = 48;
  const fimTabela = () => (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;
  const titulo = (t: string) => {
    if (y > 720) { doc.addPage(); y = 48; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(30); doc.text(t, 40, y); y += 8;
  };
  const tabela = (head: string[], body: (string | number)[][], direita: number[] = []) => {
    autoTable(doc, {
      startY: y, head: [head], body: body.length ? body : [[{ content: "Nada a mostrar", colSpan: head.length }]],
      theme: "grid", styles: { fontSize: 8.5, cellPadding: 4 }, headStyles: { fillColor: verde, textColor: 255 },
      columnStyles: Object.fromEntries(direita.map((i) => [i, { halign: "right" }])), margin: { left: 40, right: 40 },
    });
    y = fimTabela() + 22;
  };

  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(20);
  doc.text("Relatório financeiro", 40, y);
  doc.setFontSize(11); doc.setFont("helvetica", "normal"); doc.setTextColor(90);
  doc.text(mesLongo(d.mes).replace(/^./, (c) => c.toUpperCase()), 40, y + 18);
  doc.setFontSize(8); doc.text(`Gerado em ${d.geradoEm}${d.usuario ? " por " + d.usuario : ""}`, larg - 40, y, { align: "right" });
  y += 44;

  const atual = d.dre[d.dre.length - 1], ant = d.dre[d.dre.length - 2];
  if (atual) {
    titulo("Resultado do mês");
    const linha = (n: string, f: (l: LinhaDRE) => number) => [n, brl(f(atual)), ant ? brl(f(ant)) : "—", varTxt(f(atual), ant ? f(ant) : undefined), d.anoAnterior ? brl(f(d.anoAnterior)) : "—", varTxt(f(atual), d.anoAnterior ? f(d.anoAnterior) : undefined)];
    tabela(["", mesCurto(d.mes), "Mês anterior", "Variação", "Mesmo mês ano passado", "Variação"], [
      linha("Receita", (l) => l.receita), linha("(−) Custo dos produtos", (l) => l.cmv), linha("= Lucro bruto", (l) => l.bruto),
      linha("(−) Despesas", (l) => l.despesas), linha("= Lucro líquido", (l) => l.liquido),
      ...(d.dre.some((l) => l.distribuido) ? [linha("(−) Lucros distribuídos", (l) => l.distribuido), linha("= Lucro retido", (l) => l.retido)] : []),
      ["Margem líquida", atual.margem === null ? "—" : pct(atual.margem), ant?.margem == null ? "—" : pct(ant.margem), "", d.anoAnterior?.margem == null ? "—" : pct(d.anoAnterior.margem), ""],
    ], [1, 2, 3, 4, 5]);
    titulo("Despesas do mês por tipo");
    tabela(["Tipo", "Valor", "% das despesas"], Object.entries(atual.porTipo).sort((a, b) => b[1] - a[1]).map(([t, v]) => [t, brl(v), atual.despesas ? pct(v / atual.despesas) : "—"]), [1, 2]);
  }
  titulo("Evolução mensal (DRE)");
  tabela(["Mês", "Receita", "Custo", "Lucro bruto", "Despesas", "Lucro líquido", "Margem"], d.dre.map((l) => [mesCurto(l.mes), brl(l.receita), brl(l.cmv), brl(l.bruto), brl(l.despesas), brl(l.liquido), l.margem === null ? "—" : pct(l.margem)]), [1, 2, 3, 4, 5, 6]);
  titulo("Produtos que mais deram lucro no mês");
  tabela(["Produto", "Qtd", "Receita", "Lucro", "Margem"], [...d.ranking].sort((a, b) => b.lucro - a.lucro).slice(0, 10).map((p) => [p.produto, Number(p.qtd.toFixed(2)).toLocaleString("pt-BR"), brl(p.receita), brl(p.lucro), p.margem === null ? "—" : pct(p.margem)]), [1, 2, 3, 4]);
  titulo("Saldo das contas hoje");
  tabela(["Conta", "Saldo"], [...d.saldos.map((s) => [s.nome, brl(s.saldo)]), ["Total", brl(d.saldos.reduce((s, x) => s + x.saldo, 0))]], [1]);
  titulo("Contas a pagar em aberto");
  tabela(["Vencimento", "Descrição", "Valor"], d.pagar.map((c) => [dataBR(c.vencimento), c.descricao, brl(c.valor)]), [2]);
  titulo("Contas a receber em aberto");
  tabela(["Vencimento", "Cliente", "Falta receber"], d.receber.map((r) => [dataBR(r.vencimento), r.cliente, brl(r.resta)]), [2]);

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140);
    doc.text(`Gastos & Lucros · página ${i} de ${paginas}`, larg / 2, doc.internal.pageSize.getHeight() - 20, { align: "center" });
  }
  return doc.output("blob");
}
