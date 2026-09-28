/**
 * Montagem de lotes (CLAUDE.md, seção 6, etapa 6): análise sempre em lote, de 20 a 25 projetos por
 * requisição. A ordem de entrada é preservada: quem chega primeiro (pendentes antigos) vai no primeiro lote.
 */
export function montarLotes<T>(itens: readonly T[], tamanho: number): T[][] {
  if (!Number.isInteger(tamanho) || tamanho < 1) {
    throw new Error(`Tamanho de lote inválido: ${tamanho}`);
  }
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) {
    lotes.push(itens.slice(i, i + tamanho));
  }
  return lotes;
}
