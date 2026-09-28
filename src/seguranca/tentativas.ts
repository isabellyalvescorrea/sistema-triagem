import { createHmac } from "node:crypto";

/**
 * Proteção contra força bruta no PIN (CLAUDE.md, seção 11): após 5 tentativas erradas,
 * o IP fica bloqueado por 15 minutos. O IP nunca é guardado: só um HMAC dele.
 */

export const MAX_TENTATIVAS = 5;
export const BLOQUEIO_MS = 15 * 60 * 1000;
/** Erros mais antigos que isso não contam mais para o bloqueio. */
export const JANELA_TENTATIVAS_MS = 15 * 60 * 1000;

export interface EstadoTentativas {
  tentativas: number;
  bloqueadoAte: Date | null;
  ultimaFalhaEm: Date;
}

export type SituacaoAcesso =
  | { bloqueado: true; bloqueadoAte: Date }
  | { bloqueado: false; tentativasRestantes: number };

export function situacaoAcesso(estado: EstadoTentativas | null, agora: Date): SituacaoAcesso {
  if (estado?.bloqueadoAte && estado.bloqueadoAte > agora) {
    return { bloqueado: true, bloqueadoAte: estado.bloqueadoAte };
  }
  return { bloqueado: false, tentativasRestantes: MAX_TENTATIVAS - tentativasVigentes(estado, agora) };
}

function tentativasVigentes(estado: EstadoTentativas | null, agora: Date): number {
  if (!estado) return 0;
  const bloqueioVencido = estado.bloqueadoAte !== null && estado.bloqueadoAte <= agora;
  const falhaAntiga = agora.getTime() - estado.ultimaFalhaEm.getTime() > JANELA_TENTATIVAS_MS;
  return bloqueioVencido || falhaAntiga ? 0 : estado.tentativas;
}

/** Calcula o novo estado após um PIN errado. */
export function registrarFalha(estado: EstadoTentativas | null, agora: Date): EstadoTentativas {
  const tentativas = tentativasVigentes(estado, agora) + 1;
  return {
    tentativas,
    bloqueadoAte: tentativas >= MAX_TENTATIVAS ? new Date(agora.getTime() + BLOQUEIO_MS) : null,
    ultimaFalhaEm: agora,
  };
}

export function hashIp(ip: string, segredo: string): string {
  return createHmac("sha256", segredo).update(`ip:${ip}`).digest("hex");
}

/** Extrai o IP do cliente dos cabeçalhos definidos pela Vercel. */
export function ipDaRequisicao(cabecalhos: Headers): string {
  const encaminhado = cabecalhos.get("x-forwarded-for")?.split(",")[0]?.trim();
  return cabecalhos.get("x-real-ip")?.trim() || encaminhado || "desconhecido";
}

export interface RepositorioTentativas {
  obter(ipHash: string): Promise<EstadoTentativas | null>;
  salvar(ipHash: string, estado: EstadoTentativas): Promise<void>;
  limpar(ipHash: string): Promise<void>;
}

/**
 * Implementação em memória, usada até a fase 3 (banco). Na Vercel cada instância tem a sua memória,
 * então o bloqueio vale por instância; a fase 3 troca por `tentativas_acesso` no Supabase.
 */
export function criarRepositorioTentativasEmMemoria(): RepositorioTentativas {
  const registros = new Map<string, EstadoTentativas>();
  return {
    async obter(ipHash) {
      return registros.get(ipHash) ?? null;
    },
    async salvar(ipHash, estado) {
      registros.set(ipHash, estado);
    },
    async limpar(ipHash) {
      registros.delete(ipHash);
    },
  };
}
