import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIGURACOES_PADRAO } from './config';
import { estaNaJanela } from './horario';

/**
 * O cron do GitHub é em UTC (CLAUDE.md, seção 13). Este teste lê os crons do workflow e confere,
 * hora a hora numa semana inteira, que eles caem exatamente na janela padrão: 08h às 22h de
 * Brasília, de segunda a sexta.
 */

const workflow = readFileSync(join(__dirname, '..', '..', '.github', 'workflows', 'varredura.yml'), 'utf8');
const crons = [...workflow.matchAll(/cron:\s*'([^']+)'/g)].map(([, expressao]) => expressao);

function valores(campo: string, minimo: number, maximo: number): number[] {
  if (campo === '*') return Array.from({ length: maximo - minimo + 1 }, (_, i) => minimo + i);
  return campo.split(',').flatMap((parte) => {
    const [inicio, fim] = parte.split('-').map(Number);
    return Array.from({ length: (fim ?? inicio) - inicio + 1 }, (_, i) => inicio + i);
  });
}

function dispara(expressao: string, instante: Date): boolean {
  const [minuto, hora, diaMes, mes, diaSemana] = expressao.split(/\s+/);
  expect([diaMes, mes]).toEqual(['*', '*']);
  return (
    valores(minuto, 0, 59).includes(instante.getUTCMinutes()) &&
    valores(hora, 0, 23).includes(instante.getUTCHours()) &&
    valores(diaSemana, 0, 6).includes(instante.getUTCDay())
  );
}

describe('agendamento do GitHub Actions', () => {
  it('tem os dois crons da especificação', () => {
    expect(crons).toEqual(['0 11-23 * * 1-5', '0 0-1 * * 2-6']);
  });

  it('dispara de hora em hora das 08h às 22h de Brasília, de segunda a sexta, e nunca fora disso', () => {
    const inicioSemana = Date.parse('2026-09-27T00:00:00Z'); // domingo
    const disparos: Date[] = [];
    for (let h = 0; h < 7 * 24; h += 1) {
      const instante = new Date(inicioSemana + h * 3_600_000);
      const agendado = crons.some((expressao) => dispara(expressao, instante));
      if (agendado) disparos.push(instante);
      expect(agendado, instante.toISOString()).toBe(estaNaJanela(instante, CONFIGURACOES_PADRAO));
    }
    expect(disparos).toHaveLength(5 * 15); // 15 varreduras por dia útil (8h, 9h, …, 22h)
  });

  it('cabe na cota gratuita de 2.000 min/mês mesmo com execuções de 3 min', () => {
    const execucoesPorMes = 15 * 23; // até 23 dias úteis
    expect(execucoesPorMes * 3).toBeLessThan(2000 * 0.8);
  });

  it('não interpola entradas do usuário direto no shell (injeção em workflow)', () => {
    expect(workflow).not.toMatch(/run:[^\n]*\$\{\{\s*(inputs|github\.event)/);
  });
});
