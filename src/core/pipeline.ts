import type { Configuracoes } from './config';
import type { ContextoFonte, FabricaFonte } from './coleta/fonte';
import type { ClienteHttp } from './coleta/http';
import type { CasePortfolio } from './db/portfolio';
import type { ModeloIA } from './ia/modelo';
import { montarPromptSistema, type FeedbackExemplo } from './ia/prompt';
import { analisarPendentes, type AnaliseComOrigem, type PendenteParaAnalise, type ResultadoTriagem } from './ia/triagem';
import type { Notificador } from './push/envio';
import { COTA_MENSAL_ACTIONS_MIN, cruzouLimiteActions, minutosActions } from './formato';
import { mensagemCotaActions, mensagemFonteParou, mensagensDaVarredura, type OportunidadeNotificavel } from './push/mensagens';
import type { Registrador } from './log';
import { prefiltrar } from './prefiltro';
import type { AnaliseIA, ModalidadeId, OportunidadeBruta, PerfilModalidade } from './tipos';

/**
 * Pipeline de varredura (CLAUDE.md, seção 6).
 * registrar → listar → deduplicar → pré-filtrar → detalhar → salvar como `pendente_analise` →
 * analisar em lote (pendentes mais antigos primeiro) → salvar análises → fechar.
 * A notificação (etapa 9) entra na fase 8.
 */

export type OrigemVarredura = 'agendada' | 'manual';

/** Teto de lotes enviados à IA por varredura (mantém a execução dentro de poucos minutos). */
export const MAX_LOTES_POR_VARREDURA = 5;

/** Teto de páginas de detalhe abertas por varredura; o que sobrar volta na próxima (ainda não está no banco). */
export const MAX_DETALHES_POR_VARREDURA = 40;

/** Falhas consecutivas de uma fonte que disparam o push "⚠️ [Fonte] parou de responder" (seção 6). */
export const LIMITE_FALHAS_ALERTA = 3;

export interface ResumoVarredura {
  status: 'concluida' | 'falhou' | 'fora_da_janela';
  coletadas: number;
  novas: number;
  analisadas: number;
  notificadas: number;
  requisicoesIa: number;
  erro: string | null;
  duracaoSeg: number;
}

export type ResultadoSaudeFonte = { sucesso: true } | { sucesso: false; erro: string };

/** O que o pipeline precisa do banco. A implementação real fica em core/db/varredura.ts. */
export interface RepositorioVarredura {
  iniciarVarredura(origem: OrigemVarredura, inicio: Date): Promise<string>;
  finalizarVarredura(id: string, resumo: ResumoVarredura, fim: Date): Promise<void>;
  fontesInativas(): Promise<Set<string>>;
  /** Devolve o nº de falhas consecutivas depois de registrar o resultado. */
  registrarSaudeFonte(fonte: string, resultado: ResultadoSaudeFonte, quando: Date): Promise<number>;
  idsExistentes(fonte: string, idsExternos: string[]): Promise<Set<string>>;
  salvarPendentes(modalidade: ModalidadeId, oportunidades: OportunidadeBruta[]): Promise<number>;
  /** Pendentes de análise, dos mais antigos para os mais novos. */
  listarPendentes(modalidade: ModalidadeId, limite: number): Promise<PendenteParaAnalise[]>;
  salvarAnalises(analises: AnaliseComOrigem[], quando: Date): Promise<number>;
  usoIAHoje(agora: Date): Promise<number>;
  registrarUsoIA(quantidade: number, agora: Date): Promise<number>;
  /** Portfólio ativo e os feedbacks mais recentes, para o prompt. */
  contextoTriagem(modalidade: ModalidadeId): Promise<{ portfolio: CasePortfolio[]; feedbacks: FeedbackExemplo[] }>;
  /** Encaixa, com nota ≥ mínima, status `nova`, ainda não notificadas e analisadas desde `desde`. */
  listarNotificaveis(modalidade: ModalidadeId, notaMinima: number, desde: Date): Promise<OportunidadeNotificavel[]>;
  marcarNotificadas(ids: string[]): Promise<void>;
  /** Duração de cada varredura do mês corrente (São Paulo), para estimar o consumo do Actions. */
  duracoesDoMes(agora: Date): Promise<{ id: string; duracaoSeg: number | null }[]>;
}

