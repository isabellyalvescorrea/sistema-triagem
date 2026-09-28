import { obterClienteBanco } from "@/core/db/cliente";
import { carregarConfiguracoes } from "@/core/db/configuracoes";
import { ultimasVarreduras, type Varredura } from "@/core/db/painel";
import { estadoBotaoVarredura } from "@/core/varredura-manual";
import { respostaSemSessao } from "@/seguranca/servidor";
import { dispararVarreduraManual } from "@/servidor/github";

/**
 * GET  /api/varredura → estado do botão "Fazer varredura" e a última varredura (para o progresso).
 * POST /api/varredura → dispara o workflow do Actions, respeitando o cooldownManualMin (seção 11).
 */

export const dynamic = "force-dynamic";

function serializar(varredura: Varredura | null) {
  if (!varredura) return null;
  return {
    id: varredura.id,
    origem: varredura.origem,
    status: varredura.status,
    inicio: varredura.inicio.toISOString(),
    fim: varredura.fim?.toISOString() ?? null,
    coletadas: varredura.coletadas,
    novas: varredura.novas,
    analisadas: varredura.analisadas,
    erro: varredura.erro,
  };
}

async function lerEstado() {
  const db = obterClienteBanco();
  const [config, [ultima]] = await Promise.all([carregarConfiguracoes(db), ultimasVarreduras(db, 1)]);
  const agora = new Date();
  const botao = estadoBotaoVarredura(ultima ?? null, config.cooldownManualMin, agora);
  return { botao, ultima: ultima ?? null };
}

function botaoJson(botao: ReturnType<typeof estadoBotaoVarredura>) {
  if (botao.estado === "em_andamento") return { estado: botao.estado, desde: botao.desde.toISOString() };
  if (botao.estado === "espera") return { estado: botao.estado, disponivelEm: botao.disponivelEm.toISOString() };
  return { estado: botao.estado };
}

export async function GET() {
  const negado = await respostaSemSessao();
  if (negado) return negado;

  const { botao, ultima } = await lerEstado();
  return Response.json({ botao: botaoJson(botao), ultima: serializar(ultima) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST() {
  const negado = await respostaSemSessao();
  if (negado) return negado;

  const { botao } = await lerEstado();
  if (botao.estado === "em_andamento") {
    return Response.json({ erro: "em_andamento", mensagem: "Já existe uma varredura em andamento." }, { status: 409 });
  }
  if (botao.estado === "espera") {
    return Response.json(
      { erro: "cooldown", mensagem: "Aguarde o intervalo mínimo entre varreduras.", disponivelEm: botao.disponivelEm.toISOString() },
      { status: 429 },
    );
  }

  const resultado = await dispararVarreduraManual();
  if (!resultado.ok) {
    const status = resultado.motivo === "nao_configurado" || resultado.motivo === "workflow_ausente" ? 503 : 502;
    return Response.json({ erro: resultado.motivo, mensagem: resultado.mensagem }, { status });
  }
  return Response.json({ ok: true, disparadaEm: new Date().toISOString() }, { status: 202 });
}
