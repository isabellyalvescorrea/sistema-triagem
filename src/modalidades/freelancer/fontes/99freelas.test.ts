import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContextoFonte } from '@/core/coleta/fonte';
import { ErroColeta, type ClienteHttp } from '@/core/coleta/http';
import { registradorSilencioso, type Registrador } from '@/core/log';
import {
  CATEGORIAS,
  MAX_PAGINAS_POR_CATEGORIA,
  criarFonte99Freelas,
  htmlParaTexto,
  interpretarOrcamento,
  parsearDetalhe,
  parsearListagem,
  urlListagem,
} from './99freelas';

const PASTA = join(__dirname, '__fixtures__', '99freelas');
const fixture = (nome: string) => readFileSync(join(PASTA, `${nome}.html`), 'utf8');

const listagemWeb = fixture('listagem-web-mobile-e-software');
const listagemDesign = fixture('listagem-design-e-criacao');
const listagemTodas = fixture('listagem-todas-pagina-1');

/** Momento das amostras (salvas em 28/09/2026, fim da tarde). */
const AGORA = new Date('2026-09-28T21:00:00Z');

describe('parsearListagem (HTML real salvo)', () => {
  it.each([
    ['web-mobile-e-software', listagemWeb],
    ['design-e-criacao', listagemDesign],
    ['todas as categorias', listagemTodas],
  ])('lê os 10 projetos de %s sem ignorar nenhum', (_nome, html) => {
    const { oportunidades, ignorados, totalItens } = parsearListagem(html);
    expect(totalItens).toBe(10);
    expect(ignorados).toEqual([]);
    expect(oportunidades).toHaveLength(10);
  });

  it('extrai todos os campos do projeto', () => {
    const projeto = parsearListagem(listagemWeb).oportunidades.find((o) => o.idExterno === '787805');
    expect(projeto).toMatchObject({
      fonte: '99freelas',
      idExterno: '787805',
      url: 'https://www.99freelas.com.br/project/criar-site-em-woocommerce-787805',
      titulo: 'Criar site em WooCommerce',
      categoria: 'Desenvolvimento Web',
      numPropostas: 45,
      numInteressados: 56,
      cliente: { avaliacao: 5, numAvaliacoes: 4 },
    });
    expect(projeto?.publicadoEm).toEqual(new Date(1790621384000));
    expect(projeto?.descricao).toMatch(/^Preciso de um profissional para criar um e-commerce em WooCommerce/);
  });

  it('remove o parâmetro de rastreio ?fs=t da URL', () => {
    for (const { url } of parsearListagem(listagemWeb).oportunidades) {
      expect(url).toMatch(/^https:\/\/www\.99freelas\.com\.br\/project\/[a-z0-9-]+-\d+$/);
    }
  });

  it('cliente sem avaliações fica sem nota (0.0 não é nota ruim)', () => {
    const projeto = parsearListagem(listagemWeb).oportunidades.find((o) => o.idExterno === '787850');
    expect(projeto?.cliente).toEqual({ avaliacao: undefined, numAvaliacoes: 0 });
  });

  it('lê nota fracionária e contagem de avaliações', () => {
    const projeto = parsearListagem(listagemWeb).oportunidades.find((o) => o.idExterno === '787779');
    expect(projeto?.cliente).toEqual({ avaliacao: 4.89, numAvaliacoes: 41 });
  });

  it('decodifica acentos e mantém quebras de linha da descrição', () => {
    const projeto = parsearListagem(listagemWeb).oportunidades.find((o) => o.idExterno === '787829');
    expect(projeto?.titulo).toBe('Teste de aplicativo para várias lojas');
    expect(projeto?.descricao).toContain('\n');
    expect(projeto?.descricao).not.toMatch(/&[a-z]+;|<br/);
  });

  it('as datas vêm da mais nova para a mais antiga (ordem "mais recentes")', () => {
    const datas = parsearListagem(listagemWeb).oportunidades.map((o) => o.publicadoEm!.getTime());
    expect(datas).toEqual([...datas].sort((a, b) => b - a));
  });

  it('página sem projetos devolve lista vazia', () => {
    expect(parsearListagem('<html><body><ul class="result-list"></ul></body></html>')).toEqual({
      oportunidades: [],
      ignorados: [],
      totalItens: 0,
    });
  });

  it('item quebrado é ignorado com motivo, sem derrubar os outros', () => {
    const quebrado = listagemWeb.replace(/href="\/project\/criar-site-em-woocommerce-787805[^"]*"/, '');
    const { oportunidades, ignorados } = parsearListagem(quebrado);
    expect(oportunidades).toHaveLength(9);
    expect(ignorados).toEqual([{ idExterno: '787805', motivo: 'link do projeto ausente' }]);
  });
});

