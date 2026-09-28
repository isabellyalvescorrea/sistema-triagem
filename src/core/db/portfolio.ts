import { z } from 'zod';
import { ErroBanco, type ClienteBanco } from './cliente';

/** Case do portfólio (CLAUDE.md, seção 8). A IA só o usa como sugestão para a proposta. */
export const casePortfolioSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífens.'),
  nome: z.string().trim().min(1),
  url: z.url({ protocol: /^https$/ }),
  nicho: z.string().trim().min(1),
  tipo: z.string().trim().min(1),
  complexidade: z.enum(['simples', 'media', 'media_alta', 'alta']),
  destaques: z.array(z.string().trim().min(1)),
  ativo: z.boolean(),
});

export type CasePortfolio = z.infer<typeof casePortfolioSchema>;

const COLUNAS = 'slug, nome, url, nicho, tipo, complexidade, destaques, ativo';

export async function listarPortfolio(
  db: ClienteBanco,
  opcoes: { apenasAtivos?: boolean } = {},
): Promise<CasePortfolio[]> {
  let consulta = db.from('portfolio').select(COLUNAS).order('criado_em', { ascending: true });
  if (opcoes.apenasAtivos) consulta = consulta.eq('ativo', true);

  const { data, error } = await consulta;
  if (error) throw new ErroBanco('listar portfólio', error);
  return z.array(casePortfolioSchema).parse(data ?? []);
}

export async function salvarCasePortfolio(db: ClienteBanco, caso: CasePortfolio): Promise<CasePortfolio> {
  const valido = casePortfolioSchema.parse(caso);
  const { error } = await db.from('portfolio').upsert(valido);
  if (error) throw new ErroBanco(`salvar case ${valido.slug}`, error);
  return valido;
}
