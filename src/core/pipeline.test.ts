import { describe, expect, it } from 'vitest';
import { CONFIGURACOES_PADRAO } from './config';
import type { FabricaFonte } from './coleta/fonte';
import type { ClienteHttp } from './coleta/http';
import { registradorSilencioso } from './log';
import {
  MAX_DETALHES_POR_VARREDURA,
  executarVarredura,
  resumoForaDaJanela,
  verificarCotaActions,
  removerRepetidos,
  type RepositorioVarredura,
  type ResultadoSaudeFonte,
  type ResumoVarredura,
} from './pipeline';
import type { ModeloIA, PedidoJson } from './ia/modelo';
import { ErroCotaIA } from './ia/modelo';
import type { Notificador } from './push/envio';
import type { MensagemPush } from './push/mensagens';
import type { AnaliseIA, OportunidadeBruta } from './tipos';
import { perfilFreelancer } from '@/modalidades/freelancer/perfil';

const AGORA = new Date('2026-09-28T21:00:00Z');
const horasAtras = (horas: number) => new Date(AGORA.getTime() - horas * 3_600_000);

const projeto = (fonte: string, id: string, extra: Partial<OportunidadeBruta> = {}): OportunidadeBruta => ({
  fonte,
  idExterno: id,
  url: `https://exemplo.com/${fonte}/${id}`,
  titulo: `Projeto ${id}`,
  descricao: 'descrição da listagem',
  publicadoEm: horasAtras(1),
  numPropostas: 2,
  ...extra,
});

function repositorioEmMemoria(existentes: Record<string, string[]> = {}, inativas: string[] = []) {
  const estado = {
    varreduras: [] as { id: string; origem: string; resumo?: ResumoVarredura }[],
    saude: new Map<string, { falhas: number; ultimo: ResultadoSaudeFonte }>(),
    salvas: [] as OportunidadeBruta[],
    consultasDedup: [] as { fonte: string; ids: string[] }[],
    analises: new Map<string, AnaliseIA>(),
    usoIA: 0,
    notificadas: new Set<string>(),
    /** Varreduras anteriores do mês (fora deste repositório em memória), com a duração em segundos. */
    duracoesAnteriores: [] as number[],
  };
  const idDe = (o: OportunidadeBruta) => `${o.fonte}:${o.idExterno}`;
  const repositorio: RepositorioVarredura = {
    async iniciarVarredura(origem) {
      const id = `v${estado.varreduras.length + 1}`;
      estado.varreduras.push({ id, origem });
      return id;
    },
    async finalizarVarredura(id, resumo) {
      estado.varreduras.find((v) => v.id === id)!.resumo = resumo;
    },
    async fontesInativas() {
      return new Set(inativas);
    },
    async registrarSaudeFonte(fonte, resultado) {
      const falhas = resultado.sucesso ? 0 : (estado.saude.get(fonte)?.falhas ?? 0) + 1;
      estado.saude.set(fonte, { falhas, ultimo: resultado });
      return falhas;
    },
    async idsExistentes(fonte, ids) {
      estado.consultasDedup.push({ fonte, ids });
      return new Set(ids.filter((id) => existentes[fonte]?.includes(id)));
    },
    async salvarPendentes(_modalidade, oportunidades) {
      estado.salvas.push(...oportunidades);
      return oportunidades.length;
    },
    async listarPendentes(_modalidade, limite) {
      return estado.salvas
        .filter((o) => !estado.analises.has(idDe(o)))
        .slice(0, limite)
        .map((oportunidade) => ({ id: idDe(oportunidade), oportunidade }));
    },
    async salvarAnalises(analises) {
      for (const { id, analise } of analises) estado.analises.set(id, analise);
      return analises.length;
    },
    async usoIAHoje() {
      return estado.usoIA;
    },
    async registrarUsoIA(quantidade) {
      estado.usoIA += quantidade;
      return estado.usoIA;
    },
    async contextoTriagem() {
      return { portfolio: [], feedbacks: [] };
    },
    async listarNotificaveis(_modalidade, notaMinima) {
      return estado.salvas
        .filter((o) => {
          const analise = estado.analises.get(idDe(o));
          return analise?.veredito === 'encaixa' && analise.nota >= notaMinima && !estado.notificadas.has(idDe(o));
        })
        .map((o) => ({
          id: idDe(o),
          titulo: o.titulo,
          nota: estado.analises.get(idDe(o))!.nota,
          fonte: o.fonte,
          numPropostas: o.numPropostas ?? null,
          publicadoEm: o.publicadoEm ?? null,
          orcamentoTexto: o.orcamentoTexto ?? null,
          orcamentoMin: o.orcamentoMin ?? null,
          orcamentoMax: o.orcamentoMax ?? null,
        }));
    },
    async marcarNotificadas(ids) {
      for (const id of ids) estado.notificadas.add(id);
    },
    async duracoesDoMes() {
      return [
        ...estado.duracoesAnteriores.map((duracaoSeg, i) => ({ id: `antiga-${i}`, duracaoSeg })),
        ...estado.varreduras.map((v) => ({ id: v.id, duracaoSeg: v.resumo?.duracaoSeg ?? null })),
      ];
    },
  };
  return { repositorio, estado };
}

