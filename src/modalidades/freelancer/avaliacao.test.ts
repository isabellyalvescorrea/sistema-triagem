import { describe, expect, it } from 'vitest';
import { oportunidadeBrutaSchema } from '@/core/coleta/validacao';
import { casosAvaliacao } from './avaliacao';
import { perfilFreelancer } from './perfil';

describe('10 casos manuais de avaliação da triagem', () => {
  const casos = casosAvaliacao(new Date('2026-09-28T21:00:00Z'));

  it('são 10, com ids únicos e dados válidos', () => {
    expect(casos).toHaveLength(10);
    expect(new Set(casos.map((caso) => caso.oportunidade.idExterno)).size).toBe(10);
    for (const caso of casos) expect(() => oportunidadeBrutaSchema.parse(caso.oportunidade)).not.toThrow();
  });

  it('cobrem encaixa, talvez e não encaixa', () => {
    const contagem = (veredito: string) => casos.filter((caso) => caso.esperado === veredito).length;
    expect({ encaixa: contagem('encaixa'), talvez: contagem('talvez'), nao_encaixa: contagem('nao_encaixa') }).toEqual({
      encaixa: 4,
      talvez: 3,
      nao_encaixa: 3,
    });
  });

  it('nenhum pedido que encaixa usa o termo "landing page" (a IA precisa entender o significado)', () => {
    for (const caso of casos.filter((c) => c.esperado === 'encaixa')) {
      expect(`${caso.oportunidade.titulo} ${caso.oportunidade.descricao}`).not.toMatch(/landing\s*page/i);
    }
  });

  it('não repetem os exemplos fixos do prompt (senão a avaliação seria trivial)', () => {
    const exemplos = new Set(perfilFreelancer.exemplos.map((exemplo) => exemplo.texto));
    for (const caso of casos) expect(exemplos.has(caso.oportunidade.descricao)).toBe(false);
  });
});
