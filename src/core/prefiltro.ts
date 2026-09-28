import type { Configuracoes } from './config';
import type { OportunidadeBruta } from './tipos';

/**
 * Pré-filtro (CLAUDE.md, seção 6, etapa 4): só critérios objetivos, sem IA e sem olhar o texto.
 * Falta de informação nunca descarta: sem data ou sem nº de propostas, o projeto segue.
 */

export type MotivoDescarte = 'antigo' | 'muitas_propostas';

export interface ResultadoPrefiltro {
  aprovadas: OportunidadeBruta[];
  descartadas: { oportunidade: OportunidadeBruta; motivo: MotivoDescarte }[];
}

export function prefiltrar(
  oportunidades: OportunidadeBruta[],
  config: Pick<Configuracoes, 'idadeMaxHoras' | 'maxPropostas'>,
  agora: Date,
): ResultadoPrefiltro {
  const limite = agora.getTime() - config.idadeMaxHoras * 3_600_000;
  const resultado: ResultadoPrefiltro = { aprovadas: [], descartadas: [] };

  for (const oportunidade of oportunidades) {
    if (oportunidade.publicadoEm && oportunidade.publicadoEm.getTime() < limite) {
      resultado.descartadas.push({ oportunidade, motivo: 'antigo' });
    } else if (oportunidade.numPropostas !== undefined && oportunidade.numPropostas > config.maxPropostas) {
      resultado.descartadas.push({ oportunidade, motivo: 'muitas_propostas' });
    } else {
      resultado.aprovadas.push(oportunidade);
    }
  }

  return resultado;
}
