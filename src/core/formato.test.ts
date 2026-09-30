import { describe, expect, it } from 'vitest';
import { CONFIGURACOES_PADRAO } from './config';
import {
  cruzouLimiteActions,
  faixaNota,
  formatarDataHora,
  formatarOrcamento,
  formatarQuando,
  minutosActions,
  proximaVarredura,
  tempoAte,
  tempoDesde,
} from './formato';

const utc = (iso: string) => new Date(`${iso}Z`);
const agora = utc('2026-09-28T20:00:00'); // segunda, 17:00 em São Paulo

describe('tempoDesde / tempoAte', () => {
  it.each([
    ['2026-09-28T19:59:30', 'agora'],
    ['2026-09-28T19:20:00', 'há 40 min'],
    ['2026-09-28T17:00:00', 'há 3 h'],
    ['2026-09-27T19:00:00', 'há 1 dia'],
    ['2026-09-25T20:00:00', 'há 3 dias'],
  ])('%s → %s', (iso, esperado) => {
    expect(tempoDesde(utc(iso), agora)).toBe(esperado);
  });

  it('tempo até a próxima', () => {
    expect(tempoAte(utc('2026-09-28T20:12:00'), agora)).toBe('em 12 min');
    expect(tempoAte(utc('2026-09-28T22:00:00'), agora)).toBe('em 2 h');
  });
});

describe('formatarOrcamento', () => {
  it.each([
    [{ min: 400, max: 800 }, 'R$ 400–800'],
    [{ min: 1500, max: 1500 }, 'R$ 1.500'],
    [{ max: 500 }, 'até R$ 500'],
    [{ min: 300 }, 'a partir de R$ 300'],
    [{ texto: 'Aberto' }, 'Aberto'],
    [{}, 'Não informado'],
  ])('%j → %s', (orcamento, esperado) => {
    expect(formatarOrcamento(orcamento)).toBe(esperado);
  });
});

describe('datas no fuso de São Paulo', () => {
  it('formata dia e hora locais', () => {
    expect(formatarDataHora(utc('2026-09-28T20:48:00'))).toBe('28/09, 17:48');
  });

  it('usa hoje, ontem e amanhã conforme o dia em São Paulo', () => {
    expect(formatarQuando(utc('2026-09-28T12:05:00'), agora)).toBe('hoje às 09:05');
    expect(formatarQuando(utc('2026-09-28T02:00:00'), agora)).toBe('ontem às 23:00');
    expect(formatarQuando(utc('2026-09-29T11:00:00'), agora)).toBe('amanhã às 08:00');
  });
});

describe('faixaNota', () => {
  it('separa alta (≥70), média (40–69) e baixa', () => {
    expect([90, 70, 69, 40, 39, 0].map(faixaNota)).toEqual(['alta', 'alta', 'media', 'media', 'baixa', 'baixa']);
  });
});

describe('proximaVarredura', () => {
  it('é a próxima hora cheia dentro da janela', () => {
    expect(proximaVarredura(agora, CONFIGURACOES_PADRAO)).toEqual(utc('2026-09-28T21:00:00')); // 18:00
  });

  it('depois das 22h pula para as 08h do próximo dia útil', () => {
    expect(proximaVarredura(utc('2026-09-29T01:30:00'), CONFIGURACOES_PADRAO)).toEqual(utc('2026-09-29T11:00:00'));
  });

  it('sexta à noite pula o fim de semana', () => {
    expect(proximaVarredura(utc('2026-10-03T01:30:00'), CONFIGURACOES_PADRAO)).toEqual(utc('2026-10-05T11:00:00'));
  });
});

describe('minutosActions', () => {
  it('arredonda cada execução para cima, com mínimo de 1 minuto', () => {
    expect(minutosActions([171, 60, 0, null, 61])).toBe(3 + 1 + 1 + 1 + 2);
  });
});

describe('limite de alerta do Actions', () => {
  it('só dispara na varredura que cruza 80% (1.600 de 2.000 minutos)', () => {
    expect(cruzouLimiteActions(1599, 1600)).toBe(true);
    expect(cruzouLimiteActions(1500, 1700)).toBe(true);
    expect(cruzouLimiteActions(1600, 1602)).toBe(false);
    expect(cruzouLimiteActions(1000, 1599)).toBe(false);
  });
});