describe('parsearDetalhe (HTML real salvo)', () => {
  const parcialDe = (id: string) => parsearListagem(listagemWeb).oportunidades.find((o) => o.idExterno === id)!;

  it.each(['787805', '787779', '787850'])('completa o projeto %s com orçamento e categoria', (id) => {
    const completo = parsearDetalhe(fixture(`detalhe-${id}`), parcialDe(id));
    expect(completo.orcamentoTexto).toBe('Aberto');
    expect(completo.orcamentoMin).toBeUndefined();
    expect(completo.orcamentoMax).toBeUndefined();
    expect(completo.categoria).toMatch(/^Web, Mobile & Software › /);
    expect(completo.descricao.length).toBeGreaterThan(20);
    expect(completo.idExterno).toBe(id);
  });

  it('atualiza propostas e interessados com os números mais recentes do detalhe', () => {
    const completo = parsearDetalhe(fixture('detalhe-787805'), parcialDe('787805'));
    expect(completo).toMatchObject({ numPropostas: 45, numInteressados: 58 });
  });

  it('não confunde o "Valor Mínimo" da plataforma com orçamento do cliente', () => {
    const completo = parsearDetalhe(fixture('detalhe-787850'), parcialDe('787850'));
    expect(completo.orcamentoMin).toBeUndefined();
  });

  it('recusa página sem conteúdo reconhecível', () => {
    expect(() => parsearDetalhe('<html><body>Manutenção</body></html>', parcialDe('787805'))).toThrow(
      /sem descrição nem informações/,
    );
  });
});

describe('interpretarOrcamento', () => {
  it.each([
    ['Aberto', {}],
    ['A combinar', {}],
    ['R$ 500,00 - R$ 1.000,00', { orcamentoMin: 500, orcamentoMax: 1000 }],
    ['Até R$ 250,00', { orcamentoMax: 250 }],
    ['A partir de R$ 300', { orcamentoMin: 300 }],
    ['R$ 1.500,00', { orcamentoMin: 1500, orcamentoMax: 1500 }],
    ['Entre R$ 2.000 e R$ 800', { orcamentoMin: 800, orcamentoMax: 2000 }],
  ])('%s', (texto, esperado) => {
    expect(interpretarOrcamento(texto)).toEqual(esperado);
  });
});

describe('utilitários', () => {
  it('htmlParaTexto troca <br/> por quebra de linha e decodifica entidades', () => {
    expect(htmlParaTexto('Ol&aacute;!<br/><br/><br/>Preciso de um <b>site</b>.<br />Obrigado')).toBe(
      'Olá!\n\nPreciso de um site.\nObrigado',
    );
  });

  it('urlListagem monta a busca ordenada por mais recentes', () => {
    expect(urlListagem('design-e-criacao', 1)).toBe(
      'https://www.99freelas.com.br/projects?order=mais-recentes&categoria=design-e-criacao',
    );
    expect(urlListagem('design-e-criacao', 3)).toContain('&page=3');
  });
});

