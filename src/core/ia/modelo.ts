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

export interface ModeloIA {
  readonly nome: string;
  /** Devolve o texto JSON gerado pelo modelo. */
  gerarJson(pedido: PedidoJson): Promise<string>;
  /** Devolve texto livre (usado para rascunhos de proposta). */
  gerarTexto(pedido: Omit<PedidoJson, 'schemaJson'>): Promise<string>;
}

/** O Gemini recusou por cota (HTTP 429): o resto fica pendente para a próxima varredura. */
export class ErroCotaIA extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroCotaIA';
  }
}

export class ErroModeloIA extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroModeloIA';
  }
}

export type AmbienteIA = { configurado: true; chave: string; modelo: string } | { configurado: false; faltando: string[] };

export function lerAmbienteIA(env: NodeJS.ProcessEnv = process.env): AmbienteIA {
  const chave = env.GEMINI_API_KEY?.trim() ?? '';
  const modelo = env.GEMINI_MODEL?.trim() ?? '';
  const faltando = [!chave && 'GEMINI_API_KEY', !modelo && 'GEMINI_MODEL'].filter((item): item is string => Boolean(item));
  return faltando.length > 0 ? { configurado: false, faltando } : { configurado: true, chave, modelo };
}

function traduzirErro(erro: unknown): Error {
  if (erro instanceof ApiError) {
    if (erro.status === 429) return new ErroCotaIA(`Gemini recusou por cota (429): ${erro.message}`);
    return new ErroModeloIA(`Gemini respondeu HTTP ${erro.status}: ${erro.message}`);
  }
  return new ErroModeloIA(`falha ao chamar o Gemini: ${erro instanceof Error ? erro.message : String(erro)}`);
}

export function criarModeloGemini(env: NodeJS.ProcessEnv = process.env): ModeloIA {
  const ambiente = lerAmbienteIA(env);
  if (!ambiente.configurado) {
    throw new Error(`IA não configurada: defina ${ambiente.faltando.join(' e ')}.`);
  }
  const { chave, modelo } = ambiente;
  const cliente = new GoogleGenAI({ apiKey: chave });

  async function gerar(pedido: Omit<PedidoJson, 'schemaJson'>, schemaJson?: unknown): Promise<string> {
    try {
      const resposta = await cliente.models.generateContent({
        model: modelo,
        contents: pedido.usuario,
        config: {
          systemInstruction: pedido.sistema,
          temperature: 0.2,
          ...(schemaJson ? { responseMimeType: 'application/json', responseJsonSchema: schemaJson } : {}),
        },
      });
      const texto = resposta.text;
      if (!texto) throw new ErroModeloIA('o Gemini devolveu uma resposta vazia');
      return texto;
    } catch (erro) {
      if (erro instanceof ErroModeloIA) throw erro;
      throw traduzirErro(erro);
    }
  }

  return {
    nome: modelo,
    gerarJson: (pedido) => gerar(pedido, pedido.schemaJson),
    gerarTexto: (pedido) => gerar(pedido),
  };
}
