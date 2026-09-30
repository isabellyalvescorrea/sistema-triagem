import { z } from 'zod';
import type { FeedbackExemplo } from '../ia/prompt';
import { MAX_FEEDBACKS_NO_PROMPT } from '../ia/prompt';
import type { OrigemVarredura, RepositorioVarredura, ResultadoSaudeFonte, ResumoVarredura } from '../pipeline';
import type { OportunidadeNotificavel } from '../push/mensagens';
import type { AnaliseIA, ModalidadeId, OportunidadeBruta } from '../tipos';
import { ErroBanco, type ClienteBanco } from './cliente';
import { inicioDoMesSaoPaulo } from './painel';
import { listarPortfolio } from './portfolio';
import { lerUsoIA, registrarUsoIA } from './uso-ia';

/** Implementação no Supabase de tudo que o pipeline lê e grava. */

/** O PostgREST limita o tamanho da URL; consultas "id in (...)" vão em blocos. */
const TAMANHO_BLOCO_IDS = 150;

export function oportunidadeParaLinha(modalidade: ModalidadeId, oportunidade: OportunidadeBruta) {
  return {
    modalidade,
    fonte: oportunidade.fonte,
    id_externo: oportunidade.idExterno,
    url: oportunidade.url,
    titulo: oportunidade.titulo,
    descricao: oportunidade.descricao,
    categoria: oportunidade.categoria ?? null,
    orcamento_texto: oportunidade.orcamentoTexto ?? null,
    orcamento_min: oportunidade.orcamentoMin ?? null,
    orcamento_max: oportunidade.orcamentoMax ?? null,
    publicado_em: oportunidade.publicadoEm?.toISOString() ?? null,
    num_propostas: oportunidade.numPropostas ?? null,
    num_interessados: oportunidade.numInteressados ?? null,
    cliente: Object.fromEntries(Object.entries(oportunidade.cliente ?? {}).filter(([, valor]) => valor !== undefined)),
    status: 'pendente_analise' as const,
  };
}

function resumoParaLinha(resumo: ResumoVarredura, fim: Date) {
  return {
    status: resumo.status,
    fim: fim.toISOString(),
    coletadas: resumo.coletadas,
    novas: resumo.novas,
    analisadas: resumo.analisadas,
    notificadas: resumo.notificadas,
    requisicoes_ia: resumo.requisicoesIa,
    erro: resumo.erro,
    duracao_seg: resumo.duracaoSeg,
  };
}

const saudeSchema = z.object({ falhas_consecutivas: z.number().int().nonnegative() });

const numeroOpcional = z.coerce.number().nullable().transform((valor) => valor ?? undefined);

const pendenteSchema = z.object({
  id: z.string().uuid(),
  fonte: z.string(),
  id_externo: z.string(),
  url: z.string(),
  titulo: z.string(),
  descricao: z.string(),
  categoria: z.string().nullable(),
  orcamento_texto: z.string().nullable(),
  orcamento_min: numeroOpcional,
  orcamento_max: numeroOpcional,
  publicado_em: z.string().nullable(),
  num_propostas: numeroOpcional,
  num_interessados: numeroOpcional,
  cliente: z
    .object({
      pagamentoVerificado: z.boolean().optional(),
      avaliacao: z.number().optional(),
      numAvaliacoes: z.number().optional(),
      projetosPublicados: z.number().optional(),
      contratacoes: z.number().optional(),
    })
    .catch({}),
});

export const COLUNAS_PENDENTE =
  'id, fonte, id_externo, url, titulo, descricao, categoria, orcamento_texto, orcamento_min, orcamento_max, publicado_em, num_propostas, num_interessados, cliente';

export function linhaParaPendente(linha: unknown) {
  const dados = pendenteSchema.parse(linha);
  const oportunidade: OportunidadeBruta = {
    fonte: dados.fonte,
    idExterno: dados.id_externo,
    url: dados.url,
    titulo: dados.titulo,
    descricao: dados.descricao,
    categoria: dados.categoria ?? undefined,
    orcamentoTexto: dados.orcamento_texto ?? undefined,
    orcamentoMin: dados.orcamento_min,
    orcamentoMax: dados.orcamento_max,
    publicadoEm: dados.publicado_em ? new Date(dados.publicado_em) : undefined,
    numPropostas: dados.num_propostas,
    numInteressados: dados.num_interessados,
    cliente: dados.cliente,
  };
  return { id: dados.id, oportunidade };
}

