/**
 * Cliente HTTP da coleta (CLAUDE.md, regra 3): só leitura de páginas públicas, User-Agent honesto
 * e intervalo aleatório de 2 a 5 segundos entre requisições. Nunca envia cookies de login.
 */

export const USER_AGENT =
  'RadarDeFreelas/1.0 (ferramenta pessoal de triagem; somente leitura de páginas públicas; no máximo 1 varredura por hora)';

export interface ContextoRequisicao {
  fonte: string;
  etapa: string;
}

export class ErroColeta extends Error {
  readonly status?: number;

  constructor(mensagem: string, contexto: ContextoRequisicao & { url: string; status?: number }) {
    super(`[${contexto.fonte}] ${contexto.etapa}: ${mensagem} (${contexto.url})`);
    this.name = 'ErroColeta';
    this.status = contexto.status;
  }
}

export interface ClienteHttp {
  obterHtml(url: string, contexto: ContextoRequisicao): Promise<string>;
}

export interface OpcoesClienteHttp {
  fetch?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  agora?: () => number;
  aleatorio?: () => number;
  intervaloMinMs?: number;
  intervaloMaxMs?: number;
  timeoutMs?: number;
}

const esperarReal = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

/** Novas tentativas só para falhas passageiras do servidor; 429 e 4xx nunca são repetidos. */
function deveTentarDeNovo(status: number | undefined): boolean {
  return status === undefined || status >= 500;
}

export function criarClienteHttp(opcoes: OpcoesClienteHttp = {}): ClienteHttp {
  const {
    fetch: fetchHttp = globalThis.fetch,
    esperar = esperarReal,
    agora = Date.now,
    aleatorio = Math.random,
    intervaloMinMs = 2000,
    intervaloMaxMs = 5000,
    timeoutMs = 20_000,
  } = opcoes;

  let ultimaRequisicaoEm: number | null = null;

  async function respeitarIntervalo() {
    if (ultimaRequisicaoEm === null) return;
    const intervalo = intervaloMinMs + aleatorio() * (intervaloMaxMs - intervaloMinMs);
    const restante = ultimaRequisicaoEm + intervalo - agora();
    if (restante > 0) await esperar(restante);
  }

  async function tentar(url: string, contexto: ContextoRequisicao): Promise<string> {
    await respeitarIntervalo();
    ultimaRequisicaoEm = agora();

    let resposta: Response;
    try {
      resposta = await fetchHttp(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      throw new ErroColeta(`falha de rede: ${motivo}`, { ...contexto, url });
    }

    if (!resposta.ok) {
      throw new ErroColeta(`HTTP ${resposta.status}`, { ...contexto, url, status: resposta.status });
    }
    return resposta.text();
  }

  return {
    async obterHtml(url, contexto) {
      try {
        return await tentar(url, contexto);
      } catch (erro) {
        if (erro instanceof ErroColeta && deveTentarDeNovo(erro.status)) {
          return tentar(url, { ...contexto, etapa: `${contexto.etapa} (2ª tentativa)` });
        }
        throw erro;
      }
    },
  };
}
