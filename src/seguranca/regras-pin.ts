/** Regras de formato do PIN. Sem dependências: pode ser importado pelo navegador. */

export const PIN_TAMANHO_MIN = 6;
export const PIN_TAMANHO_MAX = 12;

const FORMATO_PIN = new RegExp(`^\\d{${PIN_TAMANHO_MIN},${PIN_TAMANHO_MAX}}$`);

export function formatoPinValido(pin: string): boolean {
  return FORMATO_PIN.test(pin);
}
