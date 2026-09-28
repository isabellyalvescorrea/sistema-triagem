/**
 * npm run gerar-segredo-sessao
 *
 * Imprime um SESSION_SECRET aleatório (48 bytes) para o .env.local e para a Vercel.
 * Trocar este valor encerra todas as sessões abertas.
 */
import { randomBytes } from "node:crypto";

console.log("Copie a linha abaixo para o .env.local e cadastre o valor como SESSION_SECRET na Vercel:\n");
console.log(`SESSION_SECRET=${randomBytes(48).toString("base64url")}\n`);
console.log("Use valores diferentes em desenvolvimento e em produção.");