export function analiseParaLinha(analise: AnaliseIA, quando: Date, modelo: string) {
  return {
    modelo_ia: modelo,
    veredito: analise.veredito,
    nota: analise.nota,
    motivo: analise.motivo,
    escopo_resumido: analise.escopoResumido,
    complexidade: analise.complexidade,
    case_portfolio: analise.casePortfolio,
    alertas: analise.alertas,
    status: 'nova' as const,
    analisado_em: quando.toISOString(),
  };
}

const feedbackSchema = z.object({
  tipo: z.enum(['servia', 'nao_servia']),
  oportunidades: z.object({ titulo: z.string(), descricao: z.string() }),
});

const notificavelSchema = z.object({
  id: z.string().uuid(),
  titulo: z.string(),
  nota: z.number(),
  fonte: z.string(),
  num_propostas: z.number().nullable(),
  publicado_em: z.string().nullable(),
  orcamento_texto: z.string().nullable(),
  orcamento_min: z.coerce.number().nullable(),
  orcamento_max: z.coerce.number().nullable(),
});

export function linhaParaNotificavel(linha: unknown): OportunidadeNotificavel {
  const dados = notificavelSchema.parse(linha);
  return {
    id: dados.id,
    titulo: dados.titulo,
    nota: dados.nota,
    fonte: dados.fonte,
    numPropostas: dados.num_propostas,
    publicadoEm: dados.publicado_em ? new Date(dados.publicado_em) : null,
    orcamentoTexto: dados.orcamento_texto,
    orcamentoMin: dados.orcamento_min,
    orcamentoMax: dados.orcamento_max,
  };
}

/** Teto de oportunidades lidas para notificar numa varredura (acima de 3 já vira uma notificação só). */
const MAX_NOTIFICAVEIS = 50;

