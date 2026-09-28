import { NextResponse, type NextRequest } from "next/server";
import { lerAmbienteSeguranca } from "@/seguranca/ambiente";
import { gerarNonce, montarCsp } from "@/seguranca/cabecalhos";
import { ROTA_ENTRAR, ehRotaApi, ehRotaPublica } from "@/seguranca/rotas";
import { nomeCookieSessao, tokenSessaoValido } from "@/seguranca/sessao";

/**
 * Proxy (antigo middleware, renomeado no Next.js 16). Roda antes de toda rota e:
 * 1. gera o nonce da CSP da requisição;
 * 2. barra quem não tem sessão válida (páginas vão para /entrar, APIs recebem 401);
 * 3. manda para o painel quem já está logado e abre /entrar.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const ambiente = lerAmbienteSeguranca();
  const token = request.cookies.get(nomeCookieSessao(ambiente.producao))?.value;
  const autenticado = ambiente.configurado && tokenSessaoValido(token, ambiente);

  if (!autenticado && !ehRotaPublica(pathname)) {
    if (ehRotaApi(pathname)) {
      return Response.json({ erro: "nao_autenticado" }, { status: 401 });
    }
    const destino = new URL(ROTA_ENTRAR, request.url);
    if (pathname !== "/") destino.searchParams.set("de", `${pathname}${search}`);
    return NextResponse.redirect(destino);
  }

  if (autenticado && pathname === ROTA_ENTRAR && request.method === "GET") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const nonce = gerarNonce();
  const csp = montarCsp(nonce, process.env.NODE_ENV === "development");

  // O Next.js lê o nonce da CSP da requisição e o aplica aos próprios scripts durante a renderização.
  const cabecalhosRequisicao = new Headers(request.headers);
  cabecalhosRequisicao.set("x-nonce", nonce);
  cabecalhosRequisicao.set("Content-Security-Policy", csp);

  const resposta = NextResponse.next({ request: { headers: cabecalhosRequisicao } });
  resposta.headers.set("Content-Security-Policy", csp);
  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
