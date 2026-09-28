/**
 * npm run gerar-hash-pin
 *
 * Pede o PIN duas vezes (sem mostrar na tela) e imprime a linha PIN_HASH=... para o .env.local
 * e para a Vercel. O PIN em si nunca é gravado em lugar nenhum.
 */
import { createInterface } from "node:readline";
import { PIN_TAMANHO_MAX, PIN_TAMANHO_MIN, codificarPinHash, formatoPinValido, gerarHashPin } from "../src/seguranca/pin";

const CTRL_C = "\u0003";
const BACKSPACES = new Set(["\u007f", "\b"]);

function lerLinhaOcultaDoTerminal(pergunta: string): Promise<string> {
  return new Promise((resolver) => {
    const entrada = process.stdin;
    let valor = "";

    process.stdout.write(pergunta);
    entrada.setRawMode(true);
    entrada.resume();
    entrada.setEncoding("utf8");

    const aoDigitar = (teclas: string) => {
      for (const tecla of teclas) {
        if (tecla === CTRL_C) {
          process.stdout.write("\n");
          process.exit(130);
        }
        if (tecla === "\r" || tecla === "\n") {
          entrada.setRawMode(false);
          entrada.pause();
          entrada.off("data", aoDigitar);
          process.stdout.write("\n");
          resolver(valor);
          return;
        }
        if (BACKSPACES.has(tecla)) {
          if (valor.length > 0) {
            valor = valor.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        valor += tecla;
        process.stdout.write("•");
      }
    };

    entrada.on("data", aoDigitar);
  });
}

/** Sem terminal interativo (entrada redirecionada), lê as linhas em sequência. */
function criarLeitorDeLinhas() {
  const linhas = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
  return async (pergunta: string) => {
    process.stdout.write(pergunta);
    const { value, done } = await linhas.next();
    process.stdout.write("\n");
    return done ? "" : String(value);
  };
}

async function main() {
  const perguntar = process.stdin.isTTY ? lerLinhaOcultaDoTerminal : criarLeitorDeLinhas();

  console.log(`Crie um PIN de ${PIN_TAMANHO_MIN} a ${PIN_TAMANHO_MAX} números. Evite datas e sequências (123456, 000000).\n`);

  const pin = (await perguntar("PIN: ")).trim();
  if (!formatoPinValido(pin)) {
    console.error(`\n✖ O PIN precisa ter de ${PIN_TAMANHO_MIN} a ${PIN_TAMANHO_MAX} números, sem letras ou espaços.`);
    process.exit(1);
  }

  const confirmacao = (await perguntar("Repita o PIN: ")).trim();
  if (confirmacao !== pin) {
    console.error("\n✖ Os PINs não conferem. Nada foi gerado.");
    process.exit(1);
  }

  const hash = await gerarHashPin(pin);

  console.log("\n✔ Hash gerado. Copie a linha abaixo para o .env.local e cadastre o valor como PIN_HASH na Vercel:\n");
  console.log(`PIN_HASH=${codificarPinHash(hash)}\n`);
  console.log("O hash não permite recuperar o PIN. Guarde o PIN no seu gerenciador de senhas.");
  console.log("Trocar o PIN (gerando um novo hash) encerra todas as sessões abertas.");
}

main().catch((erro: unknown) => {
  console.error("✖ Falha ao gerar o hash:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