function fonteFalsa(
  id: string,
  listagem: OportunidadeBruta[] | Error,
  opcoes: { falharDetalhe?: (o: OportunidadeBruta) => boolean } = {},
) {
  const detalhadas: string[] = [];
  const fabrica: FabricaFonte = {
    id,
    nome: id,
    modalidade: 'freelancer',
    criar: () => ({
      id,
      nome: id,
      modalidade: 'freelancer',
      async listar() {
        if (listagem instanceof Error) throw listagem;
        return listagem;
      },
      async detalhar(parcial) {
        detalhadas.push(parcial.idExterno);
        if (opcoes.falharDetalhe?.(parcial)) throw new Error(`[${id}] detalhar ${parcial.idExterno}: HTTP 500`);
        return { ...parcial, descricao: 'descrição completa', orcamentoTexto: 'Aberto' };
      },
    }),
  };
  return { fabrica, detalhadas };
}

const httpNulo: ClienteHttp = {
  obterHtml: async () => {
    throw new Error('não deveria ser chamado');
  },
};

function executar(
  fontes: FabricaFonte[],
  repositorio: RepositorioVarredura,
  modelo?: ModeloIA,
  limiteDiarioIA = 200,
  notificador?: Notificador,
) {
  return executarVarredura({
    origem: 'manual',
    modalidade: 'freelancer',
    fontes,
    config: { ...CONFIGURACOES_PADRAO, limiteDiarioIA },
    repositorio,
    http: httpNulo,
    log: registradorSilencioso,
    agora: () => AGORA,
    triagem: modelo ? { modelo, perfil: perfilFreelancer } : undefined,
    notificacao: notificador ? { notificador, nomeFonte: (id) => `Fonte ${id.toUpperCase()}` } : undefined,
  });
}

/** Notificador falso: registra as mensagens e simula `inscricoes` aparelhos inscritos. */
function notificadorFalso(inscricoes = 1) {
  const mensagens: MensagemPush[] = [];
  const notificador: Notificador = {
    async enviar(mensagem) {
      mensagens.push(mensagem);
      return { inscricoes, entregues: inscricoes, removidas: 0, falhas: 0 };
    },
  };
  return { notificador, mensagens };
}

/** Modelo falso: responde "encaixa" com nota 80 para cada projeto do lote. */
function modeloFalso(comportamento: (pedido: PedidoJson, chamada: number) => string | Error = responderTudo) {
  const pedidos: PedidoJson[] = [];
  const modelo: ModeloIA = {
    nome: 'modelo-falso',
    async gerarJson(pedido) {
      pedidos.push(pedido);
      const resposta = comportamento(pedido, pedidos.length);
      if (resposta instanceof Error) throw resposta;
      return { texto: resposta, modelo: 'modelo-falso' };
    },
    async gerarTexto() {
      return { texto: '', modelo: 'modelo-falso' };
    },
  };
  return { modelo, pedidos };
}

function idsDoPedido(pedido: PedidoJson): string[] {
  const json = pedido.usuario.slice(pedido.usuario.indexOf('['));
  return (JSON.parse(json) as { id: string }[]).map((projeto) => projeto.id);
}

function responderTudo(pedido: PedidoJson): string {
  return JSON.stringify({
    analises: idsDoPedido(pedido).map((id) => ({
      idExterno: id,
      veredito: 'encaixa',
      nota: 80,
      motivo: 'Landing page de divulgação.',
      escopoResumido: 'Página de vendas para curso online',
      complexidade: 'simples',
      casePortfolio: null,
      alertas: [],
    })),
  });
}

