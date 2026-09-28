import type { Registrador } from '../log';
import type { FonteAdapter, ModalidadeId } from '../tipos';
import type { ClienteHttp } from './http';

/** O que uma fonte recebe para trabalhar numa varredura. */
export interface ContextoFonte {
  http: ClienteHttp;
  /** Projetos mais antigos que isso não interessam (configuração `idadeMaxHoras`). */
  idadeMaxHoras: number;
  agora: () => Date;
  log: Registrador;
}

/** Registro de uma fonte: cria o adapter com o contexto da varredura. */
export interface FabricaFonte {
  id: string;
  nome: string;
  modalidade: ModalidadeId;
  criar(contexto: ContextoFonte): FonteAdapter;
}
