import type { Configuracoes, DiaSemana } from './config';

/** Fuso único do sistema (CLAUDE.md, regra 6): toda exibição e toda regra de horário usam este. */
export const FUSO_HORARIO = 'America/Sao_Paulo';

/**
 * O cron do GitHub Actions costuma atrasar alguns minutos em horários cheios.
 * Uma execução agendada para 22:00 que só começa às 22:20 ainda pertence à janela.
 */
export const ATRASO_TOLERADO_CRON_MIN = 30;

const DIA_POR_ABREVIACAO_EN: Record<string, DiaSemana> = {
  Sun: 'dom',
  Mon: 'seg',
  Tue: 'ter',
  Wed: 'qua',
  Thu: 'qui',
  Fri: 'sex',
  Sat: 'sab',
};

const formatadorPartes = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO_HORARIO,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export interface MomentoLocal {
  dia: DiaSemana;
  /** Minutos desde 00:00 no horário de São Paulo (0 a 1439). */
  minutosDoDia: number;
}

/** Converte um instante absoluto para dia da semana e horário em São Paulo. */
export function momentoEmSaoPaulo(instante: Date): MomentoLocal {
  const partes = formatadorPartes.formatToParts(instante);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';

  const dia = DIA_POR_ABREVIACAO_EN[valor('weekday')];
  if (!dia) {
    throw new Error(`Dia da semana não reconhecido para ${instante.toISOString()}`);
  }

  return {
    dia,
    minutosDoDia: Number(valor('hour')) * 60 + Number(valor('minute')),
  };
}

/** Converte "HH:MM" em minutos desde 00:00. */
export function paraMinutos(horaMinuto: string): number {
  const [hora, minuto] = horaMinuto.split(':').map(Number);
  return hora * 60 + minuto;
}

/**
 * Diz se um instante cai dentro dos dias e da janela horária configurados (horário de São Paulo).
 * Início e fim são inclusivos. `toleranciaMin` estende apenas o fim, para absorver atraso do cron.
 */
export function estaNaJanela(
  instante: Date,
  config: Pick<Configuracoes, 'diasVarredura' | 'janelaHoraria'>,
  toleranciaMin = 0,
): boolean {
  const { dia, minutosDoDia } = momentoEmSaoPaulo(instante);

  if (!config.diasVarredura.includes(dia)) {
    return false;
  }

  const inicio = paraMinutos(config.janelaHoraria.inicio);
  const fim = paraMinutos(config.janelaHoraria.fim) + toleranciaMin;

  return minutosDoDia >= inicio && minutosDoDia <= fim;
}

const formatadorDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_HORARIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Data (AAAA-MM-DD) do instante no fuso de São Paulo. É a chave do contador diário de IA. */
export function diaEmSaoPaulo(instante: Date): string {
  return formatadorDia.format(instante);
}
