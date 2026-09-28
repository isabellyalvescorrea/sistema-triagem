import { z } from 'zod';
import { diaEmSaoPaulo } from '../horario';
import type { Complexidade, StatusOportunidade, Veredito } from '../tipos';
import { ErroBanco, type ClienteBanco } from './cliente';

/**
 * Consultas e alterações usadas pelas telas do painel (CLAUDE.md, seção 12).
 * Só o servidor chama estas funções, com a chave de serviço.
 */

/** O Brasil não tem horário de verão desde 2019: São Paulo é sempre UTC−3. */
const OFFSET_SAO_PAULO = '-03:00';

export function inicioDoDiaSaoPaulo(agora: Date): string {
  return new Date(`${diaEmSaoPaulo(agora)}T00:00:00${OFFSET_SAO_PAULO}`).toISOString();
}

export function inicioDoMesSaoPaulo(agora: Date): string {
  return new Date(`${diaEmSaoPaulo(agora).slice(0, 7)}-01T00:00:00${OFFSET_SAO_PAULO}`).toISOString();
}

// ---------------------------------------------------------------------------
// Formatos
// ---------------------------------------------------------------------------

const data = z.string().transform((valor) => new Date(valor));
const dataOpcional = z.string().nullable().transform((valor) => (valor ? new Date(valor) : null));
const numeroOpcional = z.coerce.number().nullable();

const resumoSchema = z.object({
  id: z.string().uuid(),
  fonte: z.string(),
  url: z.string(),
  titulo: z.string(),
  escopo_resumido: z.string().nullable(),
  motivo: z.string().nullable(),
  nota: z.number().nullable(),
  veredito: z.enum(['encaixa', 'talvez', 'nao_encaixa']).nullable(),
  status: z.enum(['nova', 'vista', 'proposta_enviada', 'descartada', 'pendente_analise']),
  publicado_em: dataOpcional,
  criado_em: data,
  analisado_em: dataOpcional,
  num_propostas: numeroOpcional,
  num_interessados: numeroOpcional,
  orcamento_texto: z.string().nullable(),
  orcamento_min: numeroOpcional,
  orcamento_max: numeroOpcional,
  alertas: z.array(z.string()).nullable(),
});

const COLUNAS_RESUMO =
  'id, fonte, url, titulo, escopo_resumido, motivo, nota, veredito, status, publicado_em, criado_em, analisado_em, num_propostas, num_interessados, orcamento_texto, orcamento_min, orcamento_max, alertas';

export interface OportunidadeResumo {
  id: string;
  fonte: string;
  url: string;
  titulo: string;
  escopoResumido: string | null;
  motivo: string | null;
  nota: number | null;
  veredito: Veredito | null;
  status: StatusOportunidade;
  publicadoEm: Date | null;
  criadoEm: Date;
  analisadoEm: Date | null;
  numPropostas: number | null;
  numInteressados: number | null;
  orcamento: { texto: string | null; min: number | null; max: number | null };
  alertas: string[];
}

function paraResumo(linha: unknown): OportunidadeResumo {
  const l = resumoSchema.parse(linha);
  return {
    id: l.id,
    fonte: l.fonte,
    url: l.url,
    titulo: l.titulo,
    escopoResumido: l.escopo_resumido,
    motivo: l.motivo,
    nota: l.nota,
    veredito: l.veredito,
    status: l.status,
    publicadoEm: l.publicado_em,
    criadoEm: l.criado_em,
    analisadoEm: l.analisado_em,
    numPropostas: l.num_propostas,
    numInteressados: l.num_interessados,
    orcamento: { texto: l.orcamento_texto, min: l.orcamento_min, max: l.orcamento_max },
    alertas: l.alertas ?? [],
  };
}

const detalheSchema = z.object({
  descricao: z.string(),
  categoria: z.string().nullable(),
  complexidade: z.enum(['simples', 'media', 'alta']).nullable(),
  case_portfolio: z.string().nullable(),
  modelo_ia: z.string().nullable(),
  cliente: z
    .object({
      avaliacao: z.number().optional(),
      numAvaliacoes: z.number().optional(),
      pagamentoVerificado: z.boolean().optional(),
      projetosPublicados: z.number().optional(),
      contratacoes: z.number().optional(),
    })
    .catch({}),
  feedback: z.array(z.object({ tipo: z.enum(['servia', 'nao_servia']), criado_em: z.string() })).catch([]),
  propostas: z.array(z.object({ id: z.string(), texto: z.string(), criado_em: z.string() })).catch([]),
});

