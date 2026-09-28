import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Sessão do painel (CLAUDE.md, seção 11): token assinado com HMAC-SHA256, guardado em cookie
 * httpOnly + secure + sameSite=strict, válido por 30 dias.
 *
 * Formato do token: `<payload em base64url>.<assinatura em base64url>`.
 * O payload carrega uma impressão do PIN_HASH: trocar o PIN invalida todas as sessões abertas.
 * Trocar o SESSION_SECRET também.
 */

export const VALIDADE_SESSAO_SEGUNDOS = 30 * 24 * 60 * 60;

const VERSAO_TOKEN = 1;

interface PayloadSessao {
  v: number;
  /** Emitido em (segundos desde a época). */
  iat: number;
  /** Expira em (segundos desde a época). */
  exp: number;
  /** Impressão do PIN_HASH vigente quando a sessão foi criada. */
  pin: string;
}

export interface SegredosSessao {
  sessionSecret: string;
  pinHash: string;
}

function impressaoPin(pinHash: string): string {
  return createHash("sha256").update(pinHash).digest("base64url").slice(0, 16);
}

function assinar(conteudo: string, sessionSecret: string): string {
  return createHmac("sha256", sessionSecret).update(conteudo).digest("base64url");
}

function assinaturasIguais(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
}

function ehPayloadSessao(valor: unknown): valor is PayloadSessao {
  if (typeof valor !== "object" || valor === null) return false;
  const payload = valor as Record<string, unknown>;
  return (
    payload.v === VERSAO_TOKEN &&
    Number.isInteger(payload.iat) &&
    Number.isInteger(payload.exp) &&
    typeof payload.pin === "string"
  );
}

export function criarTokenSessao(segredos: SegredosSessao, agora: Date = new Date()): string {
  const emitidoEm = Math.floor(agora.getTime() / 1000);
  const payload: PayloadSessao = {
    v: VERSAO_TOKEN,
    iat: emitidoEm,
    exp: emitidoEm + VALIDADE_SESSAO_SEGUNDOS,
    pin: impressaoPin(segredos.pinHash),
  };
  const conteudo = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${conteudo}.${assinar(conteudo, segredos.sessionSecret)}`;
}

/** Confere assinatura, validade e PIN vigente. Qualquer problema resulta em `false`, nunca em exceção. */
export function tokenSessaoValido(
  token: string | undefined,
  segredos: SegredosSessao,
  agora: Date = new Date(),
): boolean {
  if (!token) return false;

  const partes = token.split(".");
  if (partes.length !== 2) return false;
  const [conteudo, assinatura] = partes;

  if (!assinaturasIguais(assinatura, assinar(conteudo, segredos.sessionSecret))) {
    return false;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(conteudo, "base64url").toString("utf8"));
  } catch {
    return false;
  }

  if (!ehPayloadSessao(payload)) return false;

  const agoraSegundos = Math.floor(agora.getTime() / 1000);
  return (
    payload.exp > agoraSegundos &&
    payload.iat <= agoraSegundos + 60 && // tolera 1 min de relógio adiantado
    payload.pin === impressaoPin(segredos.pinHash)
  );
}

/**
 * Nome do cookie. Em produção usa o prefixo `__Host-`, que obriga o navegador a exigir HTTPS,
 * path "/" e nenhum domínio (o cookie não vaza para subdomínios).
 */
export function nomeCookieSessao(producao: boolean): string {
  return producao ? "__Host-radar-sessao" : "radar-sessao";
}

export function opcoesCookieSessao(producao: boolean) {
  return {
    httpOnly: true,
    // Em `next dev` (http://localhost) o Safari recusa cookies `secure`; em produção é sempre HTTPS.
    secure: producao,
    sameSite: "strict" as const,
    path: "/",
    maxAge: VALIDADE_SESSAO_SEGUNDOS,
  };
}
