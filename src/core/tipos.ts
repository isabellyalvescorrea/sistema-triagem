/**
 * Contratos centrais do Radar de Freelas (CLAUDE.md, seção 4).
 * Este módulo roda no painel (Next.js) e no worker (GitHub Actions): não importa nada de framework.
 */

export type ModalidadeId = 'freelancer'; // futuramente: | 'clt' | 'estagio'

export type Veredito = 'encaixa' | 'talvez' | 'nao_encaixa';

export type Complexidade = 'simples' | 'media' | 'alta';

export type StatusOportunidade =
  | 'nova'
  | 'vista'
  | 'proposta_enviada'
  | 'descartada'
  | 'pendente_analise';

export interface OportunidadeBruta {
  fonte: string;              // 'workana' | '99freelas' | ...
  idExterno: string;          // id do projeto na plataforma
  url: string;
  titulo: string;
  descricao: string;          // completa, após abrir o detalhe
  categoria?: string;
  orcamentoTexto?: string;    // como aparece na plataforma
  orcamentoMin?: number;      // em reais, quando der para extrair
  orcamentoMax?: number;
  publicadoEm?: Date;
  numPropostas?: number;
  numInteressados?: number;   // quem demonstrou interesse e ainda pode enviar proposta
  cliente?: {
    pagamentoVerificado?: boolean;
    avaliacao?: number;         // nota de 0 a 5
    numAvaliacoes?: number;     // quantas avaliações a nota resume
    projetosPublicados?: number;
    contratacoes?: number;
  };
}

export interface FonteAdapter {
  id: string;
  nome: string;
  modalidade: ModalidadeId;
  /** Lista projetos recentes das páginas públicas (sem abrir detalhes). */
  listar(): Promise<OportunidadeBruta[]>;
  /** Completa um projeto abrindo sua página pública de detalhe. */
  detalhar(parcial: OportunidadeBruta): Promise<OportunidadeBruta>;
}

export interface ExemploTriagem {
  texto: string;
  veredito: Veredito;
  motivo: string;
}

export interface PerfilModalidade {
  modalidade: ModalidadeId;
  criterio: string;                         // regra de negócio em linguagem natural
  exemplos: ExemploTriagem[];
  pesos: Record<string, number>;
  /** Nome e regra de pontuação de cada fator de `pesos`, usados na montagem do prompt. */
  fatoresNota: Record<string, { nome: string; regra: string }>;
}

export interface AnaliseIA {
  idExterno: string;
  veredito: Veredito;
  nota: number;                 // 0 a 100
  motivo: string;               // uma frase, em português
  escopoResumido: string;       // o que o cliente quer, em até 20 palavras
  complexidade: Complexidade;
  casePortfolio: string | null; // slug do case mais próximo, se houver
  alertas: string[];            // ex.: "orçamento abaixo da referência", "escopo vago"
}
