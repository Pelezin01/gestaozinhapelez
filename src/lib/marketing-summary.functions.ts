import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ResumoInput = {
  periodo: string;
  produtos: { produto: string; faturamento: number; anuncios: number; operacao: number; lucro: number; margem: number }[];
  dias: { data: string; produto: string; faturamento: number; anuncios: number; operacao: number; resultado: number }[];
  semanaAnterior: { faturamento: number; anuncios: number; operacao: number };
};

const INSTRUCTIONS = `Você é um analista financeiro de uma empresa de marketing digital. Escreva em português do Brasil um resumo semanal curto e direto, em markdown simples, com estas seções:
## Visão geral (2-3 frases com faturamento, lucro/prejuízo e ROAS)
## Melhores margens (produtos com melhor margem e por quê)
## Dias no prejuízo (liste data, produto e valor; se não houver, diga isso)
## Mudanças nos gastos (compare anúncios e operação com a semana anterior, em % e R$)
## Recomendações (2-3 ações práticas)
Use apenas os dados fornecidos, valores em R$. Não invente números.`;

export const gerarResumoSemanal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: ResumoInput) => {
    if (!d || !Array.isArray(d.dias) || d.dias.length > 500) throw new Error("Dados inválidos");
    return d;
  })
  .handler(async ({ data }) => {
    const { generateTextViaGateway } = await import("./ai-gateway.server");
    try {
      const texto = await generateTextViaGateway(INSTRUCTIONS, `Dados da semana (JSON):\n${JSON.stringify(data)}`);
      if (!texto.trim()) return { texto: "", erro: "A IA não retornou um resumo. Tente novamente mais tarde." };
      return { texto, erro: "" };
    } catch (e) {
      const status = (e as { statusCode?: number; status?: number }).statusCode ?? (e as { status?: number }).status;
      console.error("resumo semanal", status, e);
      const erro = status === 402 ? "Créditos de IA esgotados. Adicione créditos em Configurações → Planos e créditos."
        : status === 429 ? "Muitas solicitações. Aguarde um minuto e tente de novo."
        : status === 403 ? "Acesso à IA bloqueado para este espaço de trabalho."
        : "Não foi possível gerar o resumo agora.";
      return { texto: "", erro };
    }
  });
