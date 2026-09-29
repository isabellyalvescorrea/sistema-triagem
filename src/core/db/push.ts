import { z } from 'zod';
import type { InscricaoPush, RepositorioInscricoes } from '../push/envio';
import { ErroBanco, type ClienteBanco } from './cliente';

/** Inscrições Web Push (tabela `push_inscricoes`): uma por aparelho/navegador. */

const linhaSchema = z.object({ endpoint: z.string(), p256dh: z.string(), auth: z.string() });

export async function salvarInscricao(db: ClienteBanco, inscricao: InscricaoPush): Promise<void> {
  const { error } = await db.from('push_inscricoes').upsert(
    { endpoint: inscricao.endpoint, p256dh: inscricao.keys.p256dh, auth: inscricao.keys.auth },
    { onConflict: 'endpoint' },
  );
  if (error) throw new ErroBanco('salvar inscrição de push', error);
}

export async function removerInscricao(db: ClienteBanco, endpoint: string): Promise<void> {
  const { error } = await db.from('push_inscricoes').delete().eq('endpoint', endpoint);
  if (error) throw new ErroBanco('remover inscrição de push', error);
}

export async function listarInscricoes(db: ClienteBanco): Promise<InscricaoPush[]> {
  const { data, error } = await db.from('push_inscricoes').select('endpoint, p256dh, auth');
  if (error) throw new ErroBanco('listar inscrições de push', error);
  return z
    .array(linhaSchema)
    .parse(data ?? [])
    .map((linha) => ({ endpoint: linha.endpoint, keys: { p256dh: linha.p256dh, auth: linha.auth } }));
}

export async function contarInscricoes(db: ClienteBanco): Promise<number> {
  const { count, error } = await db.from('push_inscricoes').select('endpoint', { count: 'exact', head: true });
  if (error) throw new ErroBanco('contar inscrições de push', error);
  return count ?? 0;
}

export async function inscricaoExiste(db: ClienteBanco, endpoint: string): Promise<boolean> {
  const { data, error } = await db.from('push_inscricoes').select('endpoint').eq('endpoint', endpoint).maybeSingle();
  if (error) throw new ErroBanco('conferir inscrição de push', error);
  return data !== null;
}

export function criarRepositorioInscricoes(db: ClienteBanco): RepositorioInscricoes {
  return {
    listar: () => listarInscricoes(db),
    remover: (endpoint) => removerInscricao(db, endpoint),
  };
}
