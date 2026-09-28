import * as cheerio from 'cheerio';
import type { ContextoFonte, FabricaFonte } from '@/core/coleta/fonte';
import { ErroColeta } from '@/core/coleta/http';
import { oportunidadeBrutaSchema } from '@/core/coleta/validacao';
import type { FonteAdapter, OportunidadeBruta } from '@/core/tipos';

/**
 * Fonte 99Freelas (investigação em docs/investigacao-99freelas.md).
 * Só páginas públicas, sem login. Se o site mudar de layout, ajuste os SELETORES abaixo.
 */

// ---------------------------------------------------------------------------
// Seletores e URLs (tudo que depende do HTML do site fica aqui)
// ---------------------------------------------------------------------------
export const SELETORES = {
  itemListagem: 'li.result-item[data-id]',
  tituloLink: 'h1.title a',
  informacoes: 'p.information',
  publicadoEm: 'b.datetime[cp-datetime]',
  descricaoListagem: '.description[data-content]',
  notaCliente: '.avaliacoes-star[data-score]',
  textoAvaliacoes: '.avaliacoes-text',
  descricaoDetalhe: '.project-description',
  linhasInfoDetalhe: 'tr:has(> th):has(> td)',
} as const;

export const ID_FONTE = '99freelas';
export const URL_BASE = 'https://www.99freelas.com.br';

/** Categorias aprovadas na fase 4. As subcategorias "Outra" de cada uma entram junto. */
export const CATEGORIAS = ['web-mobile-e-software', 'design-e-criacao', 'vendas-e-marketing'] as const;

/** Teto de páginas por categoria numa varredura (10 projetos por página). */
export const MAX_PAGINAS_POR_CATEGORIA = 5;

export function urlListagem(categoria: string, pagina: number): string {
  const url = new URL('/projects', URL_BASE);
  url.searchParams.set('order', 'mais-recentes');
  url.searchParams.set('categoria', categoria);
  if (pagina > 1) url.searchParams.set('page', String(pagina));
  return url.toString();
}

// ---------------------------------------------------------------------------
// Conversões
// ---------------------------------------------------------------------------

