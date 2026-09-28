import { configuracoesSchema, lerConfiguracoes, type Configuracoes } from '../config';
import { ErroBanco, type ClienteBanco } from './cliente';

/** Lê a linha única de `configuracoes`, completando com os padrões o que faltar. */
export async function carregarConfiguracoes(db: ClienteBanco): Promise<Configuracoes> {
  const { data, error } = await db.from('configuracoes').select('valores').eq('id', true).maybeSingle();
  if (error) throw new ErroBanco('ler configurações', error);
  return lerConfiguracoes(data?.valores ?? null);
}

/** Valida e grava as configurações. Recusa valores inválidos antes de chegar ao banco. */
export async function salvarConfiguracoes(db: ClienteBanco, novas: Configuracoes): Promise<Configuracoes> {
  const valores = configuracoesSchema.parse(novas);
  const { error } = await db
    .from('configuracoes')
    .upsert({ id: true, valores, atualizado_em: new Date().toISOString() });
  if (error) throw new ErroBanco('salvar configurações', error);
  return valores;
}