/** Envio de push. Sem chaves VAPID, a varredura segue sem notificar. */
export interface NotificacaoVarredura {
  notificador: Notificador;
  nomeFonte: (id: string) => string;
}

/** O que a varredura precisa para analisar com IA. Sem isso, os pendentes aguardam a próxima. */
export interface TriagemVarredura {
  modelo: ModeloIA;
  perfil: PerfilModalidade;
}

export interface EntradaVarredura {
  origem: OrigemVarredura;
  modalidade: ModalidadeId;
  fontes: FabricaFonte[];
  config: Configuracoes;
  repositorio: RepositorioVarredura;
  http: ClienteHttp;
  log: Registrador;
  triagem?: TriagemVarredura;
  notificacao?: NotificacaoVarredura;
  agora?: () => Date;
}

export interface MetricasFonte {
  fonte: string;
  listadas: number;
  jaVistas: number;
  descartadasNoPrefiltro: number;
  detalhadas: number;
  falhasDetalhe: number;
  adiadas: number;
  salvas: number;
  erro?: string;
}

/** Resumo de uma execução agendada que caiu fora da janela e não coletou nada. */
export function resumoForaDaJanela(): ResumoVarredura {
  return {
    status: 'fora_da_janela',
    coletadas: 0,
    novas: 0,
    analisadas: 0,
    notificadas: 0,
    requisicoesIa: 0,
    erro: null,
    duracaoSeg: 0,
  };
}

export interface ResultadoVarredura {
  idVarredura: string;
  resumo: ResumoVarredura;
  porFonte: MetricasFonte[];
  triagem?: ResultadoTriagem;
}

function mensagemDe(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}