export interface OportunidadeDetalhe extends OportunidadeResumo {
  descricao: string;
  categoria: string | null;
  complexidade: Complexidade | null;
  casePortfolio: string | null;
  modeloIa: string | null;
  cliente: z.infer<typeof detalheSchema>['cliente'];
  feedback: 'servia' | 'nao_servia' | null;
  propostas: { id: string; texto: string; criadoEm: Date }[];
}

// ---------------------------------------------------------------------------
// Listas
// ---------------------------------------------------------------------------

export const TAMANHO_PAGINA = 20;

export type FiltroStatus = 'abertas' | 'todas' | Exclude<StatusOportunidade, 'pendente_analise'>;
export type FiltroVeredito = 'todos' | 'encaixa' | 'talvez';
export type Ordenacao = 'nota' | 'recencia';

export interface FiltrosOportunidades {
  status: FiltroStatus;
  veredito: FiltroVeredito;
  fonte: string | null;
  ordem: Ordenacao;
  pagina: number;
}

export const FILTROS_PADRAO: FiltrosOportunidades = {
  status: 'abertas',
  veredito: 'todos',
  fonte: null,
  ordem: 'nota',
  pagina: 1,
};

export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  totalPaginas: number;
}

function paginar<T>(itens: T[], total: number, pagina: number): Pagina<T> {
  return { itens, total, pagina, totalPaginas: Math.max(1, Math.ceil(total / TAMANHO_PAGINA)) };
}

/** Oportunidades que valem olhar: "encaixa" e "talvez". As "nao_encaixa" ficam na aba Descartadas. */
export async function listarOportunidades(db: ClienteBanco, filtros: FiltrosOportunidades): Promise<Pagina<OportunidadeResumo>> {
  let consulta = db
    .from('oportunidades')
    .select(COLUNAS_RESUMO, { count: 'exact' })
    .in('veredito', filtros.veredito === 'todos' ? ['encaixa', 'talvez'] : [filtros.veredito]);

  if (filtros.status === 'abertas') consulta = consulta.in('status', ['nova', 'vista']);
  else if (filtros.status !== 'todas') consulta = consulta.eq('status', filtros.status);
  if (filtros.fonte) consulta = consulta.eq('fonte', filtros.fonte);

  consulta =
    filtros.ordem === 'nota'
      ? consulta.order('nota', { ascending: false }).order('publicado_em', { ascending: false, nullsFirst: false })
      : consulta.order('publicado_em', { ascending: false, nullsFirst: false });

  const inicio = (filtros.pagina - 1) * TAMANHO_PAGINA;
  const { data: linhas, error, count } = await consulta.range(inicio, inicio + TAMANHO_PAGINA - 1);
  if (error) throw new ErroBanco('listar oportunidades', error);
  return paginar((linhas ?? []).map(paraResumo), count ?? 0, filtros.pagina);
}

export async function listarDescartadas(db: ClienteBanco, pagina: number): Promise<Pagina<OportunidadeResumo>> {
  const inicio = (pagina - 1) * TAMANHO_PAGINA;
  const { data: linhas, error, count } = await db
    .from('oportunidades')
    .select(COLUNAS_RESUMO, { count: 'exact' })
    .eq('veredito', 'nao_encaixa')
    .order('analisado_em', { ascending: false })
    .range(inicio, inicio + TAMANHO_PAGINA - 1);
  if (error) throw new ErroBanco('listar descartadas', error);
  return paginar((linhas ?? []).map(paraResumo), count ?? 0, pagina);
}

