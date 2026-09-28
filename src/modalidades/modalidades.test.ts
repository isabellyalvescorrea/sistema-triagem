import { describe, expect, it } from 'vitest';
import { modalidades, obterModalidade } from './index';

describe('registro de modalidades', () => {
  it('não tem modalidades duplicadas', () => {
    const ids = modalidades.map((modalidade) => modalidade.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cada perfil pertence à modalidade em que está registrado', () => {
    for (const modalidade of modalidades) {
      expect(modalidade.perfil.modalidade).toBe(modalidade.id);
      for (const fonte of modalidade.fontes) {
        expect(fonte.modalidade).toBe(modalidade.id);
      }
    }
  });

  it('os pesos de cada perfil somam 100', () => {
    for (const modalidade of modalidades) {
      const soma = Object.values(modalidade.perfil.pesos).reduce((total, peso) => total + peso, 0);
      expect(soma, modalidade.id).toBe(100);
    }
  });

  it('os exemplos fixos cobrem os três vereditos', () => {
    const vereditos = new Set(obterModalidade('freelancer').perfil.exemplos.map((exemplo) => exemplo.veredito));
    expect(vereditos).toEqual(new Set(['encaixa', 'talvez', 'nao_encaixa']));
  });
});
