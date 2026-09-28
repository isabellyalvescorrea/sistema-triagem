import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { lerAmbienteBanco, obterClienteBanco } from "@/core/db/cliente";
import { lerAmbienteSeguranca } from "./ambiente";
import { ROTA_ENTRAR } from "./rotas";
import { criarTokenSessao, nomeCookieSessao, opcoesCookieSessao, tokenSessaoValido } from "./sessao";
import { criarRepositorioTentativasEmMemoria, type RepositorioTentativas } from "./tentativas";
import { criarRepositorioTentativasNoBanco } from "./tentativas-banco";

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
  __radarTentativasMemoria?: RepositorioTentativas;
};

/**
 * Repositório de tentativas de acesso: tabela `tentativas_acesso` no Supabase.
 * Em produção o banco é obrigatório (sem ele o login falha fechado). Só em `next dev` sem Supabase
 * configurado cai para a memória, para permitir testar a tela do PIN localmente.
 */
export function repositorioTentativas(): RepositorioTentativas {
  if (lerAmbienteBanco().configurado) {
    return criarRepositorioTentativasNoBanco(obterClienteBanco());
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Banco não configurado: o bloqueio de tentativas exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");
  }
  if (!globalComTentativas.__radarTentativasMemoria) {
    console.warn("[seguranca] Supabase não configurado: tentativas de acesso em memória (apenas desenvolvimento).");
    globalComTentativas.__radarTentativasMemoria = criarRepositorioTentativasEmMemoria();
  }
  return globalComTentativas.__radarTentativasMemoria;
}
