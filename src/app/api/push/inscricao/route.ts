import { z } from "zod";
import { obterClienteBanco } from "@/core/db/cliente";
import { removerInscricao, salvarInscricao } from "@/core/db/push";
import { inscricaoPushSchema } from "@/core/push/envio";
import { respostaSemSessao } from "@/seguranca/servidor";

/**
 * POST   /api/push/inscricao { endpoint, keys } → guarda (ou renova) a inscrição deste aparelho.
 * DELETE /api/push/inscricao { endpoint }       → remove a inscrição deste aparelho.
 * Também é chamada pelo service worker quando o navegador troca a inscrição (pushsubscriptionchange).
 */

export const dynamic = "force-dynamic";

const remocaoSchema = z.object({ endpoint: inscricaoPushSchema.shape.endpoint });

const invalido = () => Response.json({ erro: "pedido_invalido", mensagem: "Inscrição inválida." }, { status: 400 });

export async function POST(requisicao: Request) {
  const negado = await respostaSemSessao();
  if (negado) return negado;

  const inscricao = inscricaoPushSchema.safeParse(await requisicao.json().catch(() => null));
  if (!inscricao.success) return invalido();

  await salvarInscricao(obterClienteBanco(), inscricao.data);
  return Response.json({ ok: true }, { status: 201 });
}

export async function DELETE(requisicao: Request) {
  const negado = await respostaSemSessao();
  if (negado) return negado;

  const entrada = remocaoSchema.safeParse(await requisicao.json().catch(() => null));
  if (!entrada.success) return invalido();

  await removerInscricao(obterClienteBanco(), entrada.data.endpoint);
  return Response.json({ ok: true });
}
