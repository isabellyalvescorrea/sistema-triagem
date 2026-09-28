import { describe, expect, it } from 'vitest';
import { CONFIGURACOES_PADRAO } from './config';
import { ATRASO_TOLERADO_CRON_MIN, diaEmSaoPaulo, estaNaJanela, momentoEmSaoPaulo, paraMinutos } from './horario';

const utc = (iso: string) => new Date(`${iso}Z`);

describe('momentoEmSaoPaulo', () => {
  it('converte UTC para o horário de Brasília (UTC−3)', () => {
    // 2026-09-28 é uma segunda-feira.
    expect(momentoEmSaoPaulo(utc('2026-09-28T11:00:00'))).toEqual({ dia: 'seg', minutosDoDia: 8 * 60 });
  });

  it('mantém o dia anterior quando já virou o dia em UTC', () => {
    // Sábado 01:00 UTC ainda é sexta 22:00 em São Paulo.
    expect(momentoEmSaoPaulo(utc('2026-10-03T01:00:00'))).toEqual({ dia: 'sex', minutosDoDia: 22 * 60 });
  });
});

describe('paraMinutos', () => {
  it('converte HH:MM em minutos desde a meia-noite', () => {
    expect(paraMinutos('00:00')).toBe(0);
    expect(paraMinutos('08:30')).toBe(510);
    expect(paraMinutos('22:00')).toBe(1320);
  });
});

describe('estaNaJanela', () => {
  const config = CONFIGURACOES_PADRAO;

  it('aceita o início e o fim exatos da janela', () => {
    expect(estaNaJanela(utc('2026-09-28T11:00:00'), config)).toBe(true); // seg 08:00
    expect(estaNaJanela(utc('2026-10-03T01:00:00'), config)).toBe(true); // sex 22:00
  });

  it('recusa horários fora da janela', () => {
    expect(estaNaJanela(utc('2026-09-28T10:59:00'), config)).toBe(false); // seg 07:59
    expect(estaNaJanela(utc('2026-10-03T01:01:00'), config)).toBe(false); // sex 22:01
  });

  it('recusa fins de semana, inclusive o domingo à noite que já é segunda em UTC', () => {
    expect(estaNaJanela(utc('2026-10-03T14:00:00'), config)).toBe(false); // sáb 11:00
    expect(estaNaJanela(utc('2026-09-28T01:00:00'), config)).toBe(false); // dom 22:00
  });

  it('tolera atraso do cron apenas depois do fim da janela', () => {
    const sexta2220 = utc('2026-10-03T01:20:00');
    expect(estaNaJanela(sexta2220, config)).toBe(false);
    expect(estaNaJanela(sexta2220, config, ATRASO_TOLERADO_CRON_MIN)).toBe(true);
    expect(estaNaJanela(utc('2026-09-28T10:45:00'), config, ATRASO_TOLERADO_CRON_MIN)).toBe(false); // seg 07:45
  });

  it('respeita dias e janela personalizados', () => {
    const personalizada = { diasVarredura: ['sab' as const], janelaHoraria: { inicio: '10:00', fim: '12:00' } };
    expect(estaNaJanela(utc('2026-10-03T14:00:00'), personalizada)).toBe(true); // sáb 11:00
    expect(estaNaJanela(utc('2026-09-28T14:00:00'), personalizada)).toBe(false); // seg 11:00
  });
});

describe('cron do GitHub Actions (CLAUDE.md, seção 13)', () => {
  // '0 11-23 * * 1-5' e '0 0-1 * * 2-6', em UTC.
  const crons = [
    { horas: [11, 23], dias: [1, 5] },
    { horas: [0, 1], dias: [2, 6] },
  ];
  const casaCron = (instante: Date) =>
    crons.some(
      ({ horas, dias }) =>
        instante.getUTCHours() >= horas[0] &&
        instante.getUTCHours() <= horas[1] &&
        instante.getUTCDay() >= dias[0] &&
        instante.getUTCDay() <= dias[1],
    );

  it('dispara exatamente nas horas cheias da janela padrão, sem sobras nem buracos', () => {
    const inicioSemana = utc('2026-09-27T00:00:00').getTime(); // domingo 00:00 UTC
    let disparos = 0;

    for (let hora = 0; hora < 7 * 24; hora += 1) {
      const instante = new Date(inicioSemana + hora * 3_600_000);
      const dentro = estaNaJanela(instante, CONFIGURACOES_PADRAO);
      expect(casaCron(instante), instante.toISOString()).toBe(dentro);
      if (dentro) disparos += 1;
    }

    expect(disparos).toBe(15 * 5); // 08h a 22h = 15 execuções por dia útil
  });
});

describe('diaEmSaoPaulo', () => {
  it('usa o dia de São Paulo, não o de UTC', () => {
    expect(diaEmSaoPaulo(utc('2026-09-29T02:59:00'))).toBe('2026-09-28'); // 23:59 de segunda em SP
    expect(diaEmSaoPaulo(utc('2026-09-29T03:00:00'))).toBe('2026-09-29'); // meia-noite em SP
  });
});
