"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { configuracoesSchema, DIAS_SEMANA } from "@/core/config";
import { obterClienteBanco } from "@/core/db/cliente";
import { carregarConfiguracoes, salvarConfiguracoes } from "@/core/db/configuracoes";
import { atualizarStatus, definirFonteAtiva, registrarFeedback, removerFeedback } from "@/core/db/painel";
import { casePortfolioSchema, listarPortfolio, salvarCasePortfolio } from "@/core/db/portfolio";
import { ROTA_ENTRAR } from "@/seguranca/rotas";
import { encerrarSessao, exigirSessao } from "@/seguranca/servidor";
import { COOKIE_TEMA, VALIDADE_COOKIE_TEMA_SEGUNDOS, type Tema } from "@/tema";

/**
 * Server Functions do painel. Cada uma confere a sessão de novo (o proxy não basta, ver
 * CLAUDE.md, seção 17) e valida a entrada com zod.
 */

export type ResultadoAcao = { ok: true; mensagem: string } | { ok: false; mensagem: string; campos?: Record<string, string> };

const idSchema = z.string().uuid();

function atualizarTelas() {
  revalidatePath("/", "layout");
}

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect(ROTA_ENTRAR);
}

export async function alterarStatus(id: string, status: "nova" | "vista" | "proposta_enviada" | "descartada"): Promise<ResultadoAcao> {
  await exigirSessao();
  const dados = z
    .object({ id: idSchema, status: z.enum(["nova", "vista", "proposta_enviada", "descartada"]) })
    .safeParse({ id, status });
  if (!dados.success) return { ok: false, mensagem: "Pedido inválido." };

  await atualizarStatus(obterClienteBanco(), dados.data.id, dados.data.status);
  atualizarTelas();
  return { ok: true, mensagem: "Status atualizado." };
}

export async function darFeedback(id: string, tipo: "servia" | "nao_servia" | null): Promise<ResultadoAcao> {
  await exigirSessao();
  const dados = z
    .object({ id: idSchema, tipo: z.enum(["servia", "nao_servia"]).nullable() })
    .safeParse({ id, tipo });
  if (!dados.success) return { ok: false, mensagem: "Pedido inválido." };

  const db = obterClienteBanco();
  if (dados.data.tipo) await registrarFeedback(db, dados.data.id, dados.data.tipo);
  else await removerFeedback(db, dados.data.id);
  atualizarTelas();
  return {
    ok: true,
    mensagem: dados.data.tipo
      ? "Obrigada! Esse exemplo entra nas próximas análises da IA."
      : "Feedback removido.",
  };
}

export async function alternarFonte(fonte: string, ativa: boolean): Promise<ResultadoAcao> {
  await exigirSessao();
  const dados = z.object({ fonte: z.string().regex(/^[a-z0-9-]{1,40}$/), ativa: z.boolean() }).safeParse({ fonte, ativa });
  if (!dados.success) return { ok: false, mensagem: "Pedido inválido." };

  await definirFonteAtiva(obterClienteBanco(), dados.data.fonte, dados.data.ativa);
  atualizarTelas();
  return { ok: true, mensagem: dados.data.ativa ? "Fonte reativada." : "Fonte pausada: não será varrida até ser reativada." };
}

// ---------------------------------------------------------------------------
// Configurações
// ---------------------------------------------------------------------------

function numero(dados: FormData, campo: string): number {
  const valor = String(dados.get(campo) ?? "").trim().replace(",", ".");
  return valor === "" ? Number.NaN : Number(valor);
}

function errosPorCampo(erro: z.ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const issue of erro.issues) {
    const chave = issue.path.join(".");
    campos[chave] ??= issue.message;
  }
  return campos;
}

