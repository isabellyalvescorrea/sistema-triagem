import { describe, expect, it } from 'vitest';
import { prefiltrar } from './prefiltro';
import type { OportunidadeBruta } from './tipos';

const agora = new Date('2026-09-28T21:00:00Z');
const horasAtras = (horas: number) => new Date(agora.getTime() - horas * 3_600_000);
const config = { idadeMaxHoras: 24, maxPropostas: 20 };

const projeto = (id: string, extra: Partial<OportunidadeBruta> = {}): OportunidadeBruta => ({
  fonte: '99freelas',
  idExterno: id,
  url: `https://www.99freelas.com.br/project/p-${id}`,
  titulo: `Projeto ${id}`,
  descricao: '',
  ...extra,
});

describe('pré-filtro', () => {
  it('aprova projetos recentes e com poucas propostas', () => {
    const { aprovadas, descartadas } = prefiltrar([projeto('1', { publicadoEm: horasAtras(2), numPropostas: 3 })], config, agora);
    expect(aprovadas.map((o) => o.idExterno)).toEqual(['1']);
    expect(descartadas).toEqual([]);
  });

  it('descarta o que passou da idade máxima', () => {
    const { aprovadas, descartadas } = prefiltrar([projeto('velho', { publicadoEm: horasAtras(25) })], config, agora);
    expect(aprovadas).toEqual([]);
    expect(descartadas).toEqual([{ oportunidade: expect.objectContaining({ idExterno: 'velho' }), motivo: 'antigo' }]);
  });

  it('aceita exatamente no limite de idade e de propostas', () => {
    const { aprovadas } = prefiltrar([projeto('limite', { publicadoEm: horasAtras(24), numPropostas: 20 })], config, agora);
    expect(aprovadas).toHaveLength(1);
  });

  it('descarta quem passou do máximo de propostas', () => {
    const { descartadas } = prefiltrar([projeto('lotado', { publicadoEm: horasAtras(1), numPropostas: 21 })], config, agora);
    expect(descartadas[0].motivo).toBe('muitas_propostas');
  });

  it('nunca descarta por falta de informação', () => {
    const { aprovadas } = prefiltrar([projeto('sem-dados')], config, agora);
    expect(aprovadas).toHaveLength(1);
  });

  it('não olha o conteúdo do texto', () => {
    const { aprovadas } = prefiltrar(
      [projeto('app', { titulo: 'App mobile com login e área de membros', publicadoEm: horasAtras(1), numPropostas: 0 })],
      config,
      agora,
    );
    expect(aprovadas).toHaveLength(1);
  });

  it('interessados não entram no pré-filtro (só na nota da IA)', () => {
    const { aprovadas } = prefiltrar([projeto('i', { publicadoEm: horasAtras(1), numPropostas: 2, numInteressados: 500 })], config, agora);
    expect(aprovadas).toHaveLength(1);
  });
});
