import { z } from 'zod';

/**
 * Configurações editáveis no painel (CLAUDE.md, seção 9).
 * Ficam numa linha única (jsonb) da tabela `configuracoes`. A leitura do banco entra na fase 3;
 * este módulo define o formato, os valores iniciais e a validação.
 */

export const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as const;
export type DiaSemana = (typeof DIAS_SEMANA)[number];

const horaMinuto = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:MM (00:00 a 23:59).');

export const janelaHorariaSchema = z
  .object({
    inicio: horaMinuto,
    fim: horaMinuto,
  })
  .refine(({ inicio, fim }) => inicio < fim, {
    message: 'O início da janela precisa ser anterior ao fim.',
    path: ['fim'],
  });

export type JanelaHoraria = z.infer<typeof janelaHorariaSchema>;

export const configuracoesSchema = z.object({
  diasVarredura: z
    .array(z.enum(DIAS_SEMANA))
    .min(1, 'Escolha pelo menos um dia.')
    .transform((dias) => DIAS_SEMANA.filter((dia) => dias.includes(dia))),
  janelaHoraria: janelaHorariaSchema,
  idadeMaxHoras: z.number().int().min(1).max(168),
  maxPropostas: z.number().int().min(0).max(500),
  notaMinimaNotificacao: z.number().int().min(0).max(100),
  orcamentoReferencia: z.number().min(0),
  /**
   * Teto diário de requisições ao Gemini. Valor conservador (40): a cota gratuita só aparece no
   * AI Studio da conta. Ao confirmar o RPD do modelo, use no máximo 80% dele. Um 429 do Gemini
   * também interrompe a análise com segurança (os pendentes esperam a próxima varredura).
   */
  limiteDiarioIA: z.number().int().min(1),
  tamanhoLote: z.number().int().min(1).max(25),
  cooldownManualMin: z.number().int().min(0).max(240),
});

export type Configuracoes = z.infer<typeof configuracoesSchema>;

export const CONFIGURACOES_PADRAO: Configuracoes = {
  diasVarredura: ['seg', 'ter', 'qua', 'qui', 'sex'],
  janelaHoraria: { inicio: '08:00', fim: '22:00' },
  idadeMaxHoras: 24,
  maxPropostas: 20,
  notaMinimaNotificacao: 70,
  orcamentoReferencia: 250,
  limiteDiarioIA: 40,
  tamanhoLote: 20,
  cooldownManualMin: 10,
};

/**
 * Valida as configurações vindas do banco, completando chaves ausentes com os valores padrão.
 * Lança erro com a lista de campos inválidos, para nunca rodar o pipeline com regra corrompida.
 */
export function lerConfiguracoes(bruto: unknown): Configuracoes {
  const parcial = typeof bruto === 'object' && bruto !== null ? bruto : {};
  const resultado = configuracoesSchema.safeParse({ ...CONFIGURACOES_PADRAO, ...parcial });

  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configurações inválidas: ${problemas}`);
  }

  return resultado.data;
}
