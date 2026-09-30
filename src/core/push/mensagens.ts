import { formatarOrcamento, tempoDesde } from '../formato';

/**
 * Texto das notificações (CLAUDE.md, seção 10). Funções puras: o envio fica em `envio.ts`.
 *
 *   título: "⭐ 86 · Landing page para clínica odontológica"
 *   corpo:  "99Freelas · 3 propostas · há 40 min · R$ 400–800"
 *
 * Mais de 3 notificáveis na mesma varredura viram uma notificação só, que abre a lista.
 */

export interface MensagemPush {
  titulo: string;
  corpo: string;
  /** Caminho interno aberto no clique (sempre começa com "/"). */
  url: string;
  /** Notificações com a mesma tag se substituem no celular em vez de empilhar. */
  tag: string;
}

export interface OportunidadeNotificavel {
  id: string;
  titulo: string;
  nota: number;
  fonte: string;
  numPropostas: number | null;
  publicadoEm: Date | null;
  orcamentoTexto: string | null;
  orcamentoMin: number | null;
  orcamentoMax: number | null;
}

/** Acima disso, uma notificação única com o resumo (seção 10, agrupamento). */
export const LIMITE_NOTIFICACOES_INDIVIDUAIS = 3;

/** Destino do clique na notificação agrupada: as que encaixam, melhores notas primeiro. */
export const URL_LISTA_NOTIFICADAS = '/oportunidades?veredito=encaixa&ordem=nota';

const TAMANHO_MAX_TITULO = 90;

function encurtar(texto: string, limite: number): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length <= limite ? limpo : `${limpo.slice(0, limite - 1).trimEnd()}…`;
}

function textoPropostas(numero: number | null): string | null {
  if (numero == null) return null;
  return numero === 1 ? '1 proposta' : `${numero} propostas`;
}

export function mensagemOportunidade(
  oportunidade: OportunidadeNotificavel,
  nomeFonte: (id: string) => string,
  agora: Date,
): MensagemPush {
  const orcamento = formatarOrcamento({
    texto: oportunidade.orcamentoTexto,
    min: oportunidade.orcamentoMin,
    max: oportunidade.orcamentoMax,
  });
  const partes = [
    nomeFonte(oportunidade.fonte),
    textoPropostas(oportunidade.numPropostas),
    oportunidade.publicadoEm ? tempoDesde(oportunidade.publicadoEm, agora) : null,
    orcamento === 'Não informado' ? null : orcamento,
  ].filter((parte): parte is string => Boolean(parte));

  return {
    titulo: `⭐ ${oportunidade.nota} · ${encurtar(oportunidade.titulo, TAMANHO_MAX_TITULO)}`,
    corpo: partes.join(' · '),
    url: `/oportunidades/${oportunidade.id}`,
    tag: `oportunidade-${oportunidade.id}`,
  };
}

/** Uma notificação por oportunidade, ou uma só com o resumo quando passam de 3. Melhores notas primeiro. */
export function mensagensDaVarredura(
  oportunidades: OportunidadeNotificavel[],
  nomeFonte: (id: string) => string,
  agora: Date,
): MensagemPush[] {
  const ordenadas = [...oportunidades].sort((a, b) => b.nota - a.nota);
  if (ordenadas.length === 0) return [];
  if (ordenadas.length <= LIMITE_NOTIFICACOES_INDIVIDUAIS) {
    return ordenadas.map((oportunidade) => mensagemOportunidade(oportunidade, nomeFonte, agora));
  }

  const [melhor] = ordenadas;
  return [
    {
      titulo: `${ordenadas.length} novas oportunidades, melhor nota ${melhor.nota}`,
      corpo: ordenadas
        .slice(0, LIMITE_NOTIFICACOES_INDIVIDUAIS)
        .map((oportunidade) => `${oportunidade.nota} · ${encurtar(oportunidade.titulo, 60)}`)
        .join('\n'),
      url: URL_LISTA_NOTIFICADAS,
      tag: 'oportunidades-agrupadas',
    },
  ];
}

export function mensagemTeste(agora: Date): MensagemPush {
  const hora = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(agora);
  return {
    titulo: '⭐ 90 · Notificação de teste',
    corpo: `Radar de Freelas · tudo certo por aqui · enviada às ${hora}`,
    url: '/',
    tag: 'teste',
  };
}

const inteiros = new Intl.NumberFormat('pt-BR');

/** Alerta de saúde (seção 6): consumo estimado do Actions passou de 80% da cota do mês. */
export function mensagemCotaActions(minutos: number, cota: number): MensagemPush {
  return {
    titulo: `⚠️ GitHub Actions em ${Math.floor((minutos / cota) * 100)}% da cota do mês`,
    corpo: `${inteiros.format(minutos)} de ${inteiros.format(cota)} minutos usados. Se passar de 100%, as varreduras param até o mês virar.`,
    url: '/fontes',
    tag: 'cota-actions',
  };
}

/** Alerta de saúde (seção 6): enviado quando a fonte chega a 3 falhas consecutivas. */
export function mensagemFonteParou(nomeFonte: string, falhas: number): MensagemPush {
  return {
    titulo: `⚠️ ${nomeFonte} parou de responder`,
    corpo: `${falhas} varreduras seguidas falharam. Veja os detalhes em Fontes.`,
    url: '/fontes',
    tag: `fonte-${nomeFonte}`,
  };
}
