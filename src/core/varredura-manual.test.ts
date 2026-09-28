import { describe, expect, it } from 'vitest';
import { estadoBotaoVarredura } from './varredura-manual';

const agora = new Date('2026-09-28T20:00:00Z');
const minutosAtras = (min: number) => new Date(agora.getTime() - min * 60_000);

describe('estado do botão "Fazer varredura"', () => {
  it('disponível sem nenhuma varredura', () => {
    expect(estadoBotaoVarredura(null, 10, agora)).toEqual({ estado: 'disponivel' });
  });

  it('em andamento enquanto o worker não termina', () => {
    expect(estadoBotaoVarredura({ inicio: minutosAtras(2), status: 'em_andamento' }, 10, agora)).toEqual({
      estado: 'em_andamento',
      desde: minutosAtras(2),
    });
  });

  it('respeita o cooldown depois de uma varredura', () => {
    expect(estadoBotaoVarredura({ inicio: minutosAtras(4), status: 'concluida' }, 10, agora)).toEqual({
      estado: 'espera',
      disponivelEm: new Date(agora.getTime() + 6 * 60_000),
    });
    expect(estadoBotaoVarredura({ inicio: minutosAtras(11), status: 'concluida' }, 10, agora)).toEqual({ estado: 'disponivel' });
  });

  it('varredura travada há muito tempo não bloqueia o botão', () => {
    expect(estadoBotaoVarredura({ inicio: minutosAtras(45), status: 'em_andamento' }, 10, agora)).toEqual({ estado: 'disponivel' });
  });

  it('execução agendada fora da janela não conta como varredura', () => {
    expect(estadoBotaoVarredura({ inicio: minutosAtras(1), status: 'fora_da_janela' }, 10, agora)).toEqual({ estado: 'disponivel' });
  });
});