/** Remove repetidos dentro da própria listagem (mesmo id listado em duas categorias, por exemplo). */
export function removerRepetidos(oportunidades: OportunidadeBruta[]): OportunidadeBruta[] {
  const vistos = new Set<string>();
  return oportunidades.filter((oportunidade) => {
    const chave = `${oportunidade.fonte}:${oportunidade.idExterno}`;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

/** Mais recentes primeiro; sem data vai para o fim. */
function porRecencia(a: OportunidadeBruta, b: OportunidadeBruta): number {
  return (b.publicadoEm?.getTime() ?? 0) - (a.publicadoEm?.getTime() ?? 0);
}

async function processarFonte(
  fabrica: FabricaFonte,
  entrada: EntradaVarredura,
  contexto: ContextoFonte,
  detalhesDisponiveis: { restantes: number },
): Promise<MetricasFonte> {
  const { repositorio, config, log, modalidade } = entrada;
  const metricas: MetricasFonte = {
    fonte: fabrica.id,
    listadas: 0,
    jaVistas: 0,
    descartadasNoPrefiltro: 0,
    detalhadas: 0,
    falhasDetalhe: 0,
    adiadas: 0,
    salvas: 0,
  };
  const fonte = fabrica.criar(contexto);

  // 2. Listar
  const listadas = removerRepetidos(await fonte.listar());
  metricas.listadas = listadas.length;

  // 3. Deduplicar contra o banco: projeto já visto nunca volta para a IA.
  const existentes = await repositorio.idsExistentes(
    fabrica.id,
    listadas.map((oportunidade) => oportunidade.idExterno),
  );
  const novas = listadas.filter((oportunidade) => !existentes.has(oportunidade.idExterno));
  metricas.jaVistas = listadas.length - novas.length;

  // 4. Pré-filtrar por critérios objetivos
  const { aprovadas, descartadas } = prefiltrar(novas, config, contexto.agora());
  metricas.descartadasNoPrefiltro = descartadas.length;

  // 5. Detalhar só as aprovadas, respeitando o teto por varredura
  const ordenadas = [...aprovadas].sort(porRecencia);
  const aDetalhar = ordenadas.slice(0, Math.max(0, detalhesDisponiveis.restantes));
  metricas.adiadas = ordenadas.length - aDetalhar.length;
  detalhesDisponiveis.restantes -= aDetalhar.length;

  const completas: OportunidadeBruta[] = [];
  for (const parcial of aDetalhar) {
    try {
      completas.push(await fonte.detalhar(parcial));
      metricas.detalhadas += 1;
    } catch (erro) {
      // Sem o detalhe, a oportunidade segue com os dados da listagem (que já trazem a descrição).
      metricas.falhasDetalhe += 1;
      log.aviso(mensagemDe(erro));
      completas.push(parcial);
    }
  }

  if (aDetalhar.length > 0 && metricas.falhasDetalhe === aDetalhar.length) {
    throw new Error(`[${fabrica.id}] todas as ${aDetalhar.length} páginas de detalhe falharam`);
  }

  // Salvar como pendente: a análise acontece depois, junto com os pendentes de varreduras anteriores
  metricas.salvas = await repositorio.salvarPendentes(modalidade, completas);
  return metricas;
}

export async function executarVarredura(entrada: EntradaVarredura): Promise<ResultadoVarredura> {
  const { repositorio, log, origem } = entrada;
  const agora = entrada.agora ?? (() => new Date());
  const inicio = agora();

  // 1. Registrar
  const idVarredura = await repositorio.iniciarVarredura(origem, inicio);
  log.info(`Varredura ${idVarredura} (${origem}) iniciada.`);

  const porFonte: MetricasFonte[] = [];
  const detalhesDisponiveis = { restantes: MAX_DETALHES_POR_VARREDURA };
  let erroGeral: string | null = null;
  let triagem: ResultadoTriagem | undefined;
  let notificadas = 0;

  try {
    const inativas = await repositorio.fontesInativas();
    const contexto: ContextoFonte = {
      http: entrada.http,
      idadeMaxHoras: entrada.config.idadeMaxHoras,
      agora,
      log,
    };

    for (const fabrica of entrada.fontes) {
      if (inativas.has(fabrica.id)) {
        log.info(`[${fabrica.id}] desativada no painel; pulando.`);
        continue;
      }

      // A falha de uma fonte não derruba as outras (seção 6, etapa 2).
      try {
        const metricas = await processarFonte(fabrica, entrada, contexto, detalhesDisponiveis);
        porFonte.push(metricas);
        await repositorio.registrarSaudeFonte(fabrica.id, { sucesso: true }, agora());
        log.info(
          `[${fabrica.id}] ${metricas.listadas} listadas, ${metricas.jaVistas} já vistas, ` +
            `${metricas.descartadasNoPrefiltro} fora do pré-filtro, ${metricas.detalhadas} detalhadas` +
            `${metricas.falhasDetalhe ? ` (${metricas.falhasDetalhe} sem detalhe)` : ''}, ` +
            `${metricas.salvas} salvas${metricas.adiadas ? `, ${metricas.adiadas} adiadas` : ''}.`,
        );
      } catch (erro) {
        const mensagem = mensagemDe(erro);
        porFonte.push({
          fonte: fabrica.id,
          listadas: 0,
          jaVistas: 0,
          descartadasNoPrefiltro: 0,
          detalhadas: 0,
          falhasDetalhe: 0,
          adiadas: 0,
          salvas: 0,
          erro: mensagem,
        });
        log.erro(`[${fabrica.id}] falhou: ${mensagem}`);
        try {
          const falhas = await repositorio.registrarSaudeFonte(fabrica.id, { sucesso: false, erro: mensagem }, agora());
          if (falhas >= LIMITE_FALHAS_ALERTA) log.aviso(`[${fabrica.id}] ${falhas} falhas consecutivas.`);
          // Avisa uma vez só, quando chega ao limite; as falhas seguintes aparecem na tela Fontes.
          if (falhas === LIMITE_FALHAS_ALERTA && entrada.notificacao) {
            await enviarSemInterromper(entrada.notificacao.notificador, mensagemFonteParou(fabrica.nome, falhas), log);
          }
        } catch (erroSaude) {
          log.erro(`[${fabrica.id}] não foi possível registrar a saúde da fonte: ${mensagemDe(erroSaude)}`);
        }
      }
    }

    // 6 a 8. Analisar em lote, com controle de cota, e salvar as análises
    if (entrada.triagem) {
      triagem = await triarPendentes(entrada, entrada.triagem, agora);
    } else {
      log.aviso('[ia] IA não configurada (GEMINI_API_KEY/GEMINI_MODEL): pendentes aguardam a próxima varredura.');
    }

    // 9. Notificar
    if (entrada.notificacao) {
      notificadas = await notificar(entrada, entrada.notificacao, agora);
    } else {
      log.aviso('[push] Web Push não configurado (chaves VAPID): nenhuma notificação enviada.');
    }
  } catch (erro) {
    erroGeral = mensagemDe(erro);
    log.erro(`Varredura interrompida: ${erroGeral}`);
  }

  const fontesComErro = porFonte.filter((metricas) => metricas.erro);
  const todasFalharam = porFonte.length > 0 && fontesComErro.length === porFonte.length;
  const fim = agora();
  const resumo: ResumoVarredura = {
    status: erroGeral || todasFalharam ? 'falhou' : 'concluida',
    coletadas: porFonte.reduce((total, metricas) => total + metricas.listadas, 0),
    novas: porFonte.reduce((total, metricas) => total + metricas.salvas, 0),
    analisadas: triagem?.analises.length ?? 0,
    notificadas,
    requisicoesIa: triagem?.requisicoes ?? 0,
    erro:
      erroGeral ??
      ([
        ...fontesComErro.map((metricas) => `${metricas.fonte}: ${metricas.erro}`),
        ...(triagem?.parada?.motivo === 'erro_modelo' ? [`ia: ${triagem.parada.detalhe}`] : []),
      ].join(' | ') ||
        null),
    duracaoSeg: Math.max(0, Math.ceil((fim.getTime() - inicio.getTime()) / 1000)),
  };

  // 10. Fechar
  await repositorio.finalizarVarredura(idVarredura, resumo, fim);
  await verificarCotaActions({ repositorio, notificacao: entrada.notificacao, idVarredura, agora: fim, log });
  log.info(
    `Varredura ${idVarredura} ${resumo.status}: ${resumo.coletadas} coletadas, ${resumo.novas} novas, ` +
      `${resumo.analisadas} analisadas (${resumo.requisicoesIa} requisições de IA), ${resumo.duracaoSeg}s.`,
  );

  return { idVarredura, resumo, porFonte, triagem };
}

async function triarPendentes(
  entrada: EntradaVarredura,
  { modelo, perfil }: TriagemVarredura,
  agora: () => Date,
): Promise<ResultadoTriagem> {
  const { repositorio, config, log, modalidade } = entrada;
  const pendentes = await repositorio.listarPendentes(modalidade, config.tamanhoLote * MAX_LOTES_POR_VARREDURA);
  if (pendentes.length === 0) {
    log.info('[ia] nenhum projeto pendente de análise.');
    return { analises: [], naoAnalisados: 0, requisicoes: 0 };
  }

  const { portfolio, feedbacks } = await repositorio.contextoTriagem(modalidade);
  const resultado = await analisarPendentes({
    pendentes,
    modelo,
    contador: {
      usoHoje: () => repositorio.usoIAHoje(agora()),
      registrar: (quantidade) => repositorio.registrarUsoIA(quantidade, agora()),
    },
    promptSistema: montarPromptSistema({ perfil, config, portfolio, feedbacks }),
    regras: {
      orcamentoReferencia: config.orcamentoReferencia,
      slugsPortfolio: new Set(portfolio.map((caso) => caso.slug)),
    },
    limiteDiario: config.limiteDiarioIA,
    tamanhoLote: config.tamanhoLote,
    maxLotes: MAX_LOTES_POR_VARREDURA,
    agora,
    log,
  });

  await repositorio.salvarAnalises(resultado.analises, agora());

  const contagem = (veredito: AnaliseIA['veredito']) =>
    resultado.analises.filter(({ analise }) => analise.veredito === veredito).length;
  log.info(
    `[ia] ${resultado.analises.length} analisadas com ${modelo.nome} em ${resultado.requisicoes} requisição(ões): ` +
      `${contagem('encaixa')} encaixam, ${contagem('talvez')} talvez, ${contagem('nao_encaixa')} não encaixam. ` +
      `${resultado.naoAnalisados} continuam pendentes.`,
  );
  if (resultado.parada && resultado.parada.motivo !== 'erro_modelo') {
    log.aviso(`[ia] análise interrompida: ${resultado.parada.detalhe}. O restante fica para a próxima varredura.`);
  }
  return resultado;
}

async function enviarSemInterromper(
  notificador: Notificador,
  mensagem: Parameters<Notificador['enviar']>[0],
  log: Registrador,
): Promise<number> {
  try {
    return (await notificador.enviar(mensagem)).entregues;
  } catch (erro) {
    log.erro(`[push] não foi possível enviar "${mensagem.titulo}": ${mensagemDe(erro)}`);
    return 0;
  }
}

/**
 * Etapa 9: notifica o que encaixa com nota ≥ notaMinimaNotificacao e ainda não foi notificado.
 * Só considera análises recentes (até `idadeMaxHoras`), para uma inscrição nova não receber
 * projetos antigos. Se nenhum aparelho recebeu, as oportunidades ficam para a próxima varredura.
 * Uma falha aqui nunca derruba a varredura.
 */
async function notificar(
  entrada: EntradaVarredura,
  { notificador, nomeFonte }: NotificacaoVarredura,
  agora: () => Date,
): Promise<number> {
  const { repositorio, config, log, modalidade } = entrada;
  try {
    const desde = new Date(agora().getTime() - config.idadeMaxHoras * 60 * 60 * 1000);
    const notificaveis = await repositorio.listarNotificaveis(modalidade, config.notaMinimaNotificacao, desde);
    if (notificaveis.length === 0) {
      log.info('[push] nenhuma oportunidade nova para notificar.');
      return 0;
    }

    let entregues = 0;
    let inscricoes = 0;
    for (const mensagem of mensagensDaVarredura(notificaveis, nomeFonte, agora())) {
      const resultado = await notificador.enviar(mensagem);
      entregues += resultado.entregues;
      inscricoes = Math.max(inscricoes, resultado.inscricoes);
    }

    if (inscricoes === 0) {
      log.aviso(`[push] ${notificaveis.length} oportunidade(s) para notificar, mas nenhum aparelho está inscrito.`);
      return 0;
    }
    if (entregues === 0) {
      log.aviso('[push] nenhuma notificação foi entregue; tenta de novo na próxima varredura.');
      return 0;
    }

    await repositorio.marcarNotificadas(notificaveis.map((oportunidade) => oportunidade.id));
    log.info(`[push] ${notificaveis.length} oportunidade(s) notificada(s) em ${inscricoes} aparelho(s).`);
    return notificaveis.length;
  } catch (erro) {
    log.erro(`[push] notificação interrompida: ${mensagemDe(erro)}`);
    return 0;
  }
}

/**
 * Alerta de saúde (seção 6): push quando o consumo estimado do Actions no mês cruza 80% da cota
 * com esta varredura. Roda depois de fechar a varredura, com a duração já gravada. Nunca derruba nada.
 */
export async function verificarCotaActions(entrada: {
  repositorio: RepositorioVarredura;
  notificacao?: NotificacaoVarredura;
  idVarredura: string;
  agora: Date;
  log: Registrador;
}): Promise<boolean> {
  const { repositorio, notificacao, idVarredura, agora, log } = entrada;
  try {
    const duracoes = await repositorio.duracoesDoMes(agora);
    const depois = minutosActions(duracoes.map((item) => item.duracaoSeg));
    const antes = minutosActions(duracoes.filter((item) => item.id !== idVarredura).map((item) => item.duracaoSeg));
    if (!cruzouLimiteActions(antes, depois)) return false;

    log.aviso(`[actions] consumo estimado do mês: ${depois} de ${COTA_MENSAL_ACTIONS_MIN} minutos.`);
    if (notificacao) await enviarSemInterromper(notificacao.notificador, mensagemCotaActions(depois, COTA_MENSAL_ACTIONS_MIN), log);
    return true;
  } catch (erro) {
    log.erro(`[actions] não foi possível conferir o consumo do mês: ${mensagemDe(erro)}`);
    return false;
  }
}
