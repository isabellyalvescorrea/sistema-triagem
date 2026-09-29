import webpush from 'web-push';
import { z } from 'zod';
import type { Registrador } from '../log';
import type { MensagemPush } from './mensagens';

/**
 * Envio Web Push com chaves VAPID (CLAUDE.md, seção 10). Usado pelo worker (varredura) e pelo
 * painel (notificação de teste). Inscrições que o serviço de push dá como mortas (404/410) são
 * removidas de `push_inscricoes`.
 */

export const inscricaoPushSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine((valor) => valor.startsWith('https://'), 'O endpoint precisa ser https.'),
  keys: z.object({
    p256dh: z.string().min(16).max(256),
    auth: z.string().min(8).max(128),
  }),
});

export type InscricaoPush = z.infer<typeof inscricaoPushSchema>;

export interface RepositorioInscricoes {
  listar(): Promise<InscricaoPush[]>;
  remover(endpoint: string): Promise<void>;
}

export interface ResultadoEnvio {
  inscricoes: number;
  entregues: number;
  removidas: number;
  falhas: number;
}

export interface Notificador {
  enviar(mensagem: MensagemPush): Promise<ResultadoEnvio>;
}

export interface ChavesVapid {
  publica: string;
  privada: string;
  assunto: string;
}

export type AmbientePush = { configurado: true; vapid: ChavesVapid } | { configurado: false; faltando: string[] };

/** Base64 URL-safe, sem padding, como o `web-push generate-vapid-keys` entrega. */
const BASE64_URL = /^[A-Za-z0-9_-]+$/;

export function lerAmbientePush(env: NodeJS.ProcessEnv = process.env): AmbientePush {
  const publica = (env.VAPID_PUBLIC_KEY ?? env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();
  const privada = (env.VAPID_PRIVATE_KEY ?? '').trim();
  const assunto = (env.VAPID_SUBJECT ?? '').trim();
  const faltando: string[] = [];

  if (publica.length < 80 || !BASE64_URL.test(publica)) faltando.push('VAPID_PUBLIC_KEY');
  if (privada.length < 40 || !BASE64_URL.test(privada)) faltando.push('VAPID_PRIVATE_KEY');
  if (!/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(assunto)) faltando.push('VAPID_SUBJECT');

  return faltando.length > 0 ? { configurado: false, faltando } : { configurado: true, vapid: { publica, privada, assunto } };
}

/** Por quanto tempo o serviço de push guarda a mensagem se o celular estiver offline. */
export const VALIDADE_PUSH_SEGUNDOS = 6 * 60 * 60;

export type FuncaoEnvioPush = (inscricao: InscricaoPush, corpo: string) => Promise<void>;

/** Erro do serviço de push com o status HTTP (o `web-push` lança `WebPushError`). */
function statusDoErro(erro: unknown): number | undefined {
  if (erro && typeof erro === 'object' && 'statusCode' in erro && typeof erro.statusCode === 'number') {
    return erro.statusCode;
  }
  return undefined;
}

export function inscricaoExpirada(erro: unknown): boolean {
  const status = statusDoErro(erro);
  return status === 404 || status === 410;
}

function envioWebPush(vapid: ChavesVapid): FuncaoEnvioPush {
  return async (inscricao, corpo) => {
    await webpush.sendNotification(inscricao, corpo, {
      vapidDetails: { subject: vapid.assunto, publicKey: vapid.publica, privateKey: vapid.privada },
      TTL: VALIDADE_PUSH_SEGUNDOS,
      urgency: 'high',
      timeout: 15_000,
    });
  };
}

/** Só o domínio do serviço de push aparece nos logs: o endpoint completo identifica o aparelho. */
function servicoDe(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return 'endpoint inválido';
  }
}

export function criarNotificador(opcoes: {
  repositorio: RepositorioInscricoes;
  log: Registrador;
  vapid?: ChavesVapid;
  /** Para testes: substitui o envio real. */
  enviarPush?: FuncaoEnvioPush;
}): Notificador {
  const { repositorio, log } = opcoes;
  const enviarPush = opcoes.enviarPush ?? (opcoes.vapid ? envioWebPush(opcoes.vapid) : undefined);
  if (!enviarPush) throw new Error('Notificador sem chaves VAPID nem função de envio.');

  return {
    async enviar(mensagem) {
      const inscricoes = await repositorio.listar();
      const corpo = JSON.stringify(mensagem);
      const resultado: ResultadoEnvio = { inscricoes: inscricoes.length, entregues: 0, removidas: 0, falhas: 0 };

      await Promise.all(
        inscricoes.map(async (inscricao) => {
          try {
            await enviarPush(inscricao, corpo);
            resultado.entregues += 1;
          } catch (erro) {
            if (inscricaoExpirada(erro)) {
              await repositorio.remover(inscricao.endpoint);
              resultado.removidas += 1;
              log.info(`[push] inscrição expirada removida (${servicoDe(inscricao.endpoint)}).`);
              return;
            }
            resultado.falhas += 1;
            const status = statusDoErro(erro);
            log.erro(
              `[push] falha ao enviar para ${servicoDe(inscricao.endpoint)}` +
                `${status ? ` (HTTP ${status})` : ''}: ${erro instanceof Error ? erro.message : String(erro)}`,
            );
          }
        }),
      );
      return resultado;
    },
  };
}
