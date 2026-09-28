import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { lerAmbienteSeguranca } from "./ambiente";
import { ROTA_ENTRAR } from "./rotas";
import { criarTokenSessao, nomeCookieSessao, opcoesCookieSessao, tokenSessaoValido } from "./sessao";
import { criarRepositorioTentativasEmMemoria, type RepositorioTentativas } from "./tentativas";

/**
 * Ponte entre as regras de segurança e o Next.js (cookies, redirecionamentos).
 * O proxy já barra quem não tem sessão; estas funções repetem a checagem dentro de páginas,
 * Server Functions e rotas de API, como recomenda a documentação do Next.js 16.
 */

export async function sessaoAtualValida(): Promise<boolean> {
  const ambiente = lerAmbienteSeguranca();
  if (!ambiente.configurado) return false;

  const armazenamento = await cookies();
  const token = armazenamento.get(nomeCookieSessao(ambiente.producao))?.value;
  return tokenSessaoValido(token, ambiente);
}

/** Para páginas e Server Functions: sem sessão, volta para a tela do PIN. */
export async function exigirSessao(): Promise<void> {
  if (!(await sessaoAtualValida())) {
    redirect(ROTA_ENTRAR);
  }
}

/** Para rotas de API: devolve a resposta 401 pronta, ou `null` se a sessão for válida. */
export async function respostaSemSessao(): Promise<Response | null> {
  if (await sessaoAtualValida()) return null;
  return Response.json({ erro: "nao_autenticado" }, { status: 401 });
}

export async function abrirSessao(): Promise<void> {
  const ambiente = lerAmbienteSeguranca();
  if (!ambiente.configurado) {
    throw new Error("Segurança não configurada: defina SESSION_SECRET e PIN_HASH.");
  }
  const armazenamento = await cookies();
  armazenamento.set(
    nomeCookieSessao(ambiente.producao),
    criarTokenSessao(ambiente),
    opcoesCookieSessao(ambiente.producao),
  );
}

export async function encerrarSessao(): Promise<void> {
  const { producao } = lerAmbienteSeguranca();
  const armazenamento = await cookies();
  armazenamento.set(nomeCookieSessao(producao), "", { ...opcoesCookieSessao(producao), maxAge: 0 });
}

const globalComTentativas = globalThis as typeof globalThis & {
  __radarTentativas?: RepositorioTentativas;
};

/** Repositório de tentativas de acesso. Na fase 3 passa a usar a tabela `tentativas_acesso`. */
export function repositorioTentativas(): RepositorioTentativas {
  globalComTentativas.__radarTentativas ??= criarRepositorioTentativasEmMemoria();
  return globalComTentativas.__radarTentativas;
}
