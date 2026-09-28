import { z } from 'zod';
import type { OrigemVarredura, RepositorioVarredura, ResultadoSaudeFonte, ResumoVarredura } from '../pipeline';
import type { ModalidadeId, OportunidadeBruta } from '../tipos';
import { ErroBanco, type ClienteBanco } from './cliente';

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
  };
}
