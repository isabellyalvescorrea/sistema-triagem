import { z } from "zod";
import { obterClienteBanco } from "@/core/db/cliente";
import { carregarConfiguracoes } from "@/core/db/configuracoes";
import { obterOportunidade, salvarProposta } from "@/core/db/painel";
import { listarPortfolio } from "@/core/db/portfolio";
import { lerUsoIA, registrarUsoIA } from "@/core/db/uso-ia";
import { formatarOrcamento } from "@/core/formato";
import { ErroCotaIA, ErroModeloIA, criarModeloGemini, lerAmbienteIA } from "@/core/ia/modelo";
import { ErroLimiteIA, gerarRascunhoProposta } from "@/core/ia/proposta";
import { respostaSemSessao } from "@/seguranca/servidor";

/**
 * POST /api/propostas { oportunidadeId } → rascunho de proposta gerado pelo Gemini (seção 12, tela 3).
 * Conta na cota diária e fica salvo em `propostas`. Nunca é enviado à plataforma.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const entradaSchema = z.object({ oportunidadeId: z.string().uuid() });

export async function POST(requisicao: Request) {
  const negado = await respostaSemSessao();
  if (negado) return negado;

  const entrada = entradaSchema.safeParse(await requisicao.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "pedido_invalido", mensagem: "Pedido inválido." }, { status: 400 });

  if (!lerAmbienteIA().configurado) {
    return Response.json({ erro: "ia_nao_configurada", mensagem: "A IA não está configurada no servidor." }, { status: 503 });
  }

  const db = obterClienteBanco();
  const oportunidade = await obterOportunidade(db, entrada.data.oportunidadeId);
  if (!oportunidade) return Response.json({ erro: "nao_encontrada", mensagem: "Oportunidade não encontrada." }, { status: 404 });

  const [config, portfolio] = await Promise.all([carregarConfiguracoes(db), listarPortfolio(db, { apenasAtivos: true })]);

  try {
    const { texto, modelo } = await gerarRascunhoProposta({
      dados: {
        titulo: oportunidade.titulo,
        descricao: oportunidade.descricao,
        escopoResumido: oportunidade.escopoResumido,
        categoria: oportunidade.categoria,
        orcamento: formatarOrcamento(oportunidade.orcamento),
        casePortfolio: portfolio.find((caso) => caso.slug === oportunidade.casePortfolio) ?? null,
      },
      modelo: criarModeloGemini(),
      contador: { usoHoje: () => lerUsoIA(db), registrar: (quantidade) => registrarUsoIA(db, quantidade) },
      limiteDiario: config.limiteDiarioIA,
    });
    const salva = await salvarProposta(db, oportunidade.id, texto);
    return Response.json({ id: salva.id, texto, modelo, criadoEm: salva.criadoEm.toISOString() }, { status: 201 });
  } catch (erro) {
    if (erro instanceof ErroLimiteIA || erro instanceof ErroCotaIA) {
      return Response.json({ erro: "cota", mensagem: erro.message }, { status: 429 });
    }
    if (erro instanceof ErroModeloIA) {
      console.error("[propostas]", erro.message);
      return Response.json(
        { erro: "ia_indisponivel", mensagem: "O Gemini está indisponível agora. Tente de novo em alguns minutos." },
        { status: 503 },
      );
    }
    throw erro;
  }
}
