import type { Configuracoes } from './config';
import { FUSO_HORARIO, estaNaJanela } from './horario';

/**
 * Formatação para exibição (painel e notificações). Tudo no fuso de São Paulo (CLAUDE.md, regra 6).
 */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/** "agora", "há 5 min", "há 3 h", "há 2 dias". */
export function tempoDesde(data: Date, agora: Date): string {
  const diferenca = Math.max(0, agora.getTime() - data.getTime());
  if (diferenca < MINUTO) return 'agora';
  if (diferenca < HORA) return `há ${Math.floor(diferenca / MINUTO)} min`;
  if (diferenca < DIA) return `há ${Math.floor(diferenca / HORA)} h`;
  const dias = Math.floor(diferenca / DIA);
  return dias === 1 ? 'há 1 dia' : `há ${dias} dias`;
}

/** "em 12 min", "em 2 h", "em 3 dias". */
export function tempoAte(data: Date, agora: Date): string {
  const diferenca = Math.max(0, data.getTime() - agora.getTime());
  if (diferenca < MINUTO) return 'em instantes';
  if (diferenca < HORA) return `em ${Math.ceil(diferenca / MINUTO)} min`;
  if (diferenca < DIA) return `em ${Math.round(diferenca / HORA)} h`;
  const dias = Math.round(diferenca / DIA);
  return dias === 1 ? 'em 1 dia' : `em ${dias} dias`;
}

const reais = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** "R$ 400–800", "até R$ 500", "a partir de R$ 300", "R$ 800" ou o texto da plataforma ("Aberto"). */
export function formatarOrcamento(orcamento: { texto?: string | null; min?: number | null; max?: number | null }): string {
  const { texto, min, max } = orcamento;
  if (min != null && max != null) {
    return min === max ? `R$ ${reais.format(max)}` : `R$ ${reais.format(min)}–${reais.format(max)}`;
  }
  if (max != null) return `até R$ ${reais.format(max)}`;
  if (min != null) return `a partir de R$ ${reais.format(min)}`;
  return texto?.trim() || 'Não informado';
}

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO_HORARIO,
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_HORARIO, hour: '2-digit', minute: '2-digit' });
const diaSemana = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_HORARIO, weekday: 'short' });

/** "28/09, 17:48" */
export function formatarDataHora(data: Date): string {
  return dataHora.format(data);
}

/** "17:48" */
export function formatarHora(data: Date): string {
  return hora.format(data);
}

/** "hoje às 17:48", "ontem às 09:10", "seg., 28/09 às 17:48" */
export function formatarQuando(data: Date, agora: Date): string {
  const diaDe = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_HORARIO }).format(d);
  const ontem = new Date(agora.getTime() - DIA);
  if (diaDe(data) === diaDe(agora)) return `hoje às ${formatarHora(data)}`;
  if (diaDe(data) === diaDe(ontem)) return `ontem às ${formatarHora(data)}`;
  const amanha = new Date(agora.getTime() + DIA);
  if (diaDe(data) === diaDe(amanha)) return `amanhã às ${formatarHora(data)}`;
  return `${diaSemana.format(data)}, ${formatarDataHora(data).replace(', ', ' às ')}`;
}

export type FaixaNota = 'alta' | 'media' | 'baixa';

/** Cor da nota no painel: alta a partir de 70 (nota mínima de notificação padrão), média de 40 a 69. */
export function faixaNota(nota: number): FaixaNota {
  if (nota >= 70) return 'alta';
  if (nota >= 40) return 'media';
  return 'baixa';
}

/**
 * Próxima varredura agendada: a próxima hora cheia dentro dos dias e da janela configurados
 * (o cron do Actions roda na hora cheia). Devolve null se nenhum horário couber em 8 dias.
 */
export function proximaVarredura(
  agora: Date,
  config: Pick<Configuracoes, 'diasVarredura' | 'janelaHoraria'>,
): Date | null {
  const inicioProximaHora = Math.floor(agora.getTime() / HORA) * HORA + HORA;
  for (let i = 0; i < 8 * 24; i += 1) {
    const candidata = new Date(inicioProximaHora + i * HORA);
    if (estaNaJanela(candidata, config)) return candidata;
  }
  return null;
}

/** O GitHub cobra cada execução arredondando para cima, com no mínimo 1 minuto. */
export function minutosActions(duracoesSeg: (number | null)[]): number {
  return duracoesSeg.reduce<number>((total, duracao) => total + Math.max(1, Math.ceil((duracao ?? 0) / 60)), 0);
}

export const COTA_MENSAL_ACTIONS_MIN = 2000;

/** Fração da cota mensal do Actions que dispara o push de alerta (CLAUDE.md, seção 6). */
export const LIMITE_ALERTA_ACTIONS = 0.8;

/**
 * O consumo do mês só cresce, então "antes abaixo, depois no limite ou acima" acontece em uma
 * única varredura por mês: o alerta sai uma vez, sem precisar guardar que já foi enviado.
 */
export function cruzouLimiteActions(minutosAntes: number, minutosDepois: number): boolean {
  const limite = COTA_MENSAL_ACTIONS_MIN * LIMITE_ALERTA_ACTIONS;
  return minutosAntes < limite && minutosDepois >= limite;
}
