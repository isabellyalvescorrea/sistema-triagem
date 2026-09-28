import type { FabricaFonte } from '@/core/coleta/fonte';
import type { ModalidadeId, PerfilModalidade } from '@/core/tipos';
import { fonte99Freelas } from './freelancer/fontes/99freelas';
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
  /** Fontes de coleta, na ordem em que são varridas. */
  fontes: FabricaFonte[];
}

export const modalidades: readonly Modalidade[] = [
  {
    id: 'freelancer',
    nome: 'Freelas',
    descricao: 'Projetos freelance de landing pages e sites',
    perfil: perfilFreelancer,
    fontes: [fonte99Freelas],
  },
];

export function obterModalidade(id: ModalidadeId): Modalidade {
  const modalidade = modalidades.find((item) => item.id === id);
  if (!modalidade) {
    throw new Error(`Modalidade não registrada: ${id}`);
  }
  return modalidade;
}
