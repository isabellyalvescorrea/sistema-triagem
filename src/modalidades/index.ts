import type { FonteAdapter, ModalidadeId, PerfilModalidade } from '@/core/tipos';
import { perfilFreelancer } from './freelancer/perfil';

/**
 * Registro das modalidades ativas. O menu do painel e o pipeline são gerados a partir daqui.
 * Adicionar uma modalidade = criar a pasta em src/modalidades/<id>/ e registrá-la nesta lista.
 */
export interface Modalidade {
  id: ModalidadeId;
  /** Nome exibido no menu do painel. */
  nome: string;
  /** Descrição curta para acessibilidade e cabeçalhos. */
  descricao: string;
  perfil: PerfilModalidade;
  /** Adapters de coleta. Entram na fase 5 (99Freelas) e na fase 10 (Workana). */
  fontes: FonteAdapter[];
}

export const modalidades: readonly Modalidade[] = [
  {
    id: 'freelancer',
    nome: 'Freelas',
    descricao: 'Projetos freelance de landing pages e sites',
    perfil: perfilFreelancer,
    fontes: [],
  },
];

export function obterModalidade(id: ModalidadeId): Modalidade {
  const modalidade = modalidades.find((item) => item.id === id);
  if (!modalidade) {
    throw new Error(`Modalidade não registrada: ${id}`);
  }
  return modalidade;
}
