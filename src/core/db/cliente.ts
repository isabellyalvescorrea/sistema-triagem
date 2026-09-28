import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliente Supabase com a chave de serviço (ignora RLS). Só existe no servidor e no worker:
 * o navegador nunca fala com o banco (CLAUDE.md, seção 5).
 *
 * SUPABASE_SERVICE_ROLE_KEY aceita a chave legada `service_role` (JWT) ou a nova chave secreta
 * (`sb_secret_...`) do painel do Supabase.
 */

export type ClienteBanco = SupabaseClient;

export type AmbienteBanco =
  | { configurado: true; url: string; chave: string }
  | { configurado: false; faltando: string[] };

export function lerAmbienteBanco(env: NodeJS.ProcessEnv = process.env): AmbienteBanco {
  const url = env.SUPABASE_URL?.trim() ?? '';
  const chave = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  const faltando: string[] = [];

  if (!/^https:\/\/\S+$/.test(url)) faltando.push('SUPABASE_URL');
  if (!chave) faltando.push('SUPABASE_SERVICE_ROLE_KEY');

  return faltando.length > 0 ? { configurado: false, faltando } : { configurado: true, url, chave };
}

export function criarClienteBanco(env: NodeJS.ProcessEnv = process.env): ClienteBanco {
  const ambiente = lerAmbienteBanco(env);
  if (!ambiente.configurado) {
    throw new Error(`Banco não configurado: defina ${ambiente.faltando.join(' e ')}.`);
  }

  return createClient(ambiente.url, ambiente.chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'X-Client-Info': 'radar-de-freelas' } },
  });
}

let clienteCompartilhado: ClienteBanco | undefined;

/** Um cliente por processo (instância da Vercel ou execução do worker). */
export function obterClienteBanco(): ClienteBanco {
  clienteCompartilhado ??= criarClienteBanco();
  return clienteCompartilhado;
}

/** Erro de banco com contexto, para os logs dizerem onde falhou (CLAUDE.md, seção 16). */
export class ErroBanco extends Error {
  constructor(etapa: string, causa: { message: string; code?: string } | null) {
    super(`[banco] ${etapa}: ${causa?.message ?? 'erro desconhecido'}${causa?.code ? ` (${causa.code})` : ''}`);
    this.name = 'ErroBanco';
  }
}
