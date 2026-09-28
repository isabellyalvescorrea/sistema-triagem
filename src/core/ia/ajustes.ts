import type { AnaliseIA, OportunidadeBruta } from '../tipos';

/**
 * Regras de negócio garantidas em código, independentemente do que a IA responder (seção 7):
 * - orçamento "Aberto"/"A combinar"/ausente é neutro: nunca gera alerta de orçamento;
 * - orçamento conhecido abaixo da referência sempre gera o alerta (e só ele: nunca descarta);
 * - case do portfólio só vale se for um slug ativo; senão, fica null.
 */

export const ALERTA_ORCAMENTO_BAIXO = 'orçamento abaixo da referência';

const ehAlertaDeOrcamentoBaixo = (alerta: string) => /or[çc]amento/i.test(alerta) && /abaixo|baixo/i.test(alerta);

export interface RegrasAjuste {
  orcamentoReferencia: number;
  slugsPortfolio: ReadonlySet<string>;
}

export function ajustarAnalise(analise: AnaliseIA, oportunidade: OportunidadeBruta, regras: RegrasAjuste): AnaliseIA {
  const valorConhecido = oportunidade.orcamentoMax ?? oportunidade.orcamentoMin;
  const abaixoDaReferencia = valorConhecido !== undefined && valorConhecido < regras.orcamentoReferencia;

  const alertas = analise.alertas.filter((alerta) => !ehAlertaDeOrcamentoBaixo(alerta));
  if (abaixoDaReferencia) alertas.unshift(ALERTA_ORCAMENTO_BAIXO);

  const casePortfolio =
    analise.casePortfolio && regras.slugsPortfolio.has(analise.casePortfolio) ? analise.casePortfolio : null;

  return {
    ...analise,
    idExterno: oportunidade.idExterno,
    nota: Math.min(100, Math.max(0, Math.round(analise.nota))),
    casePortfolio,
    alertas: [...new Set(alertas.map((alerta) => alerta.trim()))].filter(Boolean),
  };
}