export function criarRepositorioVarredura(db: ClienteBanco): RepositorioVarredura {
  return {
    async iniciarVarredura(origem: OrigemVarredura, inicio: Date) {
      const { data, error } = await db
        .from('varreduras')
        .insert({ origem, inicio: inicio.toISOString(), status: 'em_andamento' })
        .select('id')
        .single();
      if (error) throw new ErroBanco('registrar varredura', error);
      return z.object({ id: z.string().uuid() }).parse(data).id;
    },

    async finalizarVarredura(id, resumo, fim) {
      const { error } = await db.from('varreduras').update(resumoParaLinha(resumo, fim)).eq('id', id);
      if (error) throw new ErroBanco('fechar varredura', error);
    },

    async fontesInativas() {
      const { data, error } = await db.from('fontes_saude').select('fonte').eq('ativa', false);
      if (error) throw new ErroBanco('ler fontes inativas', error);
      return new Set(z.array(z.object({ fonte: z.string() })).parse(data ?? []).map((linha) => linha.fonte));
    },

    async registrarSaudeFonte(fonte: string, resultado: ResultadoSaudeFonte, quando: Date) {
      const { data, error } = await db.from('fontes_saude').select('falhas_consecutivas').eq('fonte', fonte).maybeSingle();
      if (error) throw new ErroBanco(`ler saúde de ${fonte}`, error);

      const anteriores = data ? saudeSchema.parse(data).falhas_consecutivas : 0;
      const falhas = resultado.sucesso ? 0 : anteriores + 1;
      const linha: Record<string, string | number | null> = resultado.sucesso
        ? { fonte, falhas_consecutivas: 0, ultimo_sucesso: quando.toISOString(), ultimo_erro: null }
        : { fonte, falhas_consecutivas: falhas, ultimo_erro: resultado.erro.slice(0, 1000) };

      const { error: erroGravar } = await db.from('fontes_saude').upsert(linha);
      if (erroGravar) throw new ErroBanco(`gravar saúde de ${fonte}`, erroGravar);
      return falhas;
    },

    async idsExistentes(fonte, idsExternos) {
      const existentes = new Set<string>();
      for (let i = 0; i < idsExternos.length; i += TAMANHO_BLOCO_IDS) {
        const bloco = idsExternos.slice(i, i + TAMANHO_BLOCO_IDS);
        const { data, error } = await db
          .from('oportunidades')
          .select('id_externo')
          .eq('fonte', fonte)
          .in('id_externo', bloco);
        if (error) throw new ErroBanco(`deduplicar ${fonte}`, error);
        for (const linha of z.array(z.object({ id_externo: z.string() })).parse(data ?? [])) {
          existentes.add(linha.id_externo);
        }
      }
      return existentes;
    },

    async salvarPendentes(modalidade, oportunidades) {
      if (oportunidades.length === 0) return 0;
      const { data, error } = await db
        .from('oportunidades')
        .upsert(
          oportunidades.map((oportunidade) => oportunidadeParaLinha(modalidade, oportunidade)),
          { onConflict: 'fonte,id_externo', ignoreDuplicates: true },
        )
        .select('id');
      if (error) throw new ErroBanco('salvar oportunidades', error);
      return (data ?? []).length;
    },

    async listarPendentes(modalidade, limite) {
      const { data, error } = await db
        .from('oportunidades')
        .select(COLUNAS_PENDENTE)
        .eq('modalidade', modalidade)
        .eq('status', 'pendente_analise')
        .order('criado_em', { ascending: true })
        .limit(limite);
      if (error) throw new ErroBanco('listar pendentes de análise', error);
      return (data ?? []).map(linhaParaPendente);
    },

    async salvarAnalises(analises, quando) {
      let salvas = 0;
      for (const { id, analise, modelo } of analises) {
        // Só atualiza quem ainda está pendente: nunca sobrescreve uma análise já feita.
        const { error, count } = await db
          .from('oportunidades')
          .update(analiseParaLinha(analise, quando, modelo), { count: 'exact' })
          .eq('id', id)
          .eq('status', 'pendente_analise');
        if (error) throw new ErroBanco(`salvar análise de ${id}`, error);
        salvas += count ?? 0;
      }
      return salvas;
    },

    async listarNotificaveis(modalidade, notaMinima, desde) {
      const { data, error } = await db
        .from('oportunidades')
        .select('id, titulo, nota, fonte, num_propostas, publicado_em, orcamento_texto, orcamento_min, orcamento_max')
        .eq('modalidade', modalidade)
        .eq('status', 'nova')
        .eq('veredito', 'encaixa')
        .eq('notificada', false)
        .gte('nota', notaMinima)
        .gte('analisado_em', desde.toISOString())
        .order('nota', { ascending: false })
        .limit(MAX_NOTIFICAVEIS);
      if (error) throw new ErroBanco('listar oportunidades para notificar', error);
      return (data ?? []).map(linhaParaNotificavel);
    },

    async marcarNotificadas(ids) {
      for (let i = 0; i < ids.length; i += TAMANHO_BLOCO_IDS) {
        const { error } = await db
          .from('oportunidades')
          .update({ notificada: true })
          .in('id', ids.slice(i, i + TAMANHO_BLOCO_IDS));
        if (error) throw new ErroBanco('marcar oportunidades como notificadas', error);
      }
    },

    async duracoesDoMes(agora) {
      const { data, error } = await db.from('varreduras').select('id, duracao_seg').gte('inicio', inicioDoMesSaoPaulo(agora));
      if (error) throw new ErroBanco('ler duração das varreduras do mês', error);
      return z
        .array(z.object({ id: z.string(), duracao_seg: z.number().nullable() }))
        .parse(data ?? [])
        .map((linha) => ({ id: linha.id, duracaoSeg: linha.duracao_seg }));
    },

    usoIAHoje: (agora) => lerUsoIA(db, agora),
    registrarUsoIA: (quantidade, agora) => registrarUsoIA(db, quantidade, agora),

    async contextoTriagem(modalidade) {
      const portfolio = await listarPortfolio(db, { apenasAtivos: true });
      const { data, error } = await db
        .from('feedback')
        .select('tipo, oportunidades!inner(titulo, descricao, modalidade)')
        .eq('oportunidades.modalidade', modalidade)
        .order('criado_em', { ascending: false })
        .limit(MAX_FEEDBACKS_NO_PROMPT);
      if (error) throw new ErroBanco('ler feedbacks recentes', error);

      const feedbacks: FeedbackExemplo[] = (data ?? []).map((linha) => {
        const { tipo, oportunidades } = feedbackSchema.parse(linha);
        return {
          titulo: oportunidades.titulo,
          trecho: oportunidades.descricao,
          veredito: tipo === 'servia' ? 'encaixa' : 'nao_encaixa',
        };
      });
      return { portfolio, feedbacks };
    },
  };
}
