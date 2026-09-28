import { describe, expect, it } from 'vitest';
import type { ModeloIA } from './modelo';
import {
  ErroLimiteIA,
  PROMPT_SISTEMA_PROPOSTA,
  gerarRascunhoProposta,
  limparTextoProposta,
  montarPromptProposta,
  type DadosProposta,
} from './proposta';

const dados: DadosProposta = {
  titulo: 'Quero que minha clínica apareça na internet',
  descricao: 'Clínica odontológica pequena, quero mostrar tratamentos e botão de WhatsApp.',
  escopoResumido: 'Site institucional para clínica com WhatsApp',
  categoria: 'Desenvolvimento Web',
  orcamento: 'Aberto',
  casePortfolio: {
    slug: 'elena-rostova',
    nome: 'Dra. Elena Rostova Psicologia',
    url: 'https://dra-elena-rostova-psicologia.vercel.app/',
    nicho: 'Saúde / profissionais liberais',
    tipo: 'Landing page enxuta',
    complexidade: 'simples',
    destaques: ['Conversão via WhatsApp'],
    ativo: true,
  },
};

function modeloFalso(texto = 'Rascunho gerado') {
  const pedidos: { sistema: string; usuario: string }[] = [];
  const modelo: ModeloIA = {
    nome: 'falso',
    gerarJson: async () => ({ texto: '{}', modelo: 'falso' }),
    gerarTexto: async (pedido) => {
      pedidos.push(pedido);
      return { texto, modelo: 'gemini-teste' };
    },
  };
  return { modelo, pedidos };
}

function contador(inicial = 0) {
  let uso = inicial;
  return { usoHoje: async () => uso, registrar: async (n: number) => (uso += n), total: () => uso };
}

describe('prompt da proposta', () => {
  it('traz o pedido, o escopo e o case com nome e link', () => {
    const prompt = montarPromptProposta(dados);
    expect(prompt).toContain('Quero que minha clínica apareça na internet');
    expect(prompt).toContain('Site institucional para clínica com WhatsApp');
    expect(prompt).toContain('Dra. Elena Rostova Psicologia (https://dra-elena-rostova-psicologia.vercel.app/)');
  });

  it('sem case, pede para não inventar', () => {
    expect(montarPromptProposta({ ...dados, casePortfolio: null })).toContain('nenhum case parecido');
    expect(PROMPT_SISTEMA_PROPOSTA).toContain('não invente cases');
  });

  it('evita tom genérico e nunca promete preço ou prazo', () => {
    expect(PROMPT_SISTEMA_PROPOSTA).toMatch(/Nada de "Olá, tudo bem\?"/);
    expect(PROMPT_SISTEMA_PROPOSTA).toContain('Não prometa prazo nem preço');
  });
});

describe('gerarRascunhoProposta', () => {
  it('conta 1 requisição na cota e devolve o texto limpo com o modelo usado', async () => {
    const { modelo } = modeloFalso('```\n"Olá, Ana! Sua clínica merece…"\n```');
    const uso = contador();
    const resultado = await gerarRascunhoProposta({ dados, modelo, contador: uso, limiteDiario: 40 });
    expect(resultado).toEqual({ texto: 'Olá, Ana! Sua clínica merece…', modelo: 'gemini-teste' });
    expect(uso.total()).toBe(1);
  });

  it('respeita o limite diário sem chamar o modelo', async () => {
    const { modelo, pedidos } = modeloFalso();
    await expect(gerarRascunhoProposta({ dados, modelo, contador: contador(40), limiteDiario: 40 })).rejects.toBeInstanceOf(
      ErroLimiteIA,
    );
    expect(pedidos).toHaveLength(0);
  });
});

describe('limparTextoProposta', () => {
  it('tira cercas de markdown e aspas externas', () => {
    expect(limparTextoProposta('```text\nOi\n```')).toBe('Oi');
    expect(limparTextoProposta('“Oi, tudo certo”')).toBe('Oi, tudo certo');
    expect(limparTextoProposta('Texto normal')).toBe('Texto normal');
  });
});
