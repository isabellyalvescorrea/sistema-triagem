import { z } from 'zod';
import type { OportunidadeBruta } from '../tipos';

/** Fronteira da coleta: tudo que sai de um adapter passa por aqui (CLAUDE.md, seção 2). */
export const oportunidadeBrutaSchema = z
  .object({
    fonte: z.string().min(1),
    idExterno: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
    url: z.url({ protocol: /^https$/ }),
    titulo: z.string().trim().min(1).max(500),
    descricao: z.string(),
    categoria: z.string().min(1).optional(),
    orcamentoTexto: z.string().min(1).optional(),
    orcamentoMin: z.number().nonnegative().optional(),
    orcamentoMax: z.number().nonnegative().optional(),
    publicadoEm: z.date().optional(),
    numPropostas: z.number().int().nonnegative().optional(),
    numInteressados: z.number().int().nonnegative().optional(),
    cliente: z
      .object({
        pagamentoVerificado: z.boolean().optional(),
        avaliacao: z.number().min(0).max(5).optional(),
        numAvaliacoes: z.number().int().nonnegative().optional(),
        projetosPublicados: z.number().int().nonnegative().optional(),
        contratacoes: z.number().int().nonnegative().optional(),
      })
      .optional(),
  })
  .refine((o) => o.orcamentoMin === undefined || o.orcamentoMax === undefined || o.orcamentoMin <= o.orcamentoMax, {
    message: 'orçamento mínimo maior que o máximo',
  }) satisfies z.ZodType<OportunidadeBruta>;