/** Converte o HTML de uma descrição (com <br/>) em texto com quebras de linha. */
export function htmlParaTexto(html: string): string {
  const comQuebras = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
  const texto = cheerio.load(`<div>${comQuebras}</div>`)('div').first().text();
  return texto
    .replace(/\r/g, '')
    .split('\n')
    .map((linha) => linha.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function limparEspacos(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** "1.234,56" → 1234.56 */
function valorEmReais(texto: string): number | undefined {
  const valor = Number(texto.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(valor) ? valor : undefined;
}

/**
 * Interpreta o orçamento do detalhe. "Aberto" e "A combinar" são neutros (sem min/max).
 * Formatos com valores: "R$ 500,00 - R$ 1.000,00", "Até R$ 500,00", "A partir de R$ 300,00", "R$ 800,00".
 */
export function interpretarOrcamento(texto: string): { orcamentoMin?: number; orcamentoMax?: number } {
  const valores = [...texto.matchAll(/R\$\s*([\d.]+(?:,\d{1,2})?)/gi)]
    .map((trecho) => valorEmReais(trecho[1]))
    .filter((valor): valor is number => valor !== undefined);

  if (valores.length === 0) return {};
  if (valores.length >= 2) {
    return { orcamentoMin: Math.min(...valores), orcamentoMax: Math.max(...valores) };
  }
  const [valor] = valores;
  if (/at[ée]/i.test(texto)) return { orcamentoMax: valor };
  if (/a partir|m[ií]nimo|acima/i.test(texto)) return { orcamentoMin: valor };
  return { orcamentoMin: valor, orcamentoMax: valor };
}

function numeroApos(rotulo: string, texto: string): number | undefined {
  const encontrado = texto.match(new RegExp(`${rotulo}:\\s*(\\d+)`, 'i'));
  return encontrado ? Number(encontrado[1]) : undefined;
}

// ---------------------------------------------------------------------------
// Parsing da listagem
// ---------------------------------------------------------------------------

export interface ResultadoListagem {
  oportunidades: OportunidadeBruta[];
  /** Itens que existiam na página mas não puderam ser lidos (layout inesperado). */
  ignorados: { idExterno: string; motivo: string }[];
  /** Quantos itens a página tinha no total. */
  totalItens: number;
}

export function parsearListagem(html: string): ResultadoListagem {
  const $ = cheerio.load(html);
  const itens = $(SELETORES.itemListagem);
  const oportunidades: OportunidadeBruta[] = [];
  const ignorados: ResultadoListagem['ignorados'] = [];

  itens.each((_, elemento) => {
    const item = $(elemento);
    const idExterno = String(item.attr('data-id') ?? '').trim();
    try {
      const link = item.find(SELETORES.tituloLink).first();
      const href = link.attr('href');
      if (!href) throw new Error('link do projeto ausente');

      const url = new URL(href, URL_BASE);
      url.search = '';

      const informacoes = limparEspacos(item.find(SELETORES.informacoes).first().text());
      const subcategoria = limparEspacos(informacoes.split('|')[0] ?? '');
      const publicadoMs = Number(item.find(SELETORES.publicadoEm).first().attr('cp-datetime'));
      const nota = Number(item.find(SELETORES.notaCliente).first().attr('data-score'));
      const textoAvaliacoes = limparEspacos(item.find(SELETORES.textoAvaliacoes).first().text());
      const numAvaliacoes = /sem feedback/i.test(textoAvaliacoes)
        ? 0
        : Number(textoAvaliacoes.match(/(\d+)\s+avalia/i)?.[1] ?? Number.NaN);

      const bruta = {
        fonte: ID_FONTE,
        idExterno,
        url: url.toString(),
        titulo: limparEspacos(link.text()),
        descricao: htmlParaTexto(item.find(SELETORES.descricaoListagem).first().attr('data-content') ?? ''),
        categoria: subcategoria || undefined,
        publicadoEm: Number.isFinite(publicadoMs) && publicadoMs > 0 ? new Date(publicadoMs) : undefined,
        numPropostas: numeroApos('Propostas', informacoes),
        numInteressados: numeroApos('Interessados', informacoes),
        cliente: {
          // Sem avaliações a nota "0.0" não significa cliente ruim, só cliente novo: fica indefinida.
          avaliacao: Number.isFinite(nota) && numAvaliacoes > 0 ? nota : undefined,
          numAvaliacoes: Number.isFinite(numAvaliacoes) ? numAvaliacoes : undefined,
        },
      };

      oportunidades.push(oportunidadeBrutaSchema.parse(bruta));
    } catch (erro) {
      ignorados.push({ idExterno: idExterno || '?', motivo: erro instanceof Error ? erro.message : String(erro) });
    }
  });

  return { oportunidades, ignorados, totalItens: itens.length };
}

// ---------------------------------------------------------------------------
// Parsing do detalhe
// ---------------------------------------------------------------------------

export function parsearDetalhe(html: string, parcial: OportunidadeBruta): OportunidadeBruta {
  const $ = cheerio.load(html);

  const informacoes = new Map<string, string>();
  $(SELETORES.linhasInfoDetalhe).each((_, linha) => {
    const rotulo = limparEspacos($(linha).children('th').first().text()).replace(/:$/, '').toLowerCase();
    const valor = limparEspacos($(linha).children('td').first().text());
    if (rotulo) informacoes.set(rotulo, valor);
  });

  const descricaoHtml = $(SELETORES.descricaoDetalhe).first().html();
  const descricao = descricaoHtml ? htmlParaTexto(descricaoHtml) : '';
  const orcamentoTexto = informacoes.get('orçamento') || undefined;
  const categoria = [informacoes.get('categoria'), informacoes.get('subcategoria')].filter(Boolean).join(' › ');
  const inteiro = (rotulo: string) => {
    const valor = Number(informacoes.get(rotulo));
    return informacoes.has(rotulo) && Number.isInteger(valor) ? valor : undefined;
  };

  if (!descricao && !orcamentoTexto && informacoes.size === 0) {
    throw new Error('página de detalhe sem descrição nem informações reconhecíveis');
  }

  return oportunidadeBrutaSchema.parse({
    ...parcial,
    descricao: descricao || parcial.descricao,
    categoria: categoria || parcial.categoria,
    orcamentoTexto,
    ...(orcamentoTexto ? interpretarOrcamento(orcamentoTexto) : {}),
    numPropostas: inteiro('propostas') ?? parcial.numPropostas,
    numInteressados: inteiro('interessados') ?? parcial.numInteressados,
  });
}

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------

export function criarFonte99Freelas(contexto: ContextoFonte): FonteAdapter {
  const { http, log } = contexto;

  async function listarCategoria(categoria: string, limite: Date): Promise<OportunidadeBruta[]> {
    const encontradas: OportunidadeBruta[] = [];

    for (let pagina = 1; pagina <= MAX_PAGINAS_POR_CATEGORIA; pagina += 1) {
      const url = urlListagem(categoria, pagina);
      const html = await http.obterHtml(url, { fonte: ID_FONTE, etapa: `listar ${categoria} p.${pagina}` });
      const { oportunidades, ignorados, totalItens } = parsearListagem(html);

      for (const item of ignorados) {
        log.aviso(`[${ID_FONTE}] listar ${categoria}: item ${item.idExterno} ignorado (${item.motivo})`);
      }
      if (totalItens > 0 && oportunidades.length === 0) {
        throw new ErroColeta('nenhum projeto reconhecido na página; o layout pode ter mudado', {
          fonte: ID_FONTE,
          etapa: `listar ${categoria}`,
          url,
        });
      }

      encontradas.push(...oportunidades);

      const maisAntigo = oportunidades.at(-1)?.publicadoEm;
      const acabou = totalItens < 10;
      if (acabou || !maisAntigo || maisAntigo < limite) break;
    }

    return encontradas;
  }

  return {
    id: ID_FONTE,
    nome: '99Freelas',
    modalidade: 'freelancer',

    async listar() {
      const limite = new Date(contexto.agora().getTime() - contexto.idadeMaxHoras * 3_600_000);
      const porId = new Map<string, OportunidadeBruta>();
      const falhas: string[] = [];

      for (const categoria of CATEGORIAS) {
        try {
          for (const oportunidade of await listarCategoria(categoria, limite)) {
            porId.set(oportunidade.idExterno, oportunidade);
          }
        } catch (erro) {
          const mensagem = erro instanceof Error ? erro.message : String(erro);
          falhas.push(mensagem);
          log.erro(mensagem);
        }
      }

      if (falhas.length === CATEGORIAS.length) {
        throw new Error(`todas as categorias falharam: ${falhas[0]}`);
      }
      return [...porId.values()];
    },

    async detalhar(parcial) {
      const html = await http.obterHtml(parcial.url, { fonte: ID_FONTE, etapa: `detalhar ${parcial.idExterno}` });
      try {
        return parsearDetalhe(html, parcial);
      } catch (erro) {
        const motivo = erro instanceof Error ? erro.message : String(erro);
        throw new ErroColeta(`falha ao ler o detalhe: ${motivo}`, {
          fonte: ID_FONTE,
          etapa: `detalhar ${parcial.idExterno}`,
          url: parcial.url,
        });
      }
    },
  };
}

export const fonte99Freelas: FabricaFonte = {
  id: ID_FONTE,
  nome: '99Freelas',
  modalidade: 'freelancer',
  criar: criarFonte99Freelas,
};
