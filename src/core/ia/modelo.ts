import { ApiError, GoogleGenAI } from '@google/genai';

/**
 * Acesso ao modelo de IA. O pipeline só conhece a interface `ModeloIA`; a implementação real usa
 * o SDK oficial do Gemini com saída estruturada (CLAUDE.md, seção 2). O nome do modelo vem de
 * GEMINI_MODEL e nunca é fixo no código.
 */

export interface PedidoJson {
  sistema: string;
  usuario: string;
  schemaJson: unknown;
}

/** Texto gerado e o nome do modelo que respondeu de fato (o principal ou o reserva). */
export interface RespostaModelo {
  texto: string;
  modelo: string;
}

export interface ModeloIA {
  readonly nome: string;
  /** Devolve o JSON gerado pelo modelo. */
  gerarJson(pedido: PedidoJson): Promise<RespostaModelo>;
  /** Devolve texto livre (usado para rascunhos de proposta). */
  gerarTexto(pedido: Omit<PedidoJson, 'schemaJson'>): Promise<RespostaModelo>;
}

/** O Gemini recusou por cota (HTTP 429): o resto fica pendente para a próxima varredura. */
export class ErroCotaIA extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroCotaIA';
  }
}

export class ErroModeloIA extends Error {
  /** Erro passageiro do servidor (5xx ou rede): vale tentar de novo em alguns segundos. */
  readonly passageiro: boolean;

  constructor(mensagem: string, passageiro = false) {
    super(mensagem);
    this.name = 'ErroModeloIA';
    this.passageiro = passageiro;
  }
}

/** Espera antes de cada nova tentativa em erro passageiro (ex.: 503 "high demand"). */
export const ATRASOS_NOVAS_TENTATIVAS_MS = [5_000, 20_000];

const esperarReal = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

/**
 * Repete a chamada em erros passageiros (5xx, rede), com espera crescente.
 * Cota (429) e erros do pedido (4xx) nunca são repetidos.
 */
export async function comNovasTentativas<T>(
  chamada: () => Promise<T>,
  { atrasos = ATRASOS_NOVAS_TENTATIVAS_MS, esperar = esperarReal }: { atrasos?: number[]; esperar?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  for (let tentativa = 0; ; tentativa += 1) {
    try {
      return await chamada();
    } catch (erro) {
      const passageiro = erro instanceof ErroModeloIA && erro.passageiro;
      if (!passageiro || tentativa >= atrasos.length) throw erro;
      await esperar(atrasos[tentativa]);
    }
  }
}

export type AmbienteIA =
  | { configurado: true; chave: string; modelo: string; reserva?: string }
  | { configurado: false; faltando: string[] };

export function lerAmbienteIA(env: NodeJS.ProcessEnv = process.env): AmbienteIA {
  const chave = env.GEMINI_API_KEY?.trim() ?? '';
  const modelo = env.GEMINI_MODEL?.trim() ?? '';
  const faltando = [!chave && 'GEMINI_API_KEY', !modelo && 'GEMINI_MODEL'].filter((item): item is string => Boolean(item));
  const reserva = env.GEMINI_MODEL_RESERVA?.trim() || undefined;
  if (faltando.length > 0) return { configurado: false, faltando };
  return reserva && reserva !== modelo ? { configurado: true, chave, modelo, reserva } : { configurado: true, chave, modelo };
}

function traduzirErro(erro: unknown): Error {
  if (erro instanceof ApiError) {
    if (erro.status === 429) return new ErroCotaIA(`Gemini recusou por cota (429): ${erro.message}`);
    return new ErroModeloIA(`Gemini respondeu HTTP ${erro.status}: ${erro.message}`, erro.status >= 500);
  }
  return new ErroModeloIA(`falha ao chamar o Gemini: ${erro instanceof Error ? erro.message : String(erro)}`, true);
}

export function criarModeloGemini(env: NodeJS.ProcessEnv = process.env): ModeloIA {
  const ambiente = lerAmbienteIA(env);
  if (!ambiente.configurado) {
    throw new Error(`IA não configurada: defina ${ambiente.faltando.join(' e ')}.`);
  }
  const { chave, modelo, reserva } = ambiente;
  const cliente = new GoogleGenAI({ apiKey: chave });

  /**
   * Tenta o modelo principal (com novas tentativas). Se ele continuar sobrecarregado (5xx),
   * e houver GEMINI_MODEL_RESERVA, tenta o reserva. Cota (429) nunca troca de modelo.
   */
  async function gerar(pedido: Omit<PedidoJson, 'schemaJson'>, schemaJson?: unknown): Promise<RespostaModelo> {
    try {
      return await comNovasTentativas(() => gerarUmaVez(modelo, pedido, schemaJson));
    } catch (erro) {
      if (!reserva || !(erro instanceof ErroModeloIA) || !erro.passageiro) throw erro;
      console.warn(`⚠ [ia] ${modelo} indisponível (${erro.message.slice(0, 80)}…); usando o reserva ${reserva}.`);
      return comNovasTentativas(() => gerarUmaVez(reserva, pedido, schemaJson), { atrasos: [5_000] });
    }
  }

  async function gerarUmaVez(
    nomeModelo: string,
    pedido: Omit<PedidoJson, 'schemaJson'>,
    schemaJson?: unknown,
  ): Promise<RespostaModelo> {
    try {
      const resposta = await cliente.models.generateContent({
        model: nomeModelo,
        contents: pedido.usuario,
        config: {
          systemInstruction: pedido.sistema,
          temperature: 0.2,
          ...(schemaJson ? { responseMimeType: 'application/json', responseJsonSchema: schemaJson } : {}),
        },
      });
      const texto = resposta.text;
      if (!texto) throw new ErroModeloIA('o Gemini devolveu uma resposta vazia');
      return { texto, modelo: resposta.modelVersion || nomeModelo };
    } catch (erro) {
      if (erro instanceof ErroModeloIA) throw erro;
      throw traduzirErro(erro);
    }
  }

  return {
    nome: reserva ? `${modelo} (reserva: ${reserva})` : modelo,
    gerarJson: (pedido) => gerar(pedido, pedido.schemaJson),
    gerarTexto: (pedido) => gerar(pedido),
  };
}
