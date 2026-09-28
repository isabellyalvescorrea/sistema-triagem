import { z } from 'zod';
import type { AnaliseIA } from '../tipos';

/**
 * Formato da resposta da IA (CLAUDE.md, seção 4, AnaliseIA).
 * O JSON schema vai para o Gemini (saída estruturada) e o zod confere o que voltou.
 */

export const analiseIASchema = z.object({
  idExterno: z.string().min(1),
  veredito: z.enum(['encaixa', 'talvez', 'nao_encaixa']),
  nota: z.number().min(0).max(100).transform((nota) => Math.round(nota)),
  motivo: z.string().trim().min(3).max(400),
  escopoResumido: z.string().trim().min(3).max(300),
  complexidade: z.enum(['simples', 'media', 'alta']),
  casePortfolio: z.string().trim().min(1).nullable(),
  alertas: z.array(z.string().trim().min(2).max(120)).max(8),
}) satisfies z.ZodType<AnaliseIA, unknown>;

export const SCHEMA_JSON_RESPOSTA = {
  type: 'object',
  properties: {
    analises: {
      type: 'array',
      description: 'Uma análise para cada projeto recebido, na mesma ordem.',
      items: {
        type: 'object',
        properties: {
          idExterno: { type: 'string', description: 'O campo "id" do projeto, copiado exatamente.' },
          veredito: { type: 'string', enum: ['encaixa', 'talvez', 'nao_encaixa'] },
          nota: { type: 'integer', minimum: 0, maximum: 100 },
          motivo: { type: 'string', description: 'Uma frase, em português, explicando o veredito e a nota.' },
          escopoResumido: { type: 'string', description: 'O que o cliente quer, em até 20 palavras.' },
          complexidade: { type: 'string', enum: ['simples', 'media', 'alta'] },
          casePortfolio: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
            description: 'Slug do case mais parecido do portfólio, ou null.',
          },
          alertas: { type: 'array', items: { type: 'string' }, maxItems: 8 },
        },
        required: ['idExterno', 'veredito', 'nota', 'motivo', 'escopoResumido', 'complexidade', 'casePortfolio', 'alertas'],
        propertyOrdering: ['idExterno', 'veredito', 'nota', 'motivo', 'escopoResumido', 'complexidade', 'casePortfolio', 'alertas'],
      },
    },
  },
  required: ['analises'],
} as const;

export interface ResultadoValidacao {
  validas: Map<string, AnaliseIA>;
  /** Ids do lote que não voltaram, voltaram repetidos ou vieram inválidos. */
  invalidos: string[];
}

/**
 * Confere a resposta do modelo contra os ids enviados. Aceita o objeto { analises: [...] }
 * ou a lista direta. Itens com id desconhecido são ignorados; os que faltarem voltam como inválidos.
 */
export function validarResposta(texto: string, idsEnviados: string[]): ResultadoValidacao {
  const esperados = new Set(idsEnviados);
  const validas = new Map<string, AnaliseIA>();

  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { validas, invalidos: [...idsEnviados] };
  }

  const lista = Array.isArray(bruto)
    ? bruto
    : typeof bruto === 'object' && bruto !== null && Array.isArray((bruto as { analises?: unknown }).analises)
      ? (bruto as { analises: unknown[] }).analises
      : [];

  const repetidos = new Set<string>();
  for (const item of lista) {
    const resultado = analiseIASchema.safeParse(item);
    if (!resultado.success) continue;
    const { idExterno } = resultado.data;
    if (!esperados.has(idExterno)) continue;
    if (validas.has(idExterno)) repetidos.add(idExterno);
    validas.set(idExterno, resultado.data);
  }

  // Resposta dupla e diferente para o mesmo projeto não é confiável: reenvia.
  for (const id of repetidos) validas.delete(id);

  return { validas, invalidos: idsEnviados.filter((id) => !validas.has(id)) };
}