export async function obterOportunidade(db: ClienteBanco, id: string): Promise<OportunidadeDetalhe | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const { data: linha, error } = await db
    .from('oportunidades')
    .select(
      `${COLUNAS_RESUMO}, descricao, categoria, complexidade, case_portfolio, modelo_ia, cliente,
       feedback(tipo, criado_em), propostas(id, texto, criado_em)`,
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw new ErroBanco(`ler oportunidade ${id}`, error);
  if (!linha) return null;

  const resumo = paraResumo(linha);
  const extra = detalheSchema.parse(linha);
  const feedbackRecente = [...extra.feedback].sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0];
  return {
    ...resumo,
    descricao: extra.descricao,
    categoria: extra.categoria,
    complexidade: extra.complexidade,
    casePortfolio: extra.case_portfolio,
    modeloIa: extra.modelo_ia,
    cliente: extra.cliente,
    feedback: feedbackRecente?.tipo ?? null,
    propostas: extra.propostas
      .map((proposta) => ({ id: proposta.id, texto: proposta.texto, criadoEm: new Date(proposta.criado_em) }))
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime()),
  };
}

// ---------------------------------------------------------------------------
// Painel geral e fontes
// ---------------------------------------------------------------------------

const varreduraSchema = z.object({
  id: z.string(),
  origem: z.enum(['agendada', 'manual']),
  inicio: data,
  fim: dataOpcional,
  status: z.enum(['em_andamento', 'concluida', 'falhou', 'fora_da_janela']),
  coletadas: z.number(),
  novas: z.number(),
  analisadas: z.number(),
  notificadas: z.number(),
  requisicoes_ia: z.number(),
  erro: z.string().nullable(),
  duracao_seg: z.number().nullable(),
});

export type Varredura = z.infer<typeof varreduraSchema>;

const COLUNAS_VARREDURA =
  'id, origem, inicio, fim, status, coletadas, novas, analisadas, notificadas, requisicoes_ia, erro, duracao_seg';

export async function ultimasVarreduras(db: ClienteBanco, limite: number): Promise<Varredura[]> {
  const { data: linhas, error } = await db
    .from('varreduras')
    .select(COLUNAS_VARREDURA)
    .order('inicio', { ascending: false })
    .limit(limite);
  if (error) throw new ErroBanco('listar varreduras', error);
  return z.array(varreduraSchema).parse(linhas ?? []);
}

export interface ResumoPainel {
  novasHoje: number;
  melhorNotaHoje: number | null;
  pendentes: number;
  ultimaVarredura: Varredura | null;
  melhores: OportunidadeResumo[];
}

export async function resumoPainel(db: ClienteBanco, agora: Date): Promise<ResumoPainel> {
  const hoje = inicioDoDiaSaoPaulo(agora);

  const [deHoje, pendentes, varreduras, melhores] = await Promise.all([
    db
      .from('oportunidades')
      .select('nota', { count: 'exact' })
      .in('veredito', ['encaixa', 'talvez'])
      .gte('analisado_em', hoje)
      .order('nota', { ascending: false })
      .limit(1),
    db.from('oportunidades').select('id', { count: 'exact', head: true }).eq('status', 'pendente_analise'),
    ultimasVarreduras(db, 1),
    db
      .from('oportunidades')
      .select(COLUNAS_RESUMO)
      .in('veredito', ['encaixa', 'talvez'])
      .in('status', ['nova', 'vista'])
      .order('nota', { ascending: false })
      .order('publicado_em', { ascending: false, nullsFirst: false })
      .limit(5),
  ]);

  if (deHoje.error) throw new ErroBanco('resumo do dia', deHoje.error);
  if (pendentes.error) throw new ErroBanco('contar pendentes', pendentes.error);
  if (melhores.error) throw new ErroBanco('melhores oportunidades', melhores.error);

  const primeira = z.array(z.object({ nota: z.number().nullable() })).parse(deHoje.data ?? [])[0];
  return {
    novasHoje: deHoje.count ?? 0,
    melhorNotaHoje: primeira?.nota ?? null,
    pendentes: pendentes.count ?? 0,
    ultimaVarredura: varreduras[0] ?? null,
    melhores: (melhores.data ?? []).map(paraResumo),
  };
}

const saudeSchema = z.object({
  fonte: z.string(),
  ultimo_sucesso: dataOpcional,
  falhas_consecutivas: z.number(),
  ultimo_erro: z.string().nullable(),
  ativa: z.boolean(),
});

export type SaudeFonte = z.infer<typeof saudeSchema>;

