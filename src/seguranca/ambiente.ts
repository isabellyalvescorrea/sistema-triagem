import { decodificarPinHash } from "./pin";

/**
 * Leitura das variáveis de segurança. Nunca lança: quem chama decide como falhar (sempre fechado).
 */

export const SESSION_SECRET_TAMANHO_MIN = 32;

export type AmbienteSeguranca =
  | { configurado: true; sessionSecret: string; pinHash: string; producao: boolean }
  | { configurado: false; faltando: string[]; producao: boolean };

export function lerAmbienteSeguranca(env: NodeJS.ProcessEnv = process.env): AmbienteSeguranca {
  const producao = env.NODE_ENV === "production";
  const sessionSecret = env.SESSION_SECRET?.trim() ?? "";
  const pinHash = decodificarPinHash(env.PIN_HASH);
  const faltando: string[] = [];

  if (sessionSecret.length < SESSION_SECRET_TAMANHO_MIN) {
    faltando.push(`SESSION_SECRET (mínimo de ${SESSION_SECRET_TAMANHO_MIN} caracteres)`);
  }
  if (!pinHash) {
    faltando.push("PIN_HASH (gere com npm run gerar-hash-pin)");
  }

  if (faltando.length > 0 || !pinHash) {
    return { configurado: false, faltando, producao };
  }

  return { configurado: true, sessionSecret, pinHash, producao };
}