describe('pipeline até a deduplicação', () => {
  it('registra, lista, deduplica, pré-filtra, detalha e salva como pendente', async () => {
    const { repositorio, estado } = repositorioEmMemoria({ a: ['1'] });
    const { fabrica, detalhadas } = fonteFalsa('a', [
      projeto('a', '1'), // já está no banco
      projeto('a', '2'),
      projeto('a', '3', { publicadoEm: horasAtras(30) }), // antigo
      projeto('a', '4', { numPropostas: 50 }), // lotado
      projeto('a', '5'),
    ]);

    const { resumo, porFonte } = await executar([fabrica], repositorio);

    expect(detalhadas.sort()).toEqual(['2', '5']);
    expect(estado.salvas.map((o) => o.idExterno).sort()).toEqual(['2', '5']);
    expect(estado.salvas.every((o) => o.descricao === 'descrição completa')).toBe(true);
    expect(porFonte[0]).toMatchObject({ listadas: 5, jaVistas: 1, descartadasNoPrefiltro: 2, detalhadas: 2, salvas: 2 });
    expect(resumo).toMatchObject({ status: 'concluida', coletadas: 5, novas: 2, analisadas: 0, erro: null });
    expect(estado.varreduras).toEqual([{ id: 'v1', origem: 'manual', resumo }]);
    expect(estado.saude.get('a')).toEqual({ falhas: 0, ultimo: { sucesso: true } });
  });

  it('projeto já visto nunca é detalhado de novo', async () => {
    const { repositorio } = repositorioEmMemoria({ a: ['1', '2'] });
    const { fabrica, detalhadas } = fonteFalsa('a', [projeto('a', '1'), projeto('a', '2')]);
    const { resumo } = await executar([fabrica], repositorio);
    expect(detalhadas).toEqual([]);
    expect(resumo.novas).toBe(0);
  });

  it('remove repetidos da própria listagem antes de consultar o banco', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { fabrica } = fonteFalsa('a', [projeto('a', '1'), projeto('a', '1'), projeto('a', '2')]);
    await executar([fabrica], repositorio);
    expect(estado.consultasDedup).toEqual([{ fonte: 'a', ids: ['1', '2'] }]);
    expect(estado.salvas).toHaveLength(2);
  });

  it('a falha de uma fonte não derruba as outras e fica registrada na saúde', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const quebrada = fonteFalsa('quebrada', new Error('HTTP 503'));
    const boa = fonteFalsa('boa', [projeto('boa', '1')]);

    const { resumo, porFonte } = await executar([quebrada.fabrica, boa.fabrica], repositorio);

    expect(resumo.status).toBe('concluida');
    expect(resumo.erro).toBe('quebrada: HTTP 503');
    expect(estado.salvas.map((o) => o.idExterno)).toEqual(['1']);
    expect(porFonte.map((m) => [m.fonte, m.erro ?? null])).toEqual([
      ['quebrada', 'HTTP 503'],
      ['boa', null],
    ]);
    expect(estado.saude.get('quebrada')).toEqual({ falhas: 1, ultimo: { sucesso: false, erro: 'HTTP 503' } });
  });

  it('conta falhas consecutivas e zera no primeiro sucesso', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const quebrada = fonteFalsa('x', new Error('fora do ar'));
    await executar([quebrada.fabrica], repositorio);
    await executar([quebrada.fabrica], repositorio);
    await executar([quebrada.fabrica], repositorio);
    expect(estado.saude.get('x')?.falhas).toBe(3);

    await executar([fonteFalsa('x', []).fabrica], repositorio);
    expect(estado.saude.get('x')?.falhas).toBe(0);
  });

  it('varredura falha quando todas as fontes falham', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { resumo } = await executar([fonteFalsa('x', new Error('fora do ar')).fabrica], repositorio);
    expect(resumo.status).toBe('falhou');
  });

  it('pula fontes desativadas no painel', async () => {
    const { repositorio, estado } = repositorioEmMemoria({}, ['a']);
    const { fabrica } = fonteFalsa('a', [projeto('a', '1')]);
    const { porFonte } = await executar([fabrica], repositorio);
    expect(porFonte).toEqual([]);
    expect(estado.salvas).toEqual([]);
  });

  it('se um detalhe falha, salva com os dados da listagem', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { fabrica } = fonteFalsa('a', [projeto('a', '1'), projeto('a', '2')], {
      falharDetalhe: (o) => o.idExterno === '1',
    });
    const { porFonte } = await executar([fabrica], repositorio);
    expect(porFonte[0]).toMatchObject({ detalhadas: 1, falhasDetalhe: 1, salvas: 2 });
    expect(estado.salvas.find((o) => o.idExterno === '1')?.descricao).toBe('descrição da listagem');
  });

  it('se todos os detalhes falham, a fonte é marcada como falha (layout mudou?)', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { fabrica } = fonteFalsa('a', [projeto('a', '1')], { falharDetalhe: () => true });
    const { porFonte } = await executar([fabrica], repositorio);
    expect(porFonte[0].erro).toMatch(/todas as 1 páginas de detalhe falharam/);
    expect(estado.salvas).toEqual([]);
  });

  it('respeita o teto de detalhes por varredura, priorizando os mais recentes', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const listagem = Array.from({ length: MAX_DETALHES_POR_VARREDURA + 5 }, (_, i) =>
      projeto('a', String(i), { publicadoEm: new Date(AGORA.getTime() - i * 60_000) }),
    );
    const { fabrica, detalhadas } = fonteFalsa('a', listagem);
    const { porFonte } = await executar([fabrica], repositorio);

    expect(detalhadas).toHaveLength(MAX_DETALHES_POR_VARREDURA);
    expect(detalhadas).not.toContain(String(MAX_DETALHES_POR_VARREDURA + 4)); // o mais antigo fica para depois
    expect(porFonte[0].adiadas).toBe(5);
    expect(estado.salvas).toHaveLength(MAX_DETALHES_POR_VARREDURA);
  });

  it('erro no banco durante a varredura fecha como falhou, com o motivo', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    repositorio.fontesInativas = async () => {
      throw new Error('[banco] ler fontes inativas: timeout');
    };
    const { resumo } = await executar([fonteFalsa('a', []).fabrica], repositorio);
    expect(resumo).toMatchObject({ status: 'falhou', erro: '[banco] ler fontes inativas: timeout' });
    expect(estado.varreduras[0].resumo?.status).toBe('falhou');
  });
});