describe('adapter 99Freelas (HTTP simulado com as páginas salvas)', () => {
  function contexto(respostas: (url: string) => string, extra: Partial<ContextoFonte> = {}) {
    const chamadas: string[] = [];
    const avisos: string[] = [];
    const http: ClienteHttp = {
      async obterHtml(url) {
        chamadas.push(url);
        return respostas(url);
      },
    };
    const log: Registrador = { ...registradorSilencioso, aviso: (m) => avisos.push(m), erro: (m) => avisos.push(m) };
    const ctx: ContextoFonte = { http, idadeMaxHoras: 24, agora: () => AGORA, log, ...extra };
    return { fonte: criarFonte99Freelas(ctx), chamadas, avisos };
  }

  const porCategoria = (url: string) => {
    if (url.includes('categoria=web-mobile-e-software')) return listagemWeb;
    if (url.includes('categoria=design-e-criacao')) return listagemDesign;
    return listagemTodas;
  };

  it('varre as 3 categorias aprovadas e junta os projetos sem repetir', async () => {
    // 30 min: em todas as amostras o projeto mais antigo da página já passou disso, então não pagina.
    const { fonte, chamadas } = contexto(porCategoria, { idadeMaxHoras: 0.5 });
    const oportunidades = await fonte.listar();

    expect(chamadas).toEqual(CATEGORIAS.map((categoria) => urlListagem(categoria, 1)));
    const ids = oportunidades.map((o) => o.idExterno);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('pagina enquanto ainda houver projetos dentro da idade máxima, até o teto', async () => {
    const { fonte, chamadas } = contexto(porCategoria, { idadeMaxHoras: 24 * 30 });
    await fonte.listar();
    expect(chamadas).toHaveLength(CATEGORIAS.length * MAX_PAGINAS_POR_CATEGORIA);
  });

  it('para de paginar quando a página traz menos de 10 projetos', async () => {
    const curta = listagemWeb.replace(/<li class="[^"]*result-item[^"]*" data-id="787850"[\s\S]*?<\/li>/, '');
    const { fonte, chamadas } = contexto(() => curta, { idadeMaxHoras: 24 * 30 });
    await fonte.listar();
    expect(chamadas).toHaveLength(CATEGORIAS.length);
  });

  it('uma categoria com erro não derruba as outras', async () => {
    const { fonte, avisos } = contexto(
      (url) => {
        if (url.includes('design-e-criacao')) throw new ErroColeta('HTTP 503', { fonte: '99freelas', etapa: 'listar', url });
        return porCategoria(url);
      },
      { idadeMaxHoras: 1 },
    );
    const oportunidades = await fonte.listar();
    expect(oportunidades.length).toBeGreaterThan(0);
    expect(avisos.some((aviso) => aviso.includes('HTTP 503'))).toBe(true);
  });

  it('falha quando todas as categorias falham', async () => {
    const { fonte } = contexto((url) => {
      throw new ErroColeta('HTTP 403', { fonte: '99freelas', etapa: 'listar', url });
    });
    await expect(fonte.listar()).rejects.toThrow(/todas as categorias falharam.*HTTP 403/);
  });

  it('detecta mudança de layout (itens na página, nenhum reconhecível)', async () => {
    const semLinks = listagemWeb.replace(/<h1 class="title">[\s\S]*?<\/h1>/g, '');
    const { fonte } = contexto(() => semLinks);
    await expect(fonte.listar()).rejects.toThrow(/o layout pode ter mudado/);
  });

  it('detalhar abre a URL do projeto e completa os dados', async () => {
    const { fonte, chamadas } = contexto(() => fixture('detalhe-787805'));
    const parcial = parsearListagem(listagemWeb).oportunidades.find((o) => o.idExterno === '787805')!;
    const completo = await fonte.detalhar(parcial);
    expect(chamadas).toEqual([parcial.url]);
    expect(completo.orcamentoTexto).toBe('Aberto');
  });

  it('detalhar com página irreconhecível vira erro com contexto', async () => {
    const { fonte } = contexto(() => '<html></html>');
    const parcial = parsearListagem(listagemWeb).oportunidades[0];
    await expect(fonte.detalhar(parcial)).rejects.toThrow(/\[99freelas\] detalhar \d+: falha ao ler o detalhe/);
  });
});
