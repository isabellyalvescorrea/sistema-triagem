import { describe, expect, it } from 'vitest';
import { CONFIGURACOES_PADRAO, configuracoesSchema, lerConfiguracoes } from './config';

describe('configurações', () => {
  it('os valores padrão passam na validação', () => {
    expect(configuracoesSchema.parse(CONFIGURACOES_PADRAO)).toEqual(CONFIGURACOES_PADRAO);
  });

  it('completa chaves ausentes com os valores padrão', () => {
    expect(lerConfiguracoes({ notaMinimaNotificacao: 80 })).toEqual({
      ...CONFIGURACOES_PADRAO,
      notaMinimaNotificacao: 80,
    });
  });

  it('usa os padrões quando o banco não devolve nada', () => {
    expect(lerConfiguracoes(null)).toEqual(CONFIGURACOES_PADRAO);
  });

  it('ordena e remove dias repetidos', () => {
    expect(lerConfiguracoes({ diasVarredura: ['sex', 'seg', 'sex'] }).diasVarredura).toEqual(['seg', 'sex']);
  });

  it('recusa lote acima de 25 projetos', () => {
    expect(() => lerConfiguracoes({ tamanhoLote: 30 })).toThrow(/tamanhoLote/);
  });

  it('recusa janela invertida ou mal formatada', () => {
    expect(() => lerConfiguracoes({ janelaHoraria: { inicio: '22:00', fim: '08:00' } })).toThrow(/janelaHoraria\.fim/);
    expect(() => lerConfiguracoes({ janelaHoraria: { inicio: '8h', fim: '22:00' } })).toThrow(/HH:MM/);
  });
});