describe('removerRepetidos', () => {
  it('mantém a primeira ocorrência de cada fonte + id', () => {
    const lista = [projeto('a', '1'), projeto('b', '1'), projeto('a', '1', { titulo: 'repetido' })];
    expect(removerRepetidos(lista).map((o) => `${o.fonte}:${o.idExterno}:${o.titulo}`)).toEqual([
      'a:1:Projeto 1',
      'b:1:Projeto 1',
    ]);
  });
});

describe('pipeline com triagem por IA', () => {
  const listagem = (n: number) =>
    Array.from({ length: n }, (_, i) => projeto('a', String(i), { publicadoEm: new Date(AGORA.getTime() - i * 60_000) }));

  it('analisa os pendentes em lotes e salva as análises', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { modelo, pedidos } = modeloFalso();
    const { resumo } = await executar([fonteFalsa('a', listagem(25)).fabrica], repositorio, modelo);

    expect(pedidos.map((pedido) => idsDoPedido(pedido).length)).toEqual([20, 5]); // tamanhoLote = 20
    expect(estado.analises.size).toBe(25);
    expect(estado.usoIA).toBe(2);
    expect(resumo).toMatchObject({ novas: 25, analisadas: 25, requisicoesIa: 2, status: 'concluida' });
  });

  it('o prompt de sistema traz o critério do perfil e o schema vai junto', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { modelo, pedidos } = modeloFalso();
    await executar([fonteFalsa('a', listagem(1)).fabrica], repositorio, modelo);
    expect(pedidos[0].sistema).toContain('Julgue pelo SIGNIFICADO DO PEDIDO');
    expect(pedidos[0].schemaJson).toMatchObject({ required: ['analises'] });
  });

  it('sem IA configurada, só coleta: tudo fica pendente', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { resumo } = await executar([fonteFalsa('a', listagem(3)).fabrica], repositorio);
    expect(resumo).toMatchObject({ novas: 3, analisadas: 0, requisicoesIa: 0 });
    expect(estado.analises.size).toBe(0);
  });

  it('respeita o limite diário: não faz requisição quando a cota do dia acabou', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    estado.usoIA = 200;
    const { modelo, pedidos } = modeloFalso();
    const { resumo, triagem } = await executar([fonteFalsa('a', listagem(5)).fabrica], repositorio, modelo, 200);

    expect(pedidos).toHaveLength(0);
    expect(resumo).toMatchObject({ analisadas: 0, requisicoesIa: 0, status: 'concluida', erro: null });
    expect(triagem?.parada?.motivo).toBe('limite_diario');
  });

  it('para no 429 do Gemini e deixa o resto pendente, sem marcar a varredura como falha', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { modelo, pedidos } = modeloFalso((pedido, chamada) =>
      chamada === 1 ? responderTudo(pedido) : new ErroCotaIA('Gemini recusou por cota (429)'),
    );
    const { resumo, triagem } = await executar([fonteFalsa("a", listagem(40)).fabrica], repositorio, modelo);

    expect(pedidos).toHaveLength(2);
    expect(estado.analises.size).toBe(20);
    expect(triagem?.naoAnalisados).toBe(20);
    expect(resumo).toMatchObject({ status: 'concluida', analisadas: 20, requisicoesIa: 2, erro: null });
  });

  it('pendentes de varreduras anteriores entram primeiro', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    estado.salvas.push(projeto('a', 'antigo'));
    const { modelo, pedidos } = modeloFalso();
    await executar([fonteFalsa('a', [projeto('a', 'novo')]).fabrica], repositorio, modelo);

    const titulos = JSON.parse(pedidos[0].usuario.slice(pedidos[0].usuario.indexOf('['))).map(
      (p: { titulo: string }) => p.titulo,
    );
    expect(titulos).toEqual(['Projeto antigo', 'Projeto novo']);
  });

  it('erro inesperado do modelo fica registrado no resumo da varredura', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { modelo } = modeloFalso(() => new Error('Gemini respondeu HTTP 500'));
    const { resumo } = await executar([fonteFalsa('a', listagem(2)).fabrica], repositorio, modelo);
    expect(resumo.status).toBe('concluida');
    expect(resumo.erro).toBe('ia: Gemini respondeu HTTP 500');
  });
});