export async function saudeFontes(db: ClienteBanco): Promise<SaudeFonte[]> {
  const { data: linhas, error } = await db.from('fontes_saude').select('*').order('fonte');
  if (error) throw new ErroBanco('ler saúde das fontes', error);
  return z.array(saudeSchema).parse(linhas ?? []);
}

/** Duração de todas as execuções do mês (em São Paulo), para estimar os minutos do Actions. */
export async function duracoesDoMes(db: ClienteBanco, agora: Date): Promise<(number | null)[]> {
  const { data: linhas, error } = await db
    .from('varreduras')
    .select('duracao_seg')
    .gte('inicio', inicioDoMesSaoPaulo(agora));
  if (error) throw new ErroBanco('ler duração das varreduras do mês', error);
  return z.array(z.object({ duracao_seg: z.number().nullable() })).parse(linhas ?? []).map((l) => l.duracao_seg);
}

export async function definirFonteAtiva(db: ClienteBanco, fonte: string, ativa: boolean): Promise<void> {
  const { error } = await db.from('fontes_saude').upsert({ fonte, ativa });
  if (error) throw new ErroBanco(`ativar/desativar ${fonte}`, error);
}

// ---------------------------------------------------------------------------
// Ações sobre uma oportunidade
// ---------------------------------------------------------------------------

export type StatusEditavel = 'nova' | 'vista' | 'proposta_enviada' | 'descartada';

export async function atualizarStatus(db: ClienteBanco, id: string, status: StatusEditavel): Promise<void> {
  const { error } = await db.from('oportunidades').update({ status }).eq('id', id).neq('status', 'pendente_analise');
  if (error) throw new ErroBanco(`atualizar status de ${id}`, error);
}

/** Abrir o detalhe de uma oportunidade nova marca como vista. */
export async function marcarComoVista(db: ClienteBanco, id: string): Promise<void> {
  const { error } = await db.from('oportunidades').update({ status: 'vista' }).eq('id', id).eq('status', 'nova');
  if (error) throw new ErroBanco(`marcar ${id} como vista`, error);
}

/** Um feedback por oportunidade: o novo substitui o anterior (a usuária pode mudar de ideia). */
export async function registrarFeedback(db: ClienteBanco, id: string, tipo: 'servia' | 'nao_servia'): Promise<void> {
  const { error: erroApagar } = await db.from('feedback').delete().eq('oportunidade_id', id);
  if (erroApagar) throw new ErroBanco(`limpar feedback de ${id}`, erroApagar);
  const { error } = await db.from('feedback').insert({ oportunidade_id: id, tipo });
  if (error) throw new ErroBanco(`registrar feedback de ${id}`, error);
}

export async function removerFeedback(db: ClienteBanco, id: string): Promise<void> {
  const { error } = await db.from('feedback').delete().eq('oportunidade_id', id);
  if (error) throw new ErroBanco(`remover feedback de ${id}`, error);
}

export async function salvarProposta(db: ClienteBanco, id: string, texto: string): Promise<{ id: string; criadoEm: Date }> {
  const { data: linha, error } = await db
    .from('propostas')
    .insert({ oportunidade_id: id, texto })
    .select('id, criado_em')
    .single();
  if (error) throw new ErroBanco(`salvar proposta de ${id}`, error);
  const { id: idProposta, criado_em } = z.object({ id: z.string(), criado_em: z.string() }).parse(linha);
  return { id: idProposta, criadoEm: new Date(criado_em) };
}

/** Feedback atual de cada oportunidade da lista (para marcar os botões "Isso servia"). */
export async function feedbacksDe(db: ClienteBanco, ids: string[]): Promise<Map<string, 'servia' | 'nao_servia'>> {
  if (ids.length === 0) return new Map();
  const { data: linhas, error } = await db.from('feedback').select('oportunidade_id, tipo').in('oportunidade_id', ids);
  if (error) throw new ErroBanco('ler feedbacks da lista', error);
  const lista = z.array(z.object({ oportunidade_id: z.string(), tipo: z.enum(['servia', 'nao_servia']) })).parse(linhas ?? []);
  return new Map(lista.map((linha) => [linha.oportunidade_id, linha.tipo]));
}
