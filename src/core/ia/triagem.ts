import type { Registrador } from '../log';
import type { AnaliseIA, OportunidadeBruta } from '../tipos';
import { ajustarAnalise, type RegrasAjuste } from './ajustes';
import { montarLotes } from './lotes';
import { ErroCotaIA, type ModeloIA } from './modelo';
import { montarPromptUsuario, type ItemTriagem } from './prompt';
import { SCHEMA_JSON_RESPOSTA, validarResposta } from './schema';

/**
 * Análise em lote com controle de cota (CLAUDE.md, seção 6, etapas 6 e 7):
 * - antes de cada requisição, confere o contador do dia contra `limiteDiarioIA`;
 * - valida a resposta com zod e reenvia só os itens inválidos, uma única vez;
 * - se o limite estourar ou o Gemini responder 429, para: o resto continua `pendente_analise`
 *   e entra primeiro na próxima varredura.
 */

export interface ContadorUsoIA {
  usoHoje(): Promise<number>;
  /** Soma ao contador do dia e devolve o total. */
  registrar(quantidade: number): Promise<number>;
}

export interface PendenteParaAnalise {
  /** Id da oportunidade no banco. */
  id: string;
  oportunidade: OportunidadeBruta;
}

export type MotivoParada = 'limite_diario' | 'cota_gemini' | 'erro_modelo';

export interface AnaliseComOrigem {
  id: string;
  analise: AnaliseIA;
  /** Modelo que fez a análise (principal ou reserva). */
  modelo: string;
}

export interface ResultadoTriagem {
  analises: AnaliseComOrigem[];
  naoAnalisados: number;
  requisicoes: number;
  parada?: { motivo: MotivoParada; detalhe: string };
}

export interface EntradaTriagem {
  pendentes: PendenteParaAnalise[];
  modelo: ModeloIA;
  contador: ContadorUsoIA;
  promptSistema: string;
  regras: RegrasAjuste;
  limiteDiario: number;
  tamanhoLote: number;
  /** Teto de lotes por execução, para a varredura não passar do tempo do Actions. */
  maxLotes?: number;
  agora: () => Date;
  log: Registrador;
}

export const MAX_TENTATIVAS_POR_LOTE = 2;

export async function analisarPendentes(entrada: EntradaTriagem): Promise<ResultadoTriagem> {
  const { modelo, contador, log } = entrada;
  const itens = entrada.pendentes.map((pendente, indice) => ({ ...pendente, chave: `p${indice + 1}` }));
  const lotes = montarLotes(itens, entrada.tamanhoLote).slice(0, entrada.maxLotes ?? Number.POSITIVE_INFINITY);

  const resultado: ResultadoTriagem = { analises: [], naoAnalisados: 0, requisicoes: 0 };

  lotes: for (const [numeroLote, lote] of lotes.entries()) {
    let restantes = lote;

    for (let tentativa = 1; tentativa <= MAX_TENTATIVAS_POR_LOTE && restantes.length > 0; tentativa += 1) {
      const uso = await contador.usoHoje();
      if (uso >= entrada.limiteDiario) {
        resultado.parada = { motivo: 'limite_diario', detalhe: `limite diário de ${entrada.limiteDiario} requisições atingido` };
        break lotes;
      }

      await contador.registrar(1);
      resultado.requisicoes += 1;

      const paraPrompt: ItemTriagem[] = restantes.map(({ chave, oportunidade }) => ({ chave, oportunidade }));
      let resposta: { texto: string; modelo: string };
      try {
        resposta = await modelo.gerarJson({
          sistema: entrada.promptSistema,
          usuario: montarPromptUsuario(paraPrompt, entrada.agora()),
          schemaJson: SCHEMA_JSON_RESPOSTA,
        });
      } catch (erro) {
        const detalhe = erro instanceof Error ? erro.message : String(erro);
        resultado.parada = { motivo: erro instanceof ErroCotaIA ? 'cota_gemini' : 'erro_modelo', detalhe };
        log.erro(`[ia] lote ${numeroLote + 1}: ${detalhe}`);
        break lotes;
      }

      const { validas, invalidos } = validarResposta(
        resposta.texto,
        restantes.map((item) => item.chave),
      );
      for (const item of restantes) {
        const analise = validas.get(item.chave);
        if (analise) {
          resultado.analises.push({
            id: item.id,
            analise: ajustarAnalise(analise, item.oportunidade, entrada.regras),
            modelo: resposta.modelo,
          });
        }
      }

      restantes = restantes.filter((item) => invalidos.includes(item.chave));
      if (restantes.length > 0) {
        log.aviso(
          `[ia] lote ${numeroLote + 1}, tentativa ${tentativa}: ${restantes.length} análise(s) inválida(s) ou ausente(s)` +
            (tentativa < MAX_TENTATIVAS_POR_LOTE ? '; reenviando só esses itens.' : '; ficam pendentes para a próxima varredura.'),
        );
      }
    }
  }

  resultado.naoAnalisados = entrada.pendentes.length - resultado.analises.length;
  return resultado;
}