export async function salvarAjustes(_anterior: ResultadoAcao | null, dados: FormData): Promise<ResultadoAcao> {
  await exigirSessao();
  const db = obterClienteBanco();
  const atuais = await carregarConfiguracoes(db);

  const candidato = {
    ...atuais,
    diasVarredura: DIAS_SEMANA.filter((dia) => dados.get(`dia-${dia}`) === "on"),
    janelaHoraria: { inicio: String(dados.get("inicio") ?? ""), fim: String(dados.get("fim") ?? "") },
    idadeMaxHoras: numero(dados, "idadeMaxHoras"),
    maxPropostas: numero(dados, "maxPropostas"),
    notaMinimaNotificacao: numero(dados, "notaMinimaNotificacao"),
    orcamentoReferencia: numero(dados, "orcamentoReferencia"),
    limiteDiarioIA: numero(dados, "limiteDiarioIA"),
    tamanhoLote: numero(dados, "tamanhoLote"),
    cooldownManualMin: numero(dados, "cooldownManualMin"),
  };

  const resultado = configuracoesSchema.safeParse(candidato);
  if (!resultado.success) {
    return { ok: false, mensagem: "Confira os campos destacados.", campos: errosPorCampo(resultado.error) };
  }

  await salvarConfiguracoes(db, resultado.data);
  atualizarTelas();
  return { ok: true, mensagem: "Configurações salvas. Valem a partir da próxima varredura." };
}

// ---------------------------------------------------------------------------
// Portfólio
// ---------------------------------------------------------------------------

export async function salvarCase(_anterior: ResultadoAcao | null, dados: FormData): Promise<ResultadoAcao> {
  await exigirSessao();
  const db = obterClienteBanco();
  const slugOriginal = String(dados.get("slugOriginal") ?? "").trim();
  const destaques = String(dados.get("destaques") ?? "")
    .split(/\n|;/)
    .map((item) => item.trim())
    .filter(Boolean);

  const resultado = casePortfolioSchema.safeParse({
    slug: String(dados.get("slug") ?? "").trim().toLowerCase(),
    nome: String(dados.get("nome") ?? ""),
    url: String(dados.get("url") ?? "").trim(),
    nicho: String(dados.get("nicho") ?? ""),
    tipo: String(dados.get("tipo") ?? ""),
    complexidade: String(dados.get("complexidade") ?? ""),
    destaques,
    ativo: dados.get("ativo") === "on",
  });
  if (!resultado.success) {
    return { ok: false, mensagem: "Confira os campos destacados.", campos: errosPorCampo(resultado.error) };
  }

  // Criar um case novo com slug já usado sobrescreveria outro case: recusa.
  if (!slugOriginal) {
    const existentes = await listarPortfolio(db);
    if (existentes.some((caso) => caso.slug === resultado.data.slug)) {
      return { ok: false, mensagem: "Já existe um case com esse identificador.", campos: { slug: "Escolha outro identificador." } };
    }
  } else if (slugOriginal !== resultado.data.slug) {
    return { ok: false, mensagem: "O identificador de um case existente não pode mudar.", campos: { slug: "Mantenha o identificador original." } };
  }

  await salvarCasePortfolio(db, resultado.data);
  atualizarTelas();
  return { ok: true, mensagem: slugOriginal ? "Case atualizado." : "Case adicionado ao portfólio." };
}

export async function alternarCase(slug: string, ativo: boolean): Promise<ResultadoAcao> {
  await exigirSessao();
  const db = obterClienteBanco();
  const caso = (await listarPortfolio(db)).find((item) => item.slug === slug);
  if (!caso) return { ok: false, mensagem: "Case não encontrado." };

  await salvarCasePortfolio(db, { ...caso, ativo });
  atualizarTelas();
  return { ok: true, mensagem: ativo ? "Case reativado: volta a ser sugerido." : "Case desativado: não será mais sugerido." };
}

// ---------------------------------------------------------------------------
// Aparência
// ---------------------------------------------------------------------------

/** Salva o tema neste aparelho (cookie de 1 ano). O escuro é o padrão; o claro é opção manual. */
export async function definirTema(tema: Tema): Promise<ResultadoAcao> {
  await exigirSessao();
  const escolha = z.enum(["escuro", "claro"]).safeParse(tema);
  if (!escolha.success) return { ok: false, mensagem: "Tema inválido." };

  const armazenamento = await cookies();
  armazenamento.set(COOKIE_TEMA, escolha.data, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: VALIDADE_COOKIE_TEMA_SEGUNDOS,
  });
  atualizarTelas();
  return { ok: true, mensagem: escolha.data === "claro" ? "Tema claro ativado neste aparelho." : "Tema escuro ativado." };
}
