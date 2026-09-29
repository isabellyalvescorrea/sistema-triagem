/**
 * npm run gerar-chaves-vapid                      → imprime um par de chaves VAPID novo
 * npm run gerar-chaves-vapid -- --gravar=mailto:voce@exemplo.com
 *                                                 → preenche as linhas VAPID vazias do .env.local
 *
 * As mesmas chaves vão para a Vercel e para os Secrets do GitHub (o worker envia os pushes).
 * Trocar as chaves invalida as inscrições: cada aparelho precisa ativar as notificações de novo
 * (o painel faz isso sozinho ao abrir Configurações).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import webpush from "web-push";

const ARQUIVO = ".env.local";
const argumento = process.argv.slice(2).find((arg) => arg.startsWith("--gravar"));
const { publicKey, privateKey } = webpush.generateVAPIDKeys();

if (!argumento) {
  console.log("Cadastre as linhas abaixo no .env.local, na Vercel e nos Secrets do GitHub:\n");
  console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
  console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
  console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
  console.log("VAPID_SUBJECT=mailto:seu-email@exemplo.com\n");
  console.log("A chave privada é segredo: nunca a coloque no código nem a cole em conversas.");
  process.exit(0);
}

const assunto = argumento.split("=").slice(1).join("=");
if (!/^mailto:\S+@\S+$/.test(assunto)) {
  console.error('Informe o e-mail assim: --gravar=mailto:voce@exemplo.com');
  process.exit(1);
}
if (!existsSync(ARQUIVO)) {
  console.error(`${ARQUIVO} não existe. Copie o .env.example primeiro.`);
  process.exit(1);
}

const valores: Record<string, string> = {
  VAPID_PUBLIC_KEY: publicKey,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: assunto,
};
const linhas = readFileSync(ARQUIVO, "utf8").split("\n");
const preenchidas: string[] = [];
const resultado = linhas.map((linha) => {
  const [nome, ...resto] = linha.split("=");
  if (nome in valores && resto.join("=").trim() === "") {
    preenchidas.push(nome);
    return `${nome}=${valores[nome]}`;
  }
  return linha;
});
for (const nome of Object.keys(valores)) {
  if (!linhas.some((linha) => linha.startsWith(`${nome}=`))) {
    resultado.push(`${nome}=${valores[nome]}`);
    preenchidas.push(nome);
  }
}

const jaTinha = Object.keys(valores).filter((nome) => !preenchidas.includes(nome));
if (preenchidas.includes("VAPID_PRIVATE_KEY") !== preenchidas.includes("VAPID_PUBLIC_KEY")) {
  console.error("O .env.local já tem só metade do par de chaves. Apague as linhas VAPID e rode de novo.");
  process.exit(1);
}
writeFileSync(ARQUIVO, resultado.join("\n"));
console.log(`Preenchidas no ${ARQUIVO}: ${preenchidas.join(", ") || "nenhuma"}.`);
if (jaTinha.length) console.log(`Mantidas (já tinham valor): ${jaTinha.join(", ")}.`);
