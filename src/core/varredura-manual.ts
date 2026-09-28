/**
 * Estado do botão "Fazer varredura" (CLAUDE.md, seção 12, tela 1, e seção 11):
 * em andamento, em espera (cooldownManualMin) ou disponível.
 */

export interface UltimaVarredura {
  inicio: Date;
  status: 'em_andamento' | 'concluida' | 'falhou' | 'fora_da_janela';
}

/** Uma varredura "em andamento" há mais tempo que isso travou (o Actions encerra jobs longos). */
export const VARREDURA_TRAVADA_MIN = 30;

export type EstadoBotaoVarredura =
  | { estado: 'em_andamento'; desde: Date }
  | { estado: 'espera'; disponivelEm: Date }
  | { estado: 'disponivel' };

export function estadoBotaoVarredura(
  ultima: UltimaVarredura | null,
  cooldownMin: number,
  agora: Date,
): EstadoBotaoVarredura {
  if (!ultima || ultima.status === 'fora_da_janela') return { estado: 'disponivel' };

  const minutosDesde = (agora.getTime() - ultima.inicio.getTime()) / 60_000;
  if (ultima.status === 'em_andamento' && minutosDesde < VARREDURA_TRAVADA_MIN) {
    return { estado: 'em_andamento', desde: ultima.inicio };
  }

  const disponivelEm = new Date(ultima.inicio.getTime() + cooldownMin * 60_000);
  return disponivelEm > agora ? { estado: 'espera', disponivelEm } : { estado: 'disponivel' };
}
