import { z } from 'zod';
import { diaEmSaoPaulo } from '../horario';
import { ErroBanco, type ClienteBanco } from './cliente';

/** Contador diário de requisições ao Gemini (CLAUDE.md, seção 6, etapa 7). O dia segue São Paulo. */

export async function lerUsoIA(db: ClienteBanco, instante: Date = new Date()): Promise<number> {
  const { data, error } = await db
    .from('uso_ia')
    .select('requisicoes')
    .eq('dia', diaEmSaoPaulo(instante))
    .maybeSingle();
  if (error) throw new ErroBanco('ler uso de IA', error);
  return z.number().int().nonnegative().parse(data?.requisicoes ?? 0);
}

/** Soma de forma atômica (função `incrementar_uso_ia`) e devolve o total do dia. */
export async function registrarUsoIA(
  db: ClienteBanco,
  quantidade = 1,
  instante: Date = new Date(),
): Promise<number> {
  const { data, error } = await db.rpc('incrementar_uso_ia', {
    p_dia: diaEmSaoPaulo(instante),
    p_quantidade: quantidade,
  });
  if (error) throw new ErroBanco('registrar uso de IA', error);
  return z.number().int().nonnegative().parse(data);
}
