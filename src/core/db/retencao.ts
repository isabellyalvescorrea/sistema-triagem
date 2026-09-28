import { z } from 'zod';
import { ErroBanco, type ClienteBanco } from './cliente';

/**
 * Retenção (CLAUDE.md, seção 5): apaga oportunidades com mais de 60 dias, exceto `proposta_enviada`,
 * e limpa tentativas de acesso e contadores de IA antigos. O pipeline chama ao fim de cada varredura.
 * Devolve quantas oportunidades foram apagadas.
 */
export async function aplicarRetencao(db: ClienteBanco): Promise<number> {
  const { data, error } = await db.rpc('aplicar_retencao');
  if (error) throw new ErroBanco('aplicar retenção', error);
  return z.number().int().nonnegative().parse(data);
}
