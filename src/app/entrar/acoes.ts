"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { lerAmbienteSeguranca } from "@/seguranca/ambiente";
import { PIN_TAMANHO_MAX, PIN_TAMANHO_MIN, formatoPinValido, pinConfere } from "@/seguranca/pin";
import { destinoSeguro } from "@/seguranca/rotas";
import { abrirSessao, repositorioTentativas } from "@/seguranca/servidor";
import { MAX_TENTATIVAS, hashIp, ipDaRequisicao, registrarFalha, situacaoAcesso } from "@/seguranca/tentativas";

export type EstadoEntrar =
  | { status: "ocioso" }
  | { status: "erro"; mensagem: string; tentativasRestantes?: number }
  | { status: "bloqueado"; bloqueadoAte: number };

type ResultadoVerificacao = EstadoEntrar | { status: "liberado" };

const ERRO_INDISPONIVEL: EstadoEntrar = {
  status: "erro",
  mensagem: "Não foi possível verificar o acesso agora. Tente de novo em instantes.",
};

async function verificarPin(pin: string, ipHash: string, pinHash: string): Promise<ResultadoVerificacao> {
  const repositorio = repositorioTentativas();
  const agora = new Date();
  const estado = await repositorio.obter(ipHash);
  const situacao = situacaoAcesso(estado, agora);

  if (situacao.bloqueado) {
    return { status: "bloqueado", bloqueadoAte: situacao.bloqueadoAte.getTime() };
  }

  // Formato inválido não chega a ser comparado com o hash, então não conta como tentativa.
  if (!formatoPinValido(pin)) {
    return { status: "erro", mensagem: `O PIN tem de ${PIN_TAMANHO_MIN} a ${PIN_TAMANHO_MAX} números.` };
  }

  if (!(await pinConfere(pin, pinHash))) {
    const novoEstado = registrarFalha(estado, agora);
    await repositorio.salvar(ipHash, novoEstado);

    if (novoEstado.bloqueadoAte) {
      console.warn(`[seguranca] acesso bloqueado por 15 min após ${MAX_TENTATIVAS} erros (ip ${ipHash.slice(0, 8)}…)`);
      return { status: "bloqueado", bloqueadoAte: novoEstado.bloqueadoAte.getTime() };
    }

    return {
      status: "erro",
      mensagem: "PIN incorreto.",
      tentativasRestantes: MAX_TENTATIVAS - novoEstado.tentativas,
    };
  }

  await repositorio.limpar(ipHash);
  return { status: "liberado" };
}

export async function entrar(_anterior: EstadoEntrar, dados: FormData): Promise<EstadoEntrar> {
  const ambiente = lerAmbienteSeguranca();
  if (!ambiente.configurado) {
    return { status: "erro", mensagem: "O acesso ainda não foi configurado no servidor." };
  }

  const pin = String(dados.get("pin") ?? "").trim();
  const destino = destinoSeguro(String(dados.get("de") ?? ""));
  const ipHash = hashIp(ipDaRequisicao(await headers()), ambiente.sessionSecret);

  let resultado: ResultadoVerificacao;
  try {
    resultado = await verificarPin(pin, ipHash, ambiente.pinHash);
  } catch (erro) {
    // Sem como consultar o bloqueio, o acesso é negado (falha fechada).
    console.error("[seguranca] falha ao verificar o PIN:", erro instanceof Error ? erro.message : erro);
    return ERRO_INDISPONIVEL;
  }

  if (resultado.status !== "liberado") return resultado;

  await abrirSessao();
  redirect(destino);
}