describe('pipeline: notificações (etapa 9)', () => {
  const listagem = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      projeto('a', String(i), { titulo: `Site ${i}`, publicadoEm: new Date(AGORA.getTime() - (i + 1) * 60_000) }),
    );
  const notaPorId = (notas: Record<string, number>) => (pedido: PedidoJson) =>
    JSON.stringify({
      analises: idsDoPedido(pedido).map((id) => ({
        idExterno: id,
        veredito: (notas[String(Number(id.slice(1)) - 1)] ?? 0) >= 50 ? 'encaixa' : 'nao_encaixa',
        nota: notas[String(Number(id.slice(1)) - 1)] ?? 10,
        motivo: 'Site de divulgação.',
        escopoResumido: 'Site institucional simples',
        complexidade: 'simples',
        casePortfolio: null,
        alertas: [],
      })),
    });

  it('notifica só o que encaixa com nota ≥ notaMinimaNotificacao (70), no formato da seção 10', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { modelo } = modeloFalso(notaPorId({ '0': 86, '1': 69, '2': 20 }));
    const { notificador, mensagens } = notificadorFalso();
    const { resumo } = await executar([fonteFalsa('a', listagem(3)).fabrica], repositorio, modelo, 200, notificador);

    expect(mensagens).toEqual([
      {
        titulo: '⭐ 86 · Site 0',
        corpo: 'Fonte A · 2 propostas · há 1 min · Aberto',
        url: '/oportunidades/a:0',
        tag: 'oportunidade-a:0',
      },
    ]);
    expect(resumo.notificadas).toBe(1);
    expect([...estado.notificadas]).toEqual(['a:0']);
  });

  it('mais de 3 notificáveis viram uma notificação só, que abre a lista', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { modelo } = modeloFalso(notaPorId({ '0': 75, '1': 91, '2': 80, '3': 72, '4': 88 }));
    const { notificador, mensagens } = notificadorFalso();
    const { resumo } = await executar([fonteFalsa('a', listagem(5)).fabrica], repositorio, modelo, 200, notificador);

    expect(mensagens).toHaveLength(1);
    expect(mensagens[0]).toMatchObject({
      titulo: '5 novas oportunidades, melhor nota 91',
      url: '/oportunidades?veredito=encaixa&ordem=nota',
    });
    expect(resumo.notificadas).toBe(5);
  });

  it('não notifica de novo o que já foi notificado', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { modelo } = modeloFalso(notaPorId({ '0': 90 }));
    const { notificador, mensagens } = notificadorFalso();
    await executar([fonteFalsa('a', listagem(1)).fabrica], repositorio, modelo, 200, notificador);
    await executar([], repositorio, modelo, 200, notificador);
    expect(mensagens).toHaveLength(1);
  });

  it('sem aparelho inscrito, nada é marcado como notificado', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    const { modelo } = modeloFalso(notaPorId({ '0': 90 }));
    const { notificador } = notificadorFalso(0);
    const { resumo } = await executar([fonteFalsa('a', listagem(1)).fabrica], repositorio, modelo, 200, notificador);
    expect(resumo.notificadas).toBe(0);
    expect(estado.notificadas.size).toBe(0);
  });

  it('falha no envio não derruba a varredura', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { modelo } = modeloFalso(notaPorId({ '0': 90 }));
    const notificador: Notificador = {
      enviar: async () => {
        throw new Error('serviço de push fora do ar');
      },
    };
    const { resumo } = await executar([fonteFalsa('a', listagem(1)).fabrica], repositorio, modelo, 200, notificador);
    expect(resumo).toMatchObject({ status: 'concluida', analisadas: 1, notificadas: 0 });
  });

  it('avisa por push uma única vez quando uma fonte chega a 3 falhas seguidas', async () => {
    const { repositorio } = repositorioEmMemoria();
    const { notificador, mensagens } = notificadorFalso();
    const quebrada = fonteFalsa('b', new Error('HTTP 503')).fabrica;
    for (let i = 0; i < 4; i += 1) await executar([quebrada], repositorio, undefined, 200, notificador);

    expect(mensagens.map((mensagem) => mensagem.titulo)).toEqual(['⚠️ b parou de responder']);
    expect(mensagens[0]).toMatchObject({ url: '/fontes', corpo: '3 varreduras seguidas falharam. Veja os detalhes em Fontes.' });
  });
});

