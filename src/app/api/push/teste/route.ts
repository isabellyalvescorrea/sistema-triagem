import { obterClienteBanco } from "@/core/db/cliente";
import { criarRepositorioInscricoes } from "@/core/db/push";
import { registradorConsole } from "@/core/log";
import { criarNotificador, lerAmbientePush } from "@/core/push/envio";
import { mensagemTeste } from "@/core/push/mensagens";
import { respostaSemSessao } from "@/seguranca/servidor";

/** POST /api/push/teste → "Enviar notificação de teste" (seção 10) para todos os aparelhos inscritos. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST() {
  const negado = await respostaSemSessao();
  if (negado) return negado;

  const ambiente = lerAmbientePush();
  if (!ambiente.configurado) {
    return Response.json(
      { erro: "push_nao_configurado", mensagem: `Web Push não configurado no servidor: defina ${ambiente.faltando.join(", ")}.` },
      { status: 503 },
    );
  }

  const notificador = criarNotificador({
    repositorio: criarRepositorioInscricoes(obterClienteBanco()),
    log: registradorConsole,
    vapid: ambiente.vapid,
  });
  const resultado = await notificador.enviar(mensagemTeste(new Date()));

  if (resultado.inscricoes === 0 || resultado.inscricoes === resultado.removidas) {
    return Response.json(
      { erro: "sem_inscricoes", mensagem: "Nenhum aparelho inscrito. Ative as notificações primeiro.", ...resultado },
      { status: 409 },
    );
  }
  if (resultado.entregues === 0) {
    return Response.json(
      { erro: "falha_envio", mensagem: "O serviço de push não aceitou o envio. Tente de novo em instantes.", ...resultado },
      { status: 502 },
    );
  }
  return Response.json({ ok: true, ...resultado });
}
