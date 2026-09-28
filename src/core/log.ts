/** Registro de eventos com contexto (CLAUDE.md, seção 16). No Actions, vai para o log da execução. */
export interface Registrador {
  info(mensagem: string): void;
  aviso(mensagem: string): void;
  erro(mensagem: string): void;
}

export const registradorConsole: Registrador = {
  info: (mensagem) => console.log(mensagem),
  aviso: (mensagem) => console.warn(`⚠ ${mensagem}`),
  erro: (mensagem) => console.error(`✖ ${mensagem}`),
};

export const registradorSilencioso: Registrador = {
  info: () => {},
  aviso: () => {},
  erro: () => {},
};