// 1.599 execuções de 1 min = 1.599 min; a cota é 2.000 e o alerta sai em 1.600 (80%).
const quaseNoLimite = () => Array.from({ length: 1599 }, () => 30);

describe('pipeline: alerta de consumo do GitHub Actions (seção 6)', () => {
  it('avisa por push quando a varredura faz o mês cruzar 80% da cota', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    estado.duracoesAnteriores = quaseNoLimite();
    const { notificador, mensagens } = notificadorFalso();
    await executar([], repositorio, undefined, 200, notificador);

    expect(mensagens).toEqual([
      {
        titulo: '⚠️ GitHub Actions em 80% da cota do mês',
        corpo: '1.600 de 2.000 minutos usados. Se passar de 100%, as varreduras param até o mês virar.',
        url: '/fontes',
        tag: 'cota-actions',
      },
    ]);
  });

  it('avisa uma vez só: as varreduras seguintes do mês não repetem o alerta', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    estado.duracoesAnteriores = quaseNoLimite();
    const { notificador, mensagens } = notificadorFalso();
    await executar([], repositorio, undefined, 200, notificador);
    await executar([], repositorio, undefined, 200, notificador);
    await executar([], repositorio, undefined, 200, notificador);
    expect(mensagens.filter((m) => m.tag === 'cota-actions')).toHaveLength(1);
  });

  it('abaixo de 80% não avisa', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    estado.duracoesAnteriores = Array.from({ length: 100 }, () => 150);
    const { notificador, mensagens } = notificadorFalso();
    await executar([], repositorio, undefined, 200, notificador);
    expect(mensagens).toEqual([]);
  });

  it('falha ao ler o consumo não derruba a varredura', async () => {
    const { repositorio } = repositorioEmMemoria();
    repositorio.duracoesDoMes = async () => {
      throw new Error('banco fora do ar');
    };
    const { notificador } = notificadorFalso();
    const { resumo } = await executar([], repositorio, undefined, 200, notificador);
    expect(resumo.status).toBe('concluida');
  });
});

describe('verificarCotaActions', () => {
  it('ignora a própria varredura no "antes" e conta no "depois"', async () => {
    const { repositorio, estado } = repositorioEmMemoria();
    estado.duracoesAnteriores = quaseNoLimite();
    const id = await repositorio.iniciarVarredura('agendada', AGORA);
    await repositorio.finalizarVarredura(id, { ...resumoForaDaJanela(), duracaoSeg: 40 }, AGORA);
    expect(await verificarCotaActions({ repositorio, idVarredura: id, agora: AGORA, log: registradorSilencioso })).toBe(true);
  });

});
