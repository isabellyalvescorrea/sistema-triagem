import bcrypt from "bcryptjs";
import { PIN_TAMANHO_MAX, PIN_TAMANHO_MIN, formatoPinValido } from "./regras-pin";

export { PIN_TAMANHO_MAX, PIN_TAMANHO_MIN, formatoPinValido };

/**
 * PIN de acesso ao painel (CLAUDE.md, seção 11). Só o hash bcrypt existe fora da cabeça da usuária.
 *
 * O hash bcrypt tem `$` (ex.: `$2b$12$...`), que o carregador de `.env` do Next.js tenta expandir
 * como variável. Por isso `npm run gerar-hash-pin` entrega o hash em base64, e este módulo aceita
 * os dois formatos: base64 (recomendado) ou o hash bcrypt puro.
 */

export const CUSTO_BCRYPT = 12;

const FORMATO_BCRYPT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

/** Devolve o hash bcrypt a partir do valor da variável PIN_HASH, ou `null` se for inválido. */
export function decodificarPinHash(valor: string | undefined): string | null {
  const bruto = valor?.trim();
  if (!bruto) return null;
  if (FORMATO_BCRYPT.test(bruto)) return bruto;

  const decodificado = Buffer.from(bruto, "base64").toString("utf8");
  return FORMATO_BCRYPT.test(decodificado) ? decodificado : null;
}

export function codificarPinHash(hashBcrypt: string): string {
  return Buffer.from(hashBcrypt, "utf8").toString("base64");
}

export async function gerarHashPin(pin: string, custo: number = CUSTO_BCRYPT): Promise<string> {
  if (!formatoPinValido(pin)) {
    throw new Error(`O PIN precisa ter de ${PIN_TAMANHO_MIN} a ${PIN_TAMANHO_MAX} dígitos.`);
  }
  return bcrypt.hash(pin, custo);
}

export async function pinConfere(pin: string, hashBcrypt: string): Promise<boolean> {
  if (!formatoPinValido(pin)) return false;
  return bcrypt.compare(pin, hashBcrypt);
}
