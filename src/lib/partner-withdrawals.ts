export const PRO_LABORE = "pro labore";

export type Despesa = {
  id: string;
  data: string;
  descricao: string;
  tipo: string;
  valor: number;
  conta?: string | undefined;
  forma?: string | undefined;
};

export function criarRetirada(dados: { id: string; data: string; socio: string; valor: number; conta: string }): Despesa {
  if (!dados.socio.trim() || !dados.conta || !dados.data || !Number.isFinite(dados.valor) || dados.valor <= 0) {
    throw new Error("Informe o sócio, a conta, a data e um valor maior que zero.");
  }
  return { id: dados.id, data: dados.data, descricao: `${PRO_LABORE} · ${dados.socio.trim()}`, tipo: PRO_LABORE, valor: dados.valor, conta: dados.conta };
}

export function movimentoDespesa(despesa: Despesa, conta: string) {
  return { id: "d" + despesa.id, conta, data: despesa.data, nome: despesa.descricao, valor: -despesa.valor };
}